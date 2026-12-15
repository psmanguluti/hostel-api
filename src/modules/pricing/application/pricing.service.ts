import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import { PackagesService } from '../../packages/application/packages.service';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import {
  buildInstalments, calculatePrice, matchesAll, PricingContext, PricingRule, prorationFactor, RoundingConfig,
} from '../domain/pricing-engine';
import { PricingRuleEntity } from '../domain/pricing-rule.entity';
import { PricingRuleRepository } from '../domain/pricing-rule.repository';
import {
  CreatePricingRuleDto, PreviewDto, PricingRuleQueryDto, SimulateDto, UpdatePricingRuleDto,
} from './dto/pricing.dto';

@Injectable()
export class PricingService {
  constructor(
    private readonly rules: PricingRuleRepository,
    private readonly packages: PackagesService,
    private readonly settings: SettingsService,
    private readonly users: UsersService,
  ) {}

  // ------------------------------------------------------------ rule management
  async createRule(dto: CreatePricingRuleDto): Promise<PricingRuleEntity> {
    this.assertEffect(dto.effect, dto.kind);
    this.assertWindow(dto.effectiveFrom, dto.effectiveTo);
    const duplicate = await this.rules.findOne({ code: dto.code, packageId: dto.packageId ?? null, hostelId: dto.hostelId ?? null });
    if (duplicate) throw new ConflictException(`A rule with code "${dto.code}" already exists for this scope`);
    return this.rules.create({
      ...dto,
      conditions: dto.conditions ?? [],
      priority: dto.priority ?? 100,
      recurring: dto.recurring ?? false,
      active: dto.active ?? true,
      effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : undefined,
      effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : undefined,
      version: 1,
    } as unknown as Partial<PricingRuleEntity>);
  }

