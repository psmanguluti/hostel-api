import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { canAccessHostel, hostelScopeFilter } from '../../../common/auth/scope';
import { CounterService } from '../../../common/counters/counter.service';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import { HostelsService } from '../../hostels/application/hostels.service';
import { InvoicesService } from '../../invoices/application/invoices.service';
import { LedgerService } from '../../invoices/application/ledger.service';
import { outstanding } from '../../invoices/domain/invoice-logic';
import { MediaService } from '../../media/application/media.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { PricingService } from '../../pricing/application/pricing.service';
import { genderAllowed, policyForBlock } from '../../rooms/domain/allocation';
import { RoomsService } from '../../rooms/application/rooms.service';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import { Application } from '../domain/application.entity';
import { Booking } from '../domain/booking.entity';
import { ApplicationRepository, BookingRepository } from '../domain/bookings.repository';
import { cancellationOutcome, checkoutSettlement, paidPercent } from '../domain/settlement';
import { BookingQueryDto, CancelBookingDto, CheckInDto, CheckOutDto, TransferDto } from './dto/bookings.dto';

const OPEN: Booking['status'][] = ['pending_payment', 'confirmed', 'checked_in'];

@Injectable()
export class BookingsService {
  private readonly logger = new Logger('Bookings');

  constructor(
    private readonly repo: BookingRepository,
    private readonly applications: ApplicationRepository,
    private readonly rooms: RoomsService,
    private readonly hostels: HostelsService,
    private readonly pricing: PricingService,
    private readonly invoices: InvoicesService,
    private readonly ledger: LedgerService,
    private readonly media: MediaService,
    private readonly settings: SettingsService,
    private readonly counters: CounterService,
    private readonly notifications: NotificationsService,
    private readonly users: UsersService,
    private readonly events: EventEmitter2,
  ) {}

