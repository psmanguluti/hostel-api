/**
 * Rule based pricing engine. Pure functions only (no framework, no database) so it is trivial to
 * test and to reuse for invoices, previews, what-if simulations and renewals.
 *
 * Everything that influences a price is DATA (PricingRule documents): base rent, add-ons, fees,
 * deposits, penalties, discounts and tax. Rules are chosen by conditions on the PricingContext.
 */

export type Operator = 'eq' | 'ne' | 'in' | 'nin' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'includes' | 'exists';

export interface Condition {
  /** Dot path into the context, e.g. "roomCategory", "student.gender", "attributes.sponsor". */
  field: string;
  op: Operator;
  value?: any;
}

export type RuleKind = 'charge' | 'fee' | 'deposit' | 'penalty' | 'discount' | 'tax';

export type Effect =
  | { type: 'fixed'; amount: number }
  /** percent of a component code, "@subtotal" (charges + fees) or "@taxable" (subtotal after discounts) */
  | { type: 'percent'; percent: number; of?: string }
  /** amount multiplied by context.units[unitField], e.g. kilowatt hours or extra nights */
  | { type: 'perUnit'; unitField: string; amount: number };

export interface PricingRule {
  id: string;
  code: string;
  label: string;
  kind: RuleKind;
  /** Groups lines, e.g. "base_rent", "addon:meals". Percent rules can refer to it. */
  component?: string;
  conditions: Condition[];
  effect: Effect;
  /** Lower numbers are evaluated first. Percent rules should come after the lines they reference. */
  priority: number;
  /** Multiplied by context.periods and context.prorationFactor (rent, meals per period...). */
  recurring?: boolean;
  /** Discounts only. false = competes with other non-stackable discounts (largest wins). */
  stackable?: boolean;
  /** Discounts only. Within one group only the largest discount applies. */
  exclusiveGroup?: string;
  active?: boolean;
  effectiveFrom?: Date | string;
  effectiveTo?: Date | string;
}

export interface PricingContext {
  date?: Date;
  hostelId?: string;
  packageId?: string;
  roomCategory?: string;
  billingPeriod?: string;
  periods?: number;
  prorationFactor?: number;
  addOns?: string[];
  /** Days between booking and start of stay (early booking discounts). */
  bookingDaysAhead?: number;
  student?: Record<string, any>;
  units?: Record<string, number>;
  attributes?: Record<string, any>;
}

export interface RoundingConfig {
  mode: 'nearest' | 'up' | 'down';
  unit: number;
}

export interface PriceLine {
  ruleId: string;
  code: string;
  label: string;
  kind: RuleKind;
  component: string;
  /** Positive for charges, negative for discounts. */
  amount: number;
}

export interface PriceBreakdown {
  lines: PriceLine[];
  /** charges + fees, before discounts */
  subtotal: number;
  /** negative number */
  discountTotal: number;
  taxTotal: number;
  /** refundable deposits */
  depositTotal: number;
  penaltyTotal: number;
  total: number;
  /** Discounts that matched but were not applied (and why), to explain the result to the user. */
  skippedDiscounts: Array<{ code: string; reason: string }>;
}

export const DEFAULT_ROUNDING: RoundingConfig = { mode: 'nearest', unit: 1 };

export function roundAmount(value: number, cfg: RoundingConfig = DEFAULT_ROUNDING): number {
  const unit = cfg.unit > 0 ? cfg.unit : 1;
  const x = value / unit;
  const r = cfg.mode === 'up' ? Math.ceil(x - 1e-9) : cfg.mode === 'down' ? Math.floor(x + 1e-9) : Math.round(x + 1e-9);
  return r * unit;
}

// ------------------------------------------------------------------ conditions
export function getField(ctx: Record<string, any>, path: string): any {
  return path.split('.').reduce((acc: any, key) => (acc === undefined || acc === null ? undefined : acc[key]), ctx);
}

