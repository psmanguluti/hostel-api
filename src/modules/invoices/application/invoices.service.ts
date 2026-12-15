import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { canAccessHostel, hostelScopeFilter } from '../../../common/auth/scope';
import { CounterService } from '../../../common/counters/counter.service';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { Instalment, PriceBreakdown, PriceLine } from '../../pricing/domain/pricing-engine';
import { SettingsService } from '../../settings/application/settings.service';
import { Invoice } from '../domain/invoice.entity';
import {
  allocatePayment, deriveStatus, InstalmentRow, lateFeeAmount, lateFeesDue, LateFeePolicy, outstanding, paidTotal,
  reminderOffsetToday, reversePayment,
} from '../domain/invoice-logic';
import { InvoiceRepository } from '../domain/invoice.repository';
import { AdjustmentDto, InvoiceQueryDto, ManualInvoiceDto } from './dto/invoice.dto';
import { LedgerService } from './ledger.service';

export interface CreateInvoiceInput {
  studentId: string;
  hostelId: string;
  bookingId?: string;
  currency: string;
  breakdown: PriceBreakdown;
  instalments?: Instalment[];
  ruleVersions?: Array<{ ruleId: string; version: number }>;
  packageId?: string;
  packageVersion?: number;
  kind?: Invoice['kind'];
  notes?: string;
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const date = (d: Date) => new Date(d).toISOString().slice(0, 10);

@Injectable()
export class InvoicesService {
  constructor(
    private readonly repo: InvoiceRepository,
    private readonly ledger: LedgerService,
    private readonly counters: CounterService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
  ) {}

  // ------------------------------------------------------------ create
  async createFromQuote(input: CreateInvoiceInput): Promise<Invoice> {
    const now = new Date();
    const b = input.breakdown;
    const rows: InstalmentRow[] = (input.instalments?.length ? input.instalments : [{ sequence: 1, percent: 100, amount: b.total, dueDate: now }]).map((i) => ({
      sequence: i.sequence, percent: i.percent, amount: i.amount, dueDate: new Date(i.dueDate), paidAmount: 0, lateFeesApplied: 0, kind: 'regular',
    }));
    const prefix = await this.settings.get<string>('billing.invoicePrefix');
    const invoice = await this.repo.create({
      number: await this.counters.reference(prefix),
      studentId: input.studentId, hostelId: input.hostelId, bookingId: input.bookingId,
      kind: input.kind ?? 'accommodation', currency: input.currency, lines: b.lines,
      subtotal: b.subtotal, discountTotal: b.discountTotal, taxTotal: b.taxTotal, depositTotal: b.depositTotal,
      penaltyTotal: b.penaltyTotal, total: b.total, instalments: rows, paidTotal: 0,
      status: deriveStatus(rows, now), ruleVersions: input.ruleVersions ?? [], packageId: input.packageId,
      packageVersion: input.packageVersion, notes: input.notes, rev: 0, remindersSent: [], issuedAt: now,
    } as Partial<Invoice>);
    await this.ledger.debit(invoice.studentId, invoice.total, 'invoice', { invoiceId: invoice.id });
    void this.notifications.notify('invoice.issued', [invoice.studentId], {
      number: invoice.number, currency: invoice.currency, total: fmt(invoice.total), firstDue: fmt(rows[0].amount),
      firstDueDate: date(rows[0].dueDate), invoiceId: invoice.id,
    }, { hostelId: invoice.hostelId });
    return invoice;
  }

  /** Staff-issued invoice for fines, lost keys and other one-off charges. */
  async createManual(user: AuthUser, dto: ManualInvoiceDto): Promise<Invoice> {
    if (!canAccessHostel(user, dto.hostelId)) throw new ForbiddenException('You do not manage this hostel');
    const currency = await this.settings.get<string>('pricing.currency', dto.hostelId);
    const lines: PriceLine[] = dto.lines.map((l, i) => ({
      ruleId: 'manual', code: `manual_${i + 1}`, label: l.label, kind: 'penalty', component: 'manual', amount: l.amount,
    }));
    const total = lines.reduce((s, l) => s + l.amount, 0);
    const due = new Date(Date.now() + (dto.dueInDays ?? 14) * 86_400_000);
    return this.createFromQuote({
      studentId: dto.studentId, hostelId: dto.hostelId, currency, kind: 'manual', notes: dto.notes,
      breakdown: { lines, subtotal: 0, discountTotal: 0, taxTotal: 0, depositTotal: 0, penaltyTotal: total, total, skippedDiscounts: [] },
      instalments: [{ sequence: 1, percent: 100, amount: total, dueDate: due }],
    });
  }