  async listRules(q: PricingRuleQueryDto): Promise<Page<PricingRuleEntity>> {
    const filter: Record<string, any> = {};
    if (q.packageId) filter.packageId = q.packageId;
    if (q.hostelId) filter.hostelId = q.hostelId;
    if (q.kind) filter.kind = q.kind;
    return this.rules.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort, { priority: 1 }) });
  }

  async getRule(id: string): Promise<PricingRuleEntity> {
    const rule = await this.rules.findById(id);
    if (!rule) throw new NotFoundException('Pricing rule not found');
    return rule;
  }

  async updateRule(id: string, dto: UpdatePricingRuleDto): Promise<PricingRuleEntity> {
    const rule = await this.getRule(id);
    if (dto.effect) this.assertEffect(dto.effect, rule.kind);
    this.assertWindow(dto.effectiveFrom ?? rule.effectiveFrom?.toISOString(), dto.effectiveTo ?? rule.effectiveTo?.toISOString());
    const patch: Record<string, any> = { ...dto, version: rule.version + 1 };
    if (dto.effectiveFrom) patch.effectiveFrom = new Date(dto.effectiveFrom);
    if (dto.effectiveTo) patch.effectiveTo = new Date(dto.effectiveTo);
    return this.rules.update(id, patch as Partial<PricingRuleEntity>);
  }

  async deleteRule(id: string): Promise<void> {
    await this.getRule(id);
    await this.rules.delete(id);
  }

  // ------------------------------------------------------------ price preview
  /**
   * Indicative price shown to students before they apply. When an invoice is created the server
   * recalculates from trusted stored data, so values sent by the client never decide a real charge.
   */
  async preview(user: AuthUser | undefined, dto: PreviewDto, opts: { trusted?: boolean } = {}) {
    const staff = !!user && hasPermission(user.permissions, PERMISSIONS.PACKAGES_WRITE);
    const pkg = staff ? await this.packages.getOrThrow(dto.packageId) : await this.packages.view(user, dto.packageId);
    if (!pkg.hostelIds.includes(dto.hostelId)) throw new BadRequestException('This package is not offered at that hostel');
    if (!pkg.roomCategories.includes(dto.roomCategory)) throw new BadRequestException('This package does not include that room category');
    if (!pkg.billingOptions.some((b) => b.period === dto.billingPeriod)) throw new BadRequestException('Billing period not offered by this package');
    for (const code of dto.addOns ?? []) {
      if (!pkg.addOns.some((a) => a.code === code)) throw new BadRequestException(`Unknown add-on "${code}" for this package`);
    }

    const ctx = await this.buildContext(user, dto, !!opts.trusted);
    if (!matchesAll(pkg.eligibility as any, ctx)) throw new ForbiddenException('You are not eligible for this package');

    const rules = await this.rules.findApplicable(dto.packageId, dto.hostelId);
    return { ...(await this.price(rules, ctx, dto)), packageVersion: pkg.version };
  }

  /**
   * Binding price for an application or invoice: ignores every client-supplied student fact and uses only the
   * stored profile (gender, nationality, programme, level and admin-set custom fields such as "sponsored").
   */
  quote(user: AuthUser, dto: PreviewDto) {
    return this.preview(user, dto, { trusted: true });
  }

  /** What-if for finance and managers: test draft rules against a scenario without saving them. */
  async simulate(user: AuthUser, dto: SimulateDto) {
    const ctx = await this.buildContext(undefined, dto.context);
    const saved = dto.mode === 'replace' ? [] : await this.rules.findApplicable(dto.context.packageId, dto.context.hostelId);
    const drafts: PricingRule[] = (dto.draftRules ?? []).map((d, i) => {
      this.assertEffect(d.effect, d.kind);
      return { ...d, id: `draft-${i}`, conditions: (d.conditions ?? []) as any, priority: d.priority ?? 100 } as unknown as PricingRule;
    });
    const result = await this.price([...saved, ...drafts], ctx, dto.context);
    return { ...result, usedSavedRules: saved.length, usedDraftRules: drafts.length };
  }

  private async price(rules: PricingRule[], ctx: PricingContext, dto: PreviewDto) {
    const [currency, rounding, plans] = await Promise.all([
      this.settings.get<string>('pricing.currency', dto.hostelId),
      this.settings.get<RoundingConfig>('pricing.rounding', dto.hostelId),
      this.settings.get<any[]>('billing.instalmentPlans', dto.hostelId),
    ]);
    const breakdown = calculatePrice(rules, ctx, rounding);
    const ruleVersions = breakdown.lines
      .filter((l) => l.ruleId && !l.ruleId.startsWith('draft-'))
      .map((l) => ({ ruleId: l.ruleId, version: (rules as any[]).find((r) => r.id === l.ruleId)?.version ?? 1 }));

    let instalments;
    if (dto.instalmentPlan) {
      const plan = plans.find((p) => p.code === dto.instalmentPlan);
      if (!plan) throw new BadRequestException(`Unknown instalment plan "${dto.instalmentPlan}"`);
      instalments = buildInstalments(breakdown.total, plan.parts, dto.startDate ? new Date(dto.startDate) : new Date(), rounding);
    }
    return { currency, packageId: dto.packageId, hostelId: dto.hostelId, breakdown, instalments, ruleVersions };
  }

  private async buildContext(user: AuthUser | undefined, dto: PreviewDto, trusted = false): Promise<PricingContext> {
    let student: Record<string, any> = trusted ? {} : { ...(dto.student ?? {}) };
    if (user) {
      // Trusted profile values override whatever the client sent
      const profile = await this.users.getById(user.id);
      student = {
        ...student,
        ...(profile.customFields ?? {}),
        gender: profile.gender ?? student.gender,
        nationality: profile.nationality ?? student.nationality,
        programme: profile.programme ?? student.programme,
        level: profile.level ?? student.level,
      };
    }
    const start = dto.startDate ? new Date(dto.startDate) : undefined;
    const now = new Date();
    const method = await this.settings.get<'daily' | 'weekly' | 'half_month'>('pricing.prorationMethod', dto.hostelId);
    const factor =
      dto.periodStart && dto.periodEnd && dto.stayStart
        ? prorationFactor({
            periodStart: new Date(dto.periodStart), periodEnd: new Date(dto.periodEnd),
            stayStart: new Date(dto.stayStart), stayEnd: dto.stayEnd ? new Date(dto.stayEnd) : undefined, method,
          })
        : 1;
    return {
      date: now,
      hostelId: dto.hostelId,
      packageId: dto.packageId,
      roomCategory: dto.roomCategory,
      billingPeriod: dto.billingPeriod,
      periods: dto.periods ?? 1,
      prorationFactor: factor,
      addOns: dto.addOns ?? [],
      bookingDaysAhead: start ? Math.floor((start.getTime() - now.getTime()) / 86_400_000) : undefined,
      student,
      units: dto.units ?? {},
    };
  }

  // ------------------------------------------------------------ validation helpers
  private assertEffect(effect: Record<string, any>, kind: string) {
    const bad = (m: string) => new BadRequestException(`Invalid effect: ${m}`);
    switch (effect?.type) {
      case 'fixed':
        if (typeof effect.amount !== 'number' || effect.amount < 0) throw bad('fixed needs a non-negative "amount"');
        break;
      case 'percent':
        if (typeof effect.percent !== 'number' || effect.percent < 0 || effect.percent > 100) throw bad('percent must be between 0 and 100');
        if (effect.of !== undefined && typeof effect.of !== 'string') throw bad('"of" must be a component code, @subtotal or @taxable');
        break;
      case 'perUnit':
        if (typeof effect.unitField !== 'string' || typeof effect.amount !== 'number' || effect.amount < 0) {
          throw bad('perUnit needs "unitField" and a non-negative "amount"');
        }
        break;
      default:
        throw bad('type must be fixed, percent or perUnit');
    }
    if (kind === 'tax' && effect.type === 'perUnit') throw bad('tax cannot be per unit');
  }

  private assertWindow(from?: string, to?: string) {
    if (from && to && new Date(from) > new Date(to)) throw new BadRequestException('effectiveFrom must be before effectiveTo');
  }
}