export function matchesCondition(c: Condition, ctx: PricingContext): boolean {
  const actual = getField(ctx as any, c.field);
  switch (c.op) {
    case 'eq': return actual === c.value;
    case 'ne': return actual !== c.value;
    case 'in': return Array.isArray(c.value) && c.value.includes(actual);
    case 'nin': return Array.isArray(c.value) && !c.value.includes(actual);
    case 'gt': return typeof actual === 'number' && actual > c.value;
    case 'gte': return typeof actual === 'number' && actual >= c.value;
    case 'lt': return typeof actual === 'number' && actual < c.value;
    case 'lte': return typeof actual === 'number' && actual <= c.value;
    case 'between':
      return typeof actual === 'number' && Array.isArray(c.value) && actual >= c.value[0] && actual <= c.value[1];
    case 'includes': return Array.isArray(actual) && actual.includes(c.value);
    case 'exists': return (actual !== undefined && actual !== null) === (c.value ?? true);
    default: return false;
  }
}

export function matchesAll(conditions: Condition[] | undefined, ctx: PricingContext): boolean {
  return (conditions ?? []).every((c) => matchesCondition(c, ctx));
}

function inEffect(rule: PricingRule, date: Date): boolean {
  const t = date.getTime();
  if (rule.effectiveFrom && new Date(rule.effectiveFrom).getTime() > t) return false;
  if (rule.effectiveTo && new Date(rule.effectiveTo).getTime() < t) return false;
  return true;
}

// ------------------------------------------------------------------ calculation
export function calculatePrice(
  rules: PricingRule[],
  ctx: PricingContext,
  rounding: RoundingConfig = DEFAULT_ROUNDING,
): PriceBreakdown {
  const date = ctx.date ?? new Date();
  const active = rules
    .filter((r) => r.active !== false && inEffect(r, date) && matchesAll(r.conditions, ctx))
    .sort((a, b) => a.priority - b.priority || a.code.localeCompare(b.code));

  const lines: PriceLine[] = [];
  const skippedDiscounts: Array<{ code: string; reason: string }> = [];
  const sum = (ls: PriceLine[]) => ls.reduce((s, l) => s + l.amount, 0);
  const subtotalNow = () => sum(lines.filter((l) => l.kind === 'charge' || l.kind === 'fee'));
  const discountsNow = () => sum(lines.filter((l) => l.kind === 'discount'));

  const baseFor = (of?: string): number => {
    if (!of || of === '@subtotal') return subtotalNow();
    if (of === '@taxable') return Math.max(0, subtotalNow() + discountsNow());
    return sum(lines.filter((l) => l.component === of));
  };
  const multiplier = (r: PricingRule) => (r.recurring ? (ctx.periods ?? 1) * (ctx.prorationFactor ?? 1) : 1);

  const compute = (r: PricingRule): number => {
    const e = r.effect;
    switch (e.type) {
      case 'fixed': return e.amount * multiplier(r);
      case 'perUnit': return e.amount * (ctx.units?.[e.unitField] ?? 0) * multiplier(r);
      case 'percent': return (baseFor(e.of) * e.percent) / 100;
      default: return 0;
    }
  };
  const lineOf = (r: PricingRule, amount: number): PriceLine => ({
    ruleId: r.id, code: r.code, label: r.label, kind: r.kind, component: r.component ?? r.code, amount,
  });

  // Phase 1: everything the student owes before discounts
  for (const r of active.filter((x) => ['charge', 'fee', 'deposit', 'penalty'].includes(x.kind))) {
    const amount = roundAmount(compute(r), rounding);
    if (amount !== 0) lines.push(lineOf(r, amount));
  }

  // Phase 2: discounts (computed against the pre-discount subtotal)
  const subtotal = subtotalNow();
  let candidates = active
    .filter((x) => x.kind === 'discount')
    .map((rule) => ({ rule, amount: roundAmount(compute(rule), rounding) }))
    .filter((c) => c.amount > 0);

  // exclusive groups: keep the largest of each group
  const byGroup = new Map<string, typeof candidates>();
  const noGroup: typeof candidates = [];
  for (const c of candidates) {
    if (!c.rule.exclusiveGroup) noGroup.push(c);
    else byGroup.set(c.rule.exclusiveGroup, [...(byGroup.get(c.rule.exclusiveGroup) ?? []), c]);
  }
  candidates = [...noGroup];
  for (const group of byGroup.values()) {
    group.sort((a, b) => b.amount - a.amount);
    candidates.push(group[0]);
    for (const loser of group.slice(1)) skippedDiscounts.push({ code: loser.rule.code, reason: `a larger discount applies in group "${loser.rule.exclusiveGroup}"` });
  }

  // non-stackable discounts compete: only the largest survives
  const stackable = candidates.filter((c) => c.rule.stackable !== false);
  const solo = candidates.filter((c) => c.rule.stackable === false).sort((a, b) => b.amount - a.amount);
  const chosen = [...stackable, ...solo.slice(0, 1)];
  for (const loser of solo.slice(1)) skippedDiscounts.push({ code: loser.rule.code, reason: 'cannot be combined with a larger discount' });

  // never discount more than the subtotal
  let remaining = subtotal;
  for (const c of chosen.sort((a, b) => a.rule.priority - b.rule.priority)) {
    const applied = Math.min(c.amount, remaining);
    if (applied < c.amount) skippedDiscounts.push({ code: c.rule.code, reason: 'reduced: discounts cannot exceed the subtotal' });
    if (applied > 0) {
      lines.push(lineOf(c.rule, -applied));
      remaining -= applied;
    }
  }

  // Phase 3: tax on what is left after discounts
  for (const r of active.filter((x) => x.kind === 'tax')) {
    const base = r.effect.type === 'percent' && !r.effect.of ? Math.max(0, subtotalNow() + discountsNow()) : undefined;
    const raw = base !== undefined && r.effect.type === 'percent' ? (base * r.effect.percent) / 100 : compute(r);
    const amount = roundAmount(raw, rounding);
    if (amount !== 0) lines.push(lineOf(r, amount));
  }

  const discountTotal = discountsNow();
  const taxTotal = sum(lines.filter((l) => l.kind === 'tax'));
  const depositTotal = sum(lines.filter((l) => l.kind === 'deposit'));
  const penaltyTotal = sum(lines.filter((l) => l.kind === 'penalty'));
  return {
    lines,
    subtotal: subtotalNow(),
    discountTotal,
    taxTotal,
    depositTotal,
    penaltyTotal,
    total: subtotalNow() + discountTotal + taxTotal + depositTotal + penaltyTotal,
    skippedDiscounts,
  };
}