  // ------------------------------------------------------------ read
  async list(user: AuthUser, q: InvoiceQueryDto): Promise<Page<Invoice>> {
    const filter: Record<string, any> = {};
    if (hasPermission(user.permissions, PERMISSIONS.INVOICES_READ_ALL)) {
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
    if (q.bookingId) filter.bookingId = q.bookingId;
    if (q.unpaidOnly) filter.status = { $in: ['issued', 'partially_paid', 'overdue'] };
    return this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort) });
  }

  async get(user: AuthUser, id: string): Promise<Invoice> {
    const invoice = await this.repo.findById(id);
    if (!invoice) throw new NotFoundException('Invoice not found');
    const staff = hasPermission(user.permissions, PERMISSIONS.INVOICES_READ_ALL) && canAccessHostel(user, invoice.hostelId);
    if (invoice.studentId !== user.id && !staff) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  /** Internal read without permission checks (other services have already authorised the caller). */
  async getInternal(id: string): Promise<Invoice> {
    const invoice = await this.repo.findById(id);
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  findByBooking(bookingId: string): Promise<Invoice[]> {
    return this.repo.find({ bookingId });
  }

  balance(studentId: string) {
    return this.ledger.balanceOf(studentId);
  }

  statement(studentId: string, page?: number, limit?: number) {
    return this.ledger.statement(studentId, page, limit);
  }

  // ------------------------------------------------------------ money in and out
  /** Applies a confirmed payment to an invoice. Retries when another request changed the invoice at the same time. */
  async applyPayment(invoiceId: string, amount: number): Promise<number> {
    const { applied, invoice } = await this.mutate(invoiceId, (inv) => {
      if (inv.status === 'void') throw new BadRequestException('Invoice is void');
      const r = allocatePayment(inv.instalments, amount);
      return { patch: { instalments: r.rows, paidTotal: paidTotal(r.rows), status: deriveStatus(r.rows, new Date(), inv.status) }, result: r.applied };
    }).then((m) => ({ applied: m.result, invoice: m.invoice }));
    this.events.emit('invoice.payment_applied', {
      invoiceId: invoice.id, bookingId: invoice.bookingId, studentId: invoice.studentId, hostelId: invoice.hostelId,
      paidTotal: invoice.paidTotal, total: invoice.total, status: invoice.status,
    });
    return applied;
  }

  /** Takes a refunded amount back off the invoice (newest instalments first). */
  async reversePayment(invoiceId: string, amount: number): Promise<number> {
    const m = await this.mutate(invoiceId, (inv) => {
      const r = reversePayment(inv.instalments, amount);
      return { patch: { instalments: r.rows, paidTotal: paidTotal(r.rows), status: deriveStatus(r.rows, new Date(), inv.status) }, result: r.reversed };
    });
    return m.result;
  }

  /** Staff adjustment: positive = extra charge, negative = credit (limited to what is still owed). */
  async adjust(user: AuthUser, id: string, dto: AdjustmentDto): Promise<Invoice> {
    if (dto.amount === 0) throw new BadRequestException('Amount cannot be zero');
    const existing = await this.getInternal(id);
    if (!canAccessHostel(user, existing.hostelId)) throw new NotFoundException('Invoice not found');
    return this.addAdjustment(id, dto.label, dto.amount, dto.reason, user.id);
  }

  /** Used by staff adjustments, check-out damages and cancellation fees. */
  async addAdjustment(id: string, label: string, amount: number, reason: string, by?: string): Promise<Invoice> {
    const now = new Date();
    const { invoice, result } = await this.mutate(id, (inv) => {
      if (inv.status === 'void') throw new BadRequestException('This invoice is void');
      if (amount > 0) {
        const rows = [...inv.instalments, { sequence: inv.instalments.length + 1, percent: 0, amount, dueDate: now, paidAmount: 0, lateFeesApplied: 0, kind: 'adjustment' as const }];
        const line: PriceLine = { ruleId: 'manual', code: 'adjustment', label, kind: 'penalty', component: 'adjustment', amount };
        return {
          patch: {
            instalments: rows, lines: [...inv.lines, line], total: inv.total + amount, penaltyTotal: inv.penaltyTotal + amount,
            status: deriveStatus(rows, now, inv.status),
          },
          result: amount,
        };
      }
      const credit = Math.min(-amount, outstanding(inv.instalments));
      if (credit <= 0) throw new BadRequestException('Nothing is owed on this invoice, so there is nothing to credit. Refund the payment instead.');
      // reduce unpaid amounts, newest instalment first
      const rows = inv.instalments.map((r) => ({ ...r }));
      let left = credit;
      for (const r of [...rows].sort((a, b) => b.dueDate.getTime() - a.dueDate.getTime())) {
        const take = Math.min(r.amount - r.paidAmount, left);
        r.amount -= take;
        left -= take;
        if (left <= 0) break;
      }
      const line: PriceLine = { ruleId: 'manual', code: 'credit', label, kind: 'discount', component: 'adjustment', amount: -credit };
      return {
        patch: {
          instalments: rows.filter((r) => r.amount > 0 || r.paidAmount > 0), lines: [...inv.lines, line], total: inv.total - credit,
          discountTotal: inv.discountTotal - credit, status: deriveStatus(rows, now, inv.status),
        },
        result: -credit,
      };
    });
    if (result > 0) await this.ledger.debit(invoice.studentId, result, 'adjustment', { invoiceId: id, note: `${label}: ${reason}`, by });
    else await this.ledger.credit(invoice.studentId, -result, 'adjustment', { invoiceId: id, note: `${label}: ${reason}`, by });
    return invoice;
  }

  async void(user: AuthUser, id: string, reason: string): Promise<Invoice> {
    const existing = await this.getInternal(id);
    if (!canAccessHostel(user, existing.hostelId)) throw new NotFoundException('Invoice not found');
    return this.voidInternal(id, reason, user.id);
  }

  async voidInternal(id: string, reason: string, by?: string): Promise<Invoice> {
    const { invoice } = await this.mutate(id, (inv) => {
      if (inv.status === 'void') throw new ConflictException('Invoice is already void');
      if (inv.paidTotal > 0) throw new BadRequestException('Money was already paid on this invoice. Refund the payment first.');
      return { patch: { status: 'void', voidedAt: new Date(), voidReason: reason }, result: 0 };
    });
    await this.ledger.credit(invoice.studentId, invoice.total, 'void', { invoiceId: id, note: reason, by });
    return invoice;
  }

  // ------------------------------------------------------------ scheduled jobs
  /** Adds a late fee instalment to invoices with overdue unpaid instalments (policy: billing.lateFee). */
  async applyLateFees(): Promise<number> {
    const open = await this.repo.find({ status: { $in: ['issued', 'partially_paid', 'overdue'] } });
    const now = new Date();
    let charged = 0;
    for (const inv of open) {
      const policy = await this.settings.get<LateFeePolicy>('billing.lateFee', inv.hostelId);
      if (!policy.enabled) continue;
      const due = inv.instalments.filter((r) => lateFeesDue(r, policy, now) > 0);
      if (!due.length) continue;
      let fees = 0;
      try {
        await this.mutate(inv.id, (fresh) => {
          const rows = fresh.instalments.map((r) => ({ ...r }));
          const lines = [...fresh.lines];
          fees = 0;
          for (const r of rows.filter((x) => lateFeesDue(x, policy, now) > 0)) {
            const fee = lateFeeAmount(r, policy) * lateFeesDue(r, policy, now);
            if (fee <= 0) continue;
            r.lateFeesApplied += lateFeesDue(r, policy, now);
            rows.push({ sequence: rows.length + 1, percent: 0, amount: fee, dueDate: now, paidAmount: 0, lateFeesApplied: 0, kind: 'late_fee' });
            lines.push({ ruleId: 'late_fee', code: 'late_fee', label: `Late fee (instalment ${r.sequence})`, kind: 'penalty', component: 'late_fee', amount: fee });
            fees += fee;
          }
          return {
            patch: { instalments: rows, lines, total: fresh.total + fees, penaltyTotal: fresh.penaltyTotal + fees, status: deriveStatus(rows, now, fresh.status) },
            result: fees,
          };
        });
      } catch {
        continue; // changed by someone else; it will be picked up on the next run
      }
      if (fees > 0) {
        await this.ledger.debit(inv.studentId, fees, 'late_fee', { invoiceId: inv.id, note: 'Late payment fee' });
        charged++;
      }
    }
    return charged;
  }

  /** Marks invoices overdue and sends the configured reminders (once per instalment and offset). */
  async sendReminders(): Promise<number> {
    const open = await this.repo.find({ status: { $in: ['issued', 'partially_paid', 'overdue'] } });
    const now = new Date();
    let sent = 0;
    for (const inv of open) {
      const cfg = await this.settings.get<{ daysBefore: number[]; daysAfter: number[] }>('billing.reminders', inv.hostelId);
      const status = deriveStatus(inv.instalments, now, inv.status);
      const marks = [...(inv.remindersSent ?? [])];
      for (const r of inv.instalments) {
        const unpaidAmount = r.amount - r.paidAmount;
        if (unpaidAmount <= 0 || r.kind === 'late_fee') continue;
        const offset = reminderOffsetToday(r.dueDate, now, cfg);
        if (offset === null) continue;
        const key = `${r.sequence}:${offset}`;
        if (marks.includes(key)) continue;
        marks.push(key);
        void this.notifications.notify(offset > 0 ? 'invoice.overdue' : 'invoice.reminder', [inv.studentId], {
          number: inv.number, currency: inv.currency, amount: fmt(unpaidAmount), dueDate: date(r.dueDate), invoiceId: inv.id,
        }, { hostelId: inv.hostelId });
        sent++;
      }
      if (status !== inv.status || marks.length !== (inv.remindersSent ?? []).length) {
        await this.repo.update(inv.id, { status, remindersSent: marks });
      }
    }
    return sent;
  }

  // ------------------------------------------------------------ helpers
  /** Read-modify-write with optimistic concurrency (3 tries). */
  private async mutate<T>(
    id: string,
    fn: (inv: Invoice) => { patch: Partial<Invoice>; result: T },
  ): Promise<{ invoice: Invoice; result: T }> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const inv = await this.repo.findById(id);
      if (!inv) throw new NotFoundException('Invoice not found');
      const { patch, result } = fn(inv);
      const saved = await this.repo.saveIfUnchanged(id, inv.rev ?? 0, patch);
      if (saved) return { invoice: saved, result };
    }
    throw new ConflictException('The invoice is being changed by another request. Please try again.');
  }
}
