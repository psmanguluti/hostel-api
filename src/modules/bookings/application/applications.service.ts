import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { canAccessHostel, hostelScopeFilter } from '../../../common/auth/scope';
import { CounterService } from '../../../common/counters/counter.service';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import {
  availableTransitions, checkTransition, isTransitionDefined, WorkflowDefinition,
} from '../../../common/workflow/workflow';
import { HostelsService } from '../../hostels/application/hostels.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { PricingService } from '../../pricing/application/pricing.service';
import { RoomsService } from '../../rooms/application/rooms.service';
import { genderAllowed, policyForBlock } from '../../rooms/domain/allocation';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import { Application } from '../domain/application.entity';
import { ApplicationRepository } from '../domain/bookings.repository';
import { ApplicationQueryDto, ApplicationTransitionDto, ApplyDto, OfferDto } from './dto/bookings.dto';
import { BookingsService } from './bookings.service';

const OPEN = ['submitted', 'under_review', 'waitlisted', 'offered', 'accepted'];
/** These moves have side effects (beds, invoices) and only happen through their own actions. */
const DEDICATED = ['offered', 'accepted', 'confirmed', 'expired'];

@Injectable()
export class ApplicationsService {
  private readonly logger = new Logger('Applications');

  constructor(
    private readonly repo: ApplicationRepository,
    private readonly hostels: HostelsService,
    private readonly rooms: RoomsService,
    private readonly pricing: PricingService,
    private readonly bookings: BookingsService,
    private readonly settings: SettingsService,
    private readonly counters: CounterService,
    private readonly notifications: NotificationsService,
    private readonly users: UsersService,
  ) {}