  private manage = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.BOOKINGS_MANAGE);
  private readAll = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.BOOKINGS_READ_ALL);

  // ------------------------------------------------------------ creation (from an accepted offer)
  /** Re-prices the application with trusted data, creates the booking and its invoice. */
  async createFromApplication(user: AuthUser, app: Application): Promise<{ booking: Booking; invoice: any }> {
    if (!app.offer) throw new BadRequestException('There is no bed offer to accept');
    const quote = await this.pricing.quote(user, {
      packageId: app.packageId, hostelId: app.hostelId, roomCategory: app.roomCategory, billingPeriod: app.billingPeriod,
      periods: app.periods, startDate: new Date(app.startDate).toISOString(), addOns: app.addOns, instalmentPlan: app.instalmentPlan,
    } as any);

    const now = new Date();
    const holdHours = await this.settings.get<number>('bookings.holdHours', app.hostelId);
    const booking = await this.repo.create({
      refNo: await this.counters.reference(await this.settings.get<string>('bookings.refPrefix')),
      applicationId: app.id, studentId: app.studentId, hostelId: app.hostelId,
      roomId: app.offer.roomId, bedNumber: app.offer.bedNumber, roomLabel: app.offer.label,
      packageId: app.packageId, packageVersion: quote.packageVersion, roomCategory: app.roomCategory,
      startDate: app.startDate, endDate: app.endDate, status: 'pending_payment',
      holdExpiresAt: new Date(now.getTime() + holdHours * 3_600_000),
      history: [{ status: 'pending_payment', by: user.id, at: now }], transfers: [],
    } as Partial<Booking>);

    let invoice;
    try {
      invoice = await this.invoices.createFromQuote({
        studentId: app.studentId, hostelId: app.hostelId, bookingId: booking.id, currency: quote.currency,
        breakdown: quote.breakdown, instalments: quote.instalments, ruleVersions: quote.ruleVersions,
        packageId: app.packageId, packageVersion: quote.packageVersion,
      });
    } catch (e) {
      await this.repo.delete(booking.id); // never leave a booking without an invoice
      throw e;
    }
    await this.applications.update(app.id, { bookingId: booking.id });
    const updated = await this.repo.update(booking.id, { invoiceId: invoice.id });
    if (quote.breakdown.total === 0) return { booking: (await this.confirm(updated, 'system')) ?? updated, invoice };
    return { booking: updated, invoice };
  }

  /** A confirmed booking: enough has been paid. */
  private async confirm(booking: Booking, by: string): Promise<Booking | null> {
    const confirmed = await this.repo.applyTransition(booking.id, 'confirmed', { status: 'confirmed', by, at: new Date() }, { holdExpiresAt: null }, 'pending_payment');
    if (!confirmed) return null;
    await this.applications.applyTransition(booking.applicationId, { from: 'accepted', to: 'confirmed', by: 'system', at: new Date() });
    const hostel = await this.hostels.getOrThrow(booking.hostelId);
    void this.notifications.notify('booking.confirmed', [booking.studentId], { refNo: booking.refNo, hostel: hostel.name, bookingId: booking.id }, { hostelId: booking.hostelId });
    return confirmed;
  }

  /** Listens to the invoices module: confirm the booking once the required share has been paid. */
  @OnEvent('invoice.payment_applied', { async: true })
  async onInvoicePaymentApplied(e: { bookingId?: string; paidTotal: number; total: number }) {
    try {
      if (!e.bookingId) return;
      const booking = await this.repo.findById(e.bookingId);
      if (!booking || booking.status !== 'pending_payment') return;
      const min = await this.settings.get<number>('bookings.minPaidPercentToConfirm', booking.hostelId);
      if (paidPercent(e.paidTotal, e.total) >= min) await this.confirm(booking, 'system');
    } catch (err: any) {
      this.logger.error(`Could not confirm booking ${e.bookingId}: ${err?.message}`);
    }
  }

  // ------------------------------------------------------------ reading
  async list(user: AuthUser, q: BookingQueryDto): Promise<Page<Booking>> {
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

  async view(user: AuthUser, id: string) {
    const booking = await this.loadAccessible(user, id);
    const invoice = booking.invoiceId ? await this.invoices.getInternal(booking.invoiceId).catch(() => null) : null;
    return {
      ...booking,
      invoice: invoice && { id: invoice.id, number: invoice.number, total: invoice.total, paidTotal: invoice.paidTotal, status: invoice.status, currency: invoice.currency },
    };
  }

  /** The student's current accommodation (confirmed or checked in). */
  currentFor(studentId: string): Promise<Booking | null> {
    return this.repo.findOne({ studentId, status: { $in: ['confirmed', 'checked_in'] } });
  }

  findByIdInternal(id: string): Promise<Booking | null> {
    return this.repo.findById(id);
  }

  /** Hostels where the student has an open booking (feeds notices and visitor rules). */
  async hostelIdsFor(studentId: string): Promise<string[]> {
    const open = await this.repo.find({ studentId, status: { $in: ['confirmed', 'checked_in'] } });
    return Array.from(new Set(open.map((b) => b.hostelId)));
  }

  /** Students with an active booking, optionally limited to some hostels (notice audiences). */
  async activeStudentIds(hostelIds?: string[]): Promise<string[]> {
    const filter: Record<string, any> = { status: { $in: ['confirmed', 'checked_in'] } };
    if (hostelIds?.length) filter.hostelId = { $in: hostelIds };
    return Array.from(new Set((await this.repo.find(filter)).map((b) => b.studentId))).slice(0, 5000);
  }

  findOpenForStudent(studentId: string): Promise<Booking | null> {
    return this.repo.findOne({ studentId, status: { $in: OPEN } });
  }

  // ------------------------------------------------------------ check-in / check-out
  async checkIn(user: AuthUser, id: string, dto: CheckInDto): Promise<Booking> {
    const booking = await this.loadManaged(user, id);
    if (booking.status !== 'confirmed') throw new BadRequestException(`Only confirmed bookings can be checked in (this one is ${booking.status})`);
    const invoice = await this.invoices.getInternal(booking.invoiceId);
    const min = await this.settings.get<number>('bookings.minPaidPercentToCheckIn', booking.hostelId);
    if (paidPercent(invoice.paidTotal, invoice.total) < min) {
      throw new BadRequestException(`At least ${min}% of the invoice must be paid before check-in`);
    }
    if (dto.photoIds?.length) await this.media.attach(user, dto.photoIds, 'booking', booking.id);
    if (!(await this.rooms.occupyBed(booking.roomId, booking.bedNumber))) throw new ConflictException('The reserved bed is not available. Check the room.');
    const now = new Date();
    return this.repo.applyTransition(
      id, 'checked_in', { status: 'checked_in', by: user.id, at: now },
      { checkIn: { at: now, by: user.id, notes: dto.notes, items: dto.items ?? [], photoIds: dto.photoIds ?? [], keyNumber: dto.keyNumber } },
      'confirmed',
    );
  }

  /** Records the inspection, bills damages, settles the deposit and frees the bed. */
  async checkOut(user: AuthUser, id: string, dto: CheckOutDto): Promise<Booking> {
    const booking = await this.loadManaged(user, id);
    if (booking.status !== 'checked_in') throw new BadRequestException(`Only checked-in bookings can be checked out (this one is ${booking.status})`);
    if (dto.photoIds?.length) await this.media.attach(user, dto.photoIds, 'booking', booking.id);

    const damages = dto.damages ?? [];
    for (const d of damages) await this.invoices.addAdjustment(booking.invoiceId, `Damage: ${d.description}`, d.amount, 'check-out inspection', user.id);
    const invoice = await this.invoices.getInternal(booking.invoiceId);
    const settlement = checkoutSettlement({
      depositTotal: invoice.depositTotal, paidTotal: invoice.paidTotal,
      damagesTotal: damages.reduce((s, d) => s + d.amount, 0), outstandingAfterDamages: outstanding(invoice.instalments),
    });
    // The deposit that is due back becomes credit on the account; finance pays it out with a payment refund.
    await this.ledger.credit(booking.studentId, settlement.refundDue, 'deposit_refund', { invoiceId: invoice.id, note: `Deposit refund due after check-out ${booking.refNo}`, by: user.id });

    await this.rooms.releaseBed(booking.roomId, booking.bedNumber);
    const now = new Date();
    const done = await this.repo.applyTransition(
      id, 'checked_out', { status: 'checked_out', by: user.id, at: now },
      { checkOut: { at: now, by: user.id, notes: dto.notes, damages, photoIds: dto.photoIds ?? [], keysReturned: dto.keysReturned ?? true, settlement } },
      'checked_in',
    );
    this.events.emit('bed.released', { hostelId: booking.hostelId, roomCategory: booking.roomCategory });
    return done;
  }

  // ------------------------------------------------------------ transfer
  /** Moves the student to another bed. Price differences between categories are NOT adjusted automatically. */
  async transfer(user: AuthUser, id: string, dto: TransferDto): Promise<Booking> {
    const booking = await this.loadManaged(user, id);
    if (!['confirmed', 'checked_in'].includes(booking.status)) throw new BadRequestException('Only confirmed or checked-in bookings can be moved');
    const room = await this.rooms.getOrThrow(dto.roomId);
    if (room.hostelId !== booking.hostelId) throw new BadRequestException('The new room is in a different hostel');
    const [hostel, student] = await Promise.all([this.hostels.getOrThrow(booking.hostelId), this.users.getById(booking.studentId)]);
    if (!genderAllowed(policyForBlock(hostel, room.block), student.gender)) throw new BadRequestException('That block does not accept this student');

    const bedNumber = dto.bedNumber ?? room.beds.find((b) => b.status === 'available')?.number;
    if (!bedNumber || !(await this.rooms.reserveBed(room.id, bedNumber))) throw new ConflictException('No free bed there');
    if (booking.status === 'checked_in') await this.rooms.occupyBed(room.id, bedNumber);
    await this.rooms.releaseBed(booking.roomId, booking.bedNumber);

    const label = `${room.block}, room ${room.number}, bed ${bedNumber}`;
    const now = new Date();
    const updated = await this.repo.update(id, {
      roomId: room.id, bedNumber, roomLabel: label,
      transfers: [...booking.transfers, { fromRoomId: booking.roomId, fromBed: booking.bedNumber, toRoomId: room.id, toBed: bedNumber, by: user.id, reason: dto.reason, at: now }],
      history: [...booking.history, { status: `moved to ${label}`, by: user.id, note: dto.reason, at: now }],
    } as Partial<Booking>);
    this.events.emit('bed.released', { hostelId: booking.hostelId, roomCategory: booking.roomCategory });
    void this.notifications.notify('application.status', [booking.studentId], { refNo: booking.refNo, statusLabel: `moved to ${label}`, note: dto.reason }, { hostelId: booking.hostelId });
    return updated;
  }

  // ------------------------------------------------------------ cancellation
  async cancel(user: AuthUser, id: string, dto: CancelBookingDto): Promise<Booking> {
    const booking = await this.loadAccessible(user, id);
    const staff = this.manage(user) && canAccessHostel(user, booking.hostelId);
    if (booking.studentId !== user.id && !staff) throw new NotFoundException('Booking not found');
    if (!['pending_payment', 'confirmed'].includes(booking.status)) throw new BadRequestException('Only bookings that have not started can be cancelled. Use check-out instead.');
    return this.doCancel(booking, user.id, dto.reason);
  }

  private async doCancel(booking: Booking, by: string, reason: string): Promise<Booking> {
    const claimed = await this.repo.applyTransition(booking.id, 'cancelled', { status: 'cancelled', by, note: reason, at: new Date() }, { holdExpiresAt: null }, ['pending_payment', 'confirmed']);
    if (!claimed) throw new ConflictException('The booking changed in the meantime');
    await this.rooms.releaseBed(booking.roomId, booking.bedNumber);

    let outcome = { fee: 0, refundable: 0, paid: 0 };
    if (booking.invoiceId) {
      const invoice = await this.invoices.getInternal(booking.invoiceId);
      if (invoice.status !== 'void') {
        if (invoice.paidTotal === 0) {
          await this.invoices.voidInternal(invoice.id, `Booking ${booking.refNo} cancelled: ${reason}`, by);
        } else {
          const owed = outstanding(invoice.instalments);
          if (owed > 0) await this.invoices.addAdjustment(invoice.id, 'Booking cancelled', -owed, reason, by);
          const [freeDays, feePercent] = await Promise.all([
            this.settings.get<number>('bookings.freeCancellationDays', booking.hostelId),
            this.settings.get<number>('bookings.cancellationFeePercent', booking.hostelId),
          ]);
          const o = cancellationOutcome({ paid: invoice.paidTotal, startDate: new Date(booking.startDate), now: new Date(), freeDays, feePercent });
          // what the student gets back becomes credit; finance pays it out with a payment refund
          await this.ledger.credit(booking.studentId, o.refundable, 'cancellation', { invoiceId: invoice.id, note: `Refundable after cancelling ${booking.refNo} (fee ${o.fee})`, by });
          outcome = { fee: o.fee, refundable: o.refundable, paid: invoice.paidTotal };
        }
      }
    }
    const done = await this.repo.update(booking.id, { cancellation: { at: new Date(), by, reason, ...outcome } } as Partial<Booking>);
    await this.applications.applyTransition(booking.applicationId, { from: 'confirmed', to: 'cancelled', by, note: reason, at: new Date() }).catch(() => undefined);
    void this.notifications.notify('application.status', [booking.studentId], { refNo: booking.refNo, statusLabel: 'Booking cancelled', note: reason }, { hostelId: booking.hostelId });
    this.events.emit('bed.released', { hostelId: booking.hostelId, roomCategory: booking.roomCategory });
    return done;
  }

  // ------------------------------------------------------------ scheduled job
  /** Cancels bookings that stayed unpaid past their hold time and frees their beds. */
  async expireUnpaid(): Promise<number> {
    let n = 0;
    for (const b of await this.repo.findHoldExpired(new Date())) {
      try {
        await this.doCancel(b, 'system', 'Not paid in time');
        await this.applications.applyTransition(b.applicationId, { from: 'accepted', to: 'expired', by: 'system', note: 'Not paid in time', at: new Date() }).catch(() => undefined);
        n++;
      } catch (e: any) {
        this.logger.warn(`Could not expire booking ${b.refNo}: ${e?.message}`);
      }
    }
    return n;
  }

  // ------------------------------------------------------------ helpers
  private async loadAccessible(user: AuthUser, id: string): Promise<Booking> {
    const booking = await this.repo.findById(id);
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.studentId === user.id) return booking;
    if (this.readAll(user) && canAccessHostel(user, booking.hostelId)) return booking;
    throw new NotFoundException('Booking not found');
  }

  private async loadManaged(user: AuthUser, id: string): Promise<Booking> {
    const booking = await this.repo.findById(id);
    if (!booking || !this.manage(user) || !canAccessHostel(user, booking.hostelId)) throw new NotFoundException('Booking not found');
    return booking;
  }
}
