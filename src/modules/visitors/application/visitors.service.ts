import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { canAccessHostel, hostelScopeFilter } from '../../../common/auth/scope';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import { withinHours } from '../../../common/utils/time';
import { BookingsService } from '../../bookings/application/bookings.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { SettingsService } from '../../settings/application/settings.service';
import { VisitorPass } from '../domain/visitor.entity';
import { BlacklistRepository, VisitorRepository } from '../domain/visitor.repository';
import { generatePassCode, isBlacklisted, normalisePassCode, passWindow } from '../domain/visitor-logic';
import { BlacklistDto, GateCheckInDto, RegisterVisitorDto, VisitorQueryDto } from './dto/visitor.dto';

interface VisitorRules {
  maxActivePerResident: number;
  visitingHours: { start: string; end: string };
  passValidityHours: number;
  overnightAllowed: boolean;
}

@Injectable()
export class VisitorsService {
  constructor(
    private readonly repo: VisitorRepository,
    private readonly blacklist: BlacklistRepository,
    private readonly bookings: BookingsService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  private manage = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.VISITORS_MANAGE);

  /** A resident pre-registers a visitor and receives a pass code for the gate. */
  async register(user: AuthUser, dto: RegisterVisitorDto): Promise<VisitorPass> {
    const booking = await this.bookings.currentFor(user.id);
    if (!booking) throw new ForbiddenException('Only residents with a confirmed booking can register visitors');
    const hostelId = booking.hostelId;
    if (!(await this.settings.isEnabled('visitors', hostelId))) throw new ForbiddenException('Visitor registration is not enabled for this hostel');

    const rules = await this.settings.get<VisitorRules>('visitors.rules', hostelId);
    const expectedAt = new Date(dto.expectedAt);
    if (expectedAt.getTime() < Date.now() - 3_600_000) throw new BadRequestException('The visit time is in the past');
    if (dto.overnight && !rules.overnightAllowed) throw new BadRequestException('Overnight guests are not allowed in this hostel');

    const active = (await this.repo.find({ residentId: user.id, status: { $in: ['expected', 'checked_in'] } })).length;
    if (active >= rules.maxActivePerResident) throw new ConflictException(`You can have at most ${rules.maxActivePerResident} active visitors`);

    if (isBlacklisted(await this.blacklist.find({}), { idNumber: dto.visitorIdNumber, phone: dto.visitorPhone }, hostelId)) {
      throw new BadRequestException('This visitor cannot be registered. Please contact the hostel office.');
    }
    let passCode = generatePassCode();
    for (let i = 0; i < 5 && (await this.repo.findByCode(passCode)); i++) passCode = generatePassCode();

    return this.repo.create({
      ...dto, expectedAt, expectedUntil: dto.expectedUntil ? new Date(dto.expectedUntil) : undefined,
      overnight: !!dto.overnight, residentId: user.id, hostelId, passCode, status: 'expected',
    } as Partial<VisitorPass>);
  }

  async list(user: AuthUser, q: VisitorQueryDto): Promise<Page<VisitorPass>> {
    const filter: Record<string, any> = {};
    if (this.manage(user)) {
      Object.assign(filter, hostelScopeFilter(user));
      if (q.hostelId) {
        if (!canAccessHostel(user, q.hostelId)) return { items: [], total: 0, page: q.page, limit: q.limit };
        filter.hostelId = q.hostelId;
      }
    } else {
      filter.residentId = user.id;
    }
    if (q.status) filter.status = q.status;
    return this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort, { expectedAt: -1 }) });
  }

  /** Gate: verifies the pass (window, visiting hours, blacklist) and records the arrival. */
  async checkIn(user: AuthUser, dto: GateCheckInDto): Promise<VisitorPass> {
    const pass = await this.repo.findByCode(normalisePassCode(dto.passCode));
    if (!pass || !canAccessHostel(user, pass.hostelId)) throw new NotFoundException('Unknown pass code');
    if (pass.status !== 'expected') throw new BadRequestException(`This pass is ${pass.status.replace('_', ' ')}`);

    const rules = await this.settings.get<VisitorRules>('visitors.rules', pass.hostelId);
    const tz = await this.settings.get<string>('app.timezone');
    const now = new Date();
    const win = passWindow(pass, rules.passValidityHours);
    if (now < win.from || now > win.to) throw new BadRequestException('This pass is not valid at this time');
    if (!pass.overnight && !withinHours(now, tz, rules.visitingHours.start, rules.visitingHours.end)) {
      throw new BadRequestException(`Visiting hours are ${rules.visitingHours.start} to ${rules.visitingHours.end}`);
    }
    const idNumber = pass.visitorIdNumber ?? dto.idNumber;
    if (!idNumber) throw new BadRequestException('Record the visitor\'s ID number at the gate');
    if (isBlacklisted(await this.blacklist.find({}), { idNumber, phone: pass.visitorPhone }, pass.hostelId)) {
      await this.repo.update(pass.id, { status: 'denied', denialReason: 'Visitor is barred' });
      throw new ForbiddenException('This visitor is barred from the hostel');
    }
    const updated = await this.repo.update(pass.id, { status: 'checked_in', checkedInAt: now, checkedInBy: user.id, visitorIdNumber: idNumber });
    void this.notifications.notify('visitor.arrived', [pass.residentId], { visitor: pass.visitorName, visitorId: pass.id }, { hostelId: pass.hostelId });
    return updated;
  }

  async checkOut(user: AuthUser, id: string): Promise<VisitorPass> {
    const pass = await this.repo.findById(id);
    if (!pass || !canAccessHostel(user, pass.hostelId)) throw new NotFoundException('Visitor pass not found');
    if (pass.status !== 'checked_in') throw new BadRequestException('This visitor is not checked in');
    return this.repo.update(id, { status: 'checked_out', checkedOutAt: new Date(), checkedOutBy: user.id });
  }

  async cancel(user: AuthUser, id: string): Promise<VisitorPass> {
    const pass = await this.repo.findById(id);
    if (!pass || (pass.residentId !== user.id && !(this.manage(user) && canAccessHostel(user, pass.hostelId)))) throw new NotFoundException('Visitor pass not found');
    if (pass.status !== 'expected') throw new BadRequestException('Only passes that have not been used can be cancelled');
    return this.repo.update(id, { status: 'cancelled' });
  }

  /** Scheduled: marks unused passes as expired. */
  expireOld(): Promise<number> {
    return this.repo.expireOld(new Date(), 12 * 3_600_000);
  }

  // ------------------------------------------------------------ blacklist
  async addToBlacklist(user: AuthUser, dto: BlacklistDto) {
    if (!dto.idNumber && !dto.phone) throw new BadRequestException('Give an ID number or a phone number to bar');
    if (dto.hostelId ? !canAccessHostel(user, dto.hostelId) : !user.globalScope) throw new ForbiddenException('You may only bar visitors from your own hostels');
    return this.blacklist.create({ ...dto, hostelId: dto.hostelId ?? null, addedBy: user.id });
  }

  async listBlacklist(user: AuthUser) {
    const entries = await this.blacklist.find({});
    return user.globalScope ? entries : entries.filter((e) => !e.hostelId || canAccessHostel(user, e.hostelId));
  }

  async removeFromBlacklist(user: AuthUser, id: string) {
    const entry = await this.blacklist.findById(id);
    if (!entry || (entry.hostelId ? !canAccessHostel(user, entry.hostelId) : !user.globalScope)) throw new NotFoundException('Entry not found');
    await this.blacklist.delete(id);
  }
}