// ------------------------------------------------------------------ proration
const DAY = 86_400_000;
const daysBetween = (a: Date, b: Date) => Math.floor((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY) + 1;
const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Share of a billing period the student will actually occupy (0..1). */
export function prorationFactor(p: {
  periodStart: Date;
  periodEnd: Date;
  stayStart: Date;
  stayEnd?: Date;
  method?: 'daily' | 'weekly' | 'half_month';
}): number {
  const stayEnd = p.stayEnd ?? p.periodEnd;
  const start = new Date(Math.max(p.stayStart.getTime(), p.periodStart.getTime()));
  const end = new Date(Math.min(stayEnd.getTime(), p.periodEnd.getTime()));
  if (end < start) return 0;
  const periodDays = daysBetween(p.periodStart, p.periodEnd);
  const stayDays = daysBetween(start, end);
  switch (p.method ?? 'daily') {
    case 'weekly': return Math.min(1, Math.ceil(stayDays / 7) / Math.ceil(periodDays / 7));
    case 'half_month': return start.getUTCDate() >= 16 && start.getUTCMonth() === p.periodStart.getUTCMonth() ? 0.5 : 1;
    default: return Math.min(1, stayDays / periodDays);
  }
}

// ------------------------------------------------------------------ instalments
export interface InstalmentPart { percent: number; dueInDays: number }
export interface Instalment { sequence: number; percent: number; amount: number; dueDate: Date }

/** Splits a total into instalments; the last one absorbs rounding so the parts always add up. */
export function buildInstalments(
  total: number,
  parts: InstalmentPart[],
  startDate: Date,
  rounding: RoundingConfig = DEFAULT_ROUNDING,
): Instalment[] {
  let allocated = 0;
  return parts.map((p, i) => {
    const last = i === parts.length - 1;
    const amount = last ? total - allocated : roundAmount((total * p.percent) / 100, rounding);
    allocated += amount;
    return { sequence: i + 1, percent: p.percent, amount, dueDate: new Date(startDate.getTime() + p.dueInDays * DAY) };
  });
}