  private manage = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.BOOKINGS_MANAGE);
  private readAll = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.BOOKINGS_READ_ALL);
  private wf = (hostelId: string) => this.settings.get<WorkflowDefinition>('applications.workflow', hostelId);

  // ------------------------------------------------------------ apply
  async apply(user: AuthUser, dto: ApplyDto) {
    await this.hostels.view(user, dto.hostelId); // published hostels only
    const start = new Date(dto.startDate);
    if (start.getTime() < Date.now() - 86_400_000) throw new BadRequestException('The start date is in the past');
    if (dto.endDate && new Date(dto.endDate) <= start) throw new BadRequestException('endDate must be after startDate');

    const open = await this.repo.findOne({ studentId: user.id, status: { $in: OPEN } });
    if (open) throw new ConflictException(`You already have an open application (${open.refNo})`);
    if (await this.bookings.findOpenForStudent(user.id)) throw new ConflictException('You already have an accommodation booking');

    // validates package, eligibility, add-ons, billing period... and prices it from the stored profile
    const quote = await this.pricing.quote(user, {
      packageId: dto.packageId, hostelId: dto.hostelId, roomCategory: dto.roomCategory, billingPeriod: dto.billingPeriod,
      periods: dto.periods ?? 1, startDate: dto.startDate, addOns: dto.addOns ?? [], instalmentPlan: dto.instalmentPlan,
    } as any);

    const profile = await this.users.getById(user.id);
    const workflow = await this.wf(dto.hostelId);
    const bed = await this.rooms.findAvailableBed(dto.hostelId, dto.roomCategory, profile.gender);
    const waitlist = !bed && (await this.settings.get<boolean>('applications.autoWaitlist', dto.hostelId)) && isTransitionDefined(workflow, workflow.initial, 'waitlisted');

    const now = new Date();
    const history: Application['history'] = [{ to: workflow.initial, by: user.id, at: now }];
    if (waitlist) history.push({ from: workflow.initial, to: 'waitlisted', by: 'system', note: 'No free bed of this type right now', at: now });
    const app = await this.repo.create({
      refNo: await this.counters.reference(await this.settings.get<string>('applications.refPrefix')),
      studentId: user.id, hostelId: dto.hostelId, packageId: dto.packageId, packageVersion: quote.packageVersion,
      roomCategory: dto.roomCategory, billingPeriod: dto.billingPeriod, periods: dto.periods ?? 1, startDate: start,
      endDate: dto.endDate ? new Date(dto.endDate) : undefined, addOns: dto.addOns ?? [], instalmentPlan: dto.instalmentPlan, notes: dto.notes,
      status: waitlist ? 'waitlisted' : workflow.initial, history,
      quote: { currency: quote.currency, subtotal: quote.breakdown.subtotal, discountTotal: quote.breakdown.discountTotal, depositTotal: quote.breakdown.depositTotal, total: quote.breakdown.total },
    } as Partial<Application>);

    void this.notifications.notify('application.submitted', [user.id], {
      refNo: app.refNo, statusLabel: workflow.states[app.status]?.label ?? app.status, applicationId: app.id,
    }, { hostelId: dto.hostelId });
    return this.view(user, app);
  }

  // ------------------------------------------------------------ read
  async list(user: AuthUser, q: ApplicationQueryDto): Promise<Page<Application>> {
    const filter: Record<string, any> = {};
    if (this.readAll(user)) {
      Object.assign(filter, hostelScopeFilter(user));
      if (q.studentId) filter.studentId = q.studentId;
      if (q.hostelId) {
        if (!canAccessHostel(user, q.hostelId)) return { items: [], total: 0, page: q.page, limit: q.limit };
        filter.hostelId = q.hostelId;
      }
    } else {
      filter.studentId = user.id;
    }
    if (q.status) filter.status = q.status;
    return this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort) });
  }

  async get(user: AuthUser, id: string) {
    return this.view(user, await this.loadAccessible(user, id));
  }

  // ------------------------------------------------------------ actions
  async transition(user: AuthUser, id: string, dto: ApplicationTransitionDto) {
    if (DEDICATED.includes(dto.to)) throw new BadRequestException(`"${dto.to}" happens through its own action (offer, accept) or automatically`);
    const app = await this.loadAccessible(user, id);
    const workflow = await this.wf(app.hostelId);
    const check = checkTransition(workflow, app.status, dto.to, { permissions: user.permissions, isOwner: app.studentId === user.id });
    if (!check.ok) throw new BadRequestException((check as any).reason);
    if ((check as any).transition.requireNote && !dto.note?.trim()) throw new BadRequestException('A note is required for this change');

    const releasesBed = !!app.offer && ['declined', 'cancelled', 'rejected'].includes(dto.to);
    const moved = await this.repo.applyTransition(id, { from: app.status, to: dto.to, by: user.id, note: dto.note, at: new Date() }, {}, releasesBed ? ['offer'] : []);
    if (!moved) throw new ConflictException('The application changed in the meantime');
    if (releasesBed) {
      await this.rooms.releaseBed(app.offer.roomId, app.offer.bedNumber);
      void this.promoteWaitlist(app.hostelId, app.roomCategory);
    }
    if (app.studentId !== user.id) {
      void this.notifications.notify('application.status', [app.studentId], { refNo: app.refNo, statusLabel: workflow.states[dto.to]?.label ?? dto.to, note: dto.note ?? '', applicationId: app.id }, { hostelId: app.hostelId });
    }
    return this.view(user, moved);
  }

  /** Staff offers a bed: a specific one, or the first suitable free bed. The bed is reserved immediately. */
  async offer(user: AuthUser, id: string, dto: OfferDto) {
    const app = await this.repo.findById(id);
    if (!app || !this.manage(user) || !canAccessHostel(user, app.hostelId)) throw new NotFoundException('Application not found');
    return this.view(user, await this.makeOffer(app, user.id, dto));
  }

  private async makeOffer(app: Application, by: string, choice?: OfferDto): Promise<Application> {
    const workflow = await this.wf(app.hostelId);
    if (!isTransitionDefined(workflow, app.status, 'offered')) throw new BadRequestException(`A bed cannot be offered while the application is "${app.status}"`);
    const [student, hostel] = await Promise.all([this.users.getById(app.studentId), this.hostels.getOrThrow(app.hostelId)]);

    let room: any = null;
    let bedNumber = 0;
    for (let attempt = 0; attempt < 3 && !room; attempt++) {
      if (choice?.roomId) {
        const r = await this.rooms.getOrThrow(choice.roomId);
        if (r.hostelId !== app.hostelId) throw new BadRequestException('That room is in a different hostel');
        if (r.category !== app.roomCategory) throw new BadRequestException(`The application is for a ${app.roomCategory} room`);
        if (!genderAllowed(policyForBlock(hostel, r.block), student.gender)) throw new BadRequestException('That block does not accept this student');
        const n = choice.bedNumber ?? r.beds.find((b) => b.status === 'available')?.number;
        if (!n || !(await this.rooms.reserveBed(r.id, n))) throw new ConflictException('That bed is not available');
        room = r; bedNumber = n;
      } else {
        const pick = await this.rooms.findAvailableBed(app.hostelId, app.roomCategory, student.gender);
        if (!pick) throw new BadRequestException('No suitable free bed');
        if (await this.rooms.reserveBed(pick.room.id, pick.bedNumber)) { room = pick.room; bedNumber = pick.bedNumber; }
      }
    }
    if (!room) throw new ConflictException('Could not reserve a bed. Please try again.');

    const hours = await this.settings.get<number>('applications.offerHours', app.hostelId);
    const label = `${room.block}, room ${room.number}, bed ${bedNumber}`;
    const expiresAt = new Date(Date.now() + hours * 3_600_000);
    const updated = await this.repo.applyTransition(app.id, { from: app.status, to: 'offered', by, at: new Date() }, { offer: { roomId: room.id, bedNumber, label, expiresAt, offeredBy: by } });
    if (!updated) {
      await this.rooms.releaseBed(room.id, bedNumber); // lost a race: give the bed back
      throw new ConflictException('The application changed in the meantime');
    }
    void this.notifications.notify('application.offered', [app.studentId], { room: label, offerExpiresAt: expiresAt.toISOString().slice(0, 16).replace('T', ' '), applicationId: app.id }, { hostelId: app.hostelId });
    return updated;
  }

  /** The student accepts: a booking and its invoice are created from a fresh, trusted price. */
  async accept(user: AuthUser, id: string) {
    const app = await this.repo.findById(id);
    if (!app || app.studentId !== user.id) throw new NotFoundException('Application not found');
    if (app.status !== 'offered' || !app.offer) throw new BadRequestException('There is no open offer on this application');
    if (new Date(app.offer.expiresAt) < new Date()) {
      await this.expireOffer(app);
      throw new BadRequestException('This offer has expired');
    }
    const claimed = await this.repo.applyTransition(id, { from: 'offered', to: 'accepted', by: user.id, at: new Date() });
    if (!claimed) throw new ConflictException('The offer changed in the meantime');
    try {
      const { booking, invoice } = await this.bookings.createFromApplication(user, claimed);
      return { application: await this.view(user, (await this.repo.findById(id)) ?? claimed), booking, invoice };
    } catch (e) {
      await this.repo.applyTransition(id, { from: 'accepted', to: 'offered', by: 'system', note: 'Could not create the booking', at: new Date() });
      throw e;
    }
  }

  decline(user: AuthUser, id: string) {
    return this.transition(user, id, { to: 'declined' });
  }

  // ------------------------------------------------------------ scheduled jobs and events
  private async expireOffer(app: Application) {
    const moved = await this.repo.applyTransition(app.id, { from: 'offered', to: 'expired', by: 'system', note: 'Offer not accepted in time', at: new Date() }, {}, ['offer']);
    if (!moved) return;
    await this.rooms.releaseBed(app.offer.roomId, app.offer.bedNumber);
    void this.notifications.notify('application.status', [app.studentId], { refNo: app.refNo, statusLabel: 'Offer expired', note: 'The reserved bed was released.' }, { hostelId: app.hostelId });
    void this.promoteWaitlist(app.hostelId, app.roomCategory);
  }

  async expireOffers(): Promise<number> {
    const expired = await this.repo.findExpiredOffers(new Date());
    for (const app of expired) await this.expireOffer(app);
    return expired.length;
  }

  /** Offers freed beds to the waiting list, first come first served (skips students a bed does not suit). */
  @OnEvent('bed.released', { async: true })
  async onBedReleased(e: { hostelId: string; roomCategory: string }) {
    await this.promoteWaitlist(e.hostelId, e.roomCategory);
  }

  async promoteWaitlist(hostelId?: string, roomCategory?: string): Promise<number> {
    let offers = 0;
    try {
      const keys = hostelId && roomCategory ? [{ hostelId, roomCategory }] : await this.repo.waitlistKeys();
      for (const k of keys) {
        for (const app of await this.repo.findWaitlisted(k.hostelId, k.roomCategory, 20)) {
          try {
            await this.makeOffer(app, 'system');
            offers++;
          } catch (e: any) {
            if (!/No suitable free bed|does not accept|not available/i.test(String(e?.message))) this.logger.warn(`Waitlist offer for ${app.refNo} failed: ${e?.message}`);
          }
        }
      }
    } catch (e: any) {
      this.logger.error(`promoteWaitlist failed: ${e?.message}`);
    }
    return offers;
  }

  // ------------------------------------------------------------ helpers
  private async loadAccessible(user: AuthUser, id: string): Promise<Application> {
    const app = await this.repo.findById(id);
    if (!app) throw new NotFoundException('Application not found');
    if (app.studentId === user.id) return app;
    if (this.readAll(user) && canAccessHostel(user, app.hostelId)) return app;
    throw new NotFoundException('Application not found');
  }

  private async view(user: AuthUser, app: Application) {
    const workflow = await this.wf(app.hostelId);
    return {
      ...app,
      statusLabel: workflow.states[app.status]?.label ?? app.status,
      availableTransitions: availableTransitions(workflow, app.status, { permissions: user.permissions, isOwner: app.studentId === user.id })
        .filter((t) => !DEDICATED.includes(t.to))
        .map((t) => ({ to: t.to, label: workflow.states[t.to]?.label ?? t.to, requireNote: !!t.requireNote })),
      canAccept: app.status === 'offered' && app.studentId === user.id,
    };
  }
}
