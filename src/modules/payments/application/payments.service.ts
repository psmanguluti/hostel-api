import {
  BadGatewayException, BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { AuthUser } from '../../../common/auth/auth-user';
import { hasPermission, PERMISSIONS } from '../../../common/auth/permissions';
import { canAccessHostel, hostelScopeFilter } from '../../../common/auth/scope';
import { CounterService } from '../../../common/counters/counter.service';
import { Page } from '../../../common/domain/base.repository';
import { toSort } from '../../../common/dto/pagination.dto';
import { InvoicesService } from '../../invoices/application/invoices.service';
import { LedgerService } from '../../invoices/application/ledger.service';
import { Invoice } from '../../invoices/domain/invoice.entity';
import { outstanding } from '../../invoices/domain/invoice-logic';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { SettingsService } from '../../settings/application/settings.service';
import { UsersService } from '../../users/application/users.service';
import { Payment, PaymentRefund, ReconciliationRun } from '../domain/payment.entity';
import { PaymentProvider, ProviderEvent } from '../domain/payment.provider';
import { PaymentRepository, ReconciliationRepository } from '../domain/payment.repository';
import {
  allocateAcrossInvoices, allocateRefund, CAN_BECOME_SUCCESSFUL, nextPaymentStatus,
} from '../domain/payment-logic';
import { InitiatePaymentDto, PaymentQueryDto, RecordOfflinePaymentDto, RefundRequestDto } from './dto/payment.dto';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const PAYABLE = ['issued', 'partially_paid', 'overdue'];
const earliestUnpaidDue = (inv: Invoice) =>
  new Date(Math.min(...inv.instalments.filter((i) => i.amount > i.paidAmount).map((i) => new Date(i.dueDate).getTime()), Date.now() + 86_400_000 * 3650));

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');

  constructor(
    private readonly repo: PaymentRepository,
    private readonly recon: ReconciliationRepository,
    private readonly provider: PaymentProvider,
    private readonly invoices: InvoicesService,
    private readonly ledger: LedgerService,
    private readonly counters: CounterService,
    private readonly settings: SettingsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
    private readonly config: ConfigService,
  ) {}

  private isStaff = (u: AuthUser) => hasPermission(u.permissions, PERMISSIONS.PAYMENTS_READ_ALL);

  // ------------------------------------------------------------ online payment
  /** Starts an online payment for the caller's own invoices and returns where to send them to pay. */
  async initiate(user: AuthUser, dto: InitiatePaymentDto) {
    const invoices = await this.loadPayableInvoices(dto.invoiceIds, (inv) => inv.studentId === user.id);
    const { amount, allocations } = await this.planAmount(invoices, dto.amount);
    const currency = invoices[0].currency;
    const minAmount = await this.settings.get<number>('payments.minAmount');
    if (amount < minAmount && amount < invoices.reduce((s, i) => s + outstanding(i.instalments), 0)) {
      throw new BadRequestException(`The smallest online payment is ${currency} ${fmt(minAmount)}`);
    }

    const prefix = await this.settings.get<string>('payments.refPrefix');
    const expiryMin = await this.settings.get<number>('payments.expiryMinutes');
    const now = new Date();
    const payment = await this.repo.create({
      reference: await this.counters.reference(prefix),
      studentId: user.id, hostelId: invoices[0].hostelId, payerId: user.id,
      invoiceIds: invoices.map((i) => i.id), allocations, amount, currency,
      provider: this.provider.name as Payment['provider'], method: dto.method,
      status: 'initiated', statusHistory: [{ status: 'initiated', at: now }], events: [], anomalies: [], refunds: [],
      expiresAt: new Date(now.getTime() + expiryMin * 60_000),
    } as Partial<Payment>);

    const profile = await this.users.getById(user.id);
    const publicUrl = this.config.getOrThrow<string>('publicUrl');
    const returnUrl = `${this.config.getOrThrow<string>('payments.returnUrl')}?reference=${encodeURIComponent(payment.reference)}`;
    try {
      const r = await this.provider.createPayment({
        reference: payment.reference, amount, currency,
        description: `Hostel fees ${invoices.map((i) => i.number).join(', ')}`,
        customer: { name: profile.fullName, email: profile.email, phone: profile.phone },
        returnUrl, callbackUrl: `${publicUrl}/api/v1/payments/webhooks/${this.provider.name}`,
        expiresAt: payment.expiresAt, metadata: { paymentId: payment.id },
      });
      const pending = await this.repo.transition(payment.id, ['initiated'], 'pending', { providerRef: r.providerRef, checkoutUrl: r.checkoutUrl });
      if (r.status === 'successful') {
        await this.applyProviderEvent({ eventId: `create:${payment.id}`, reference: payment.reference, providerRef: r.providerRef, status: 'successful', amount, currency }, 'poll');
      }
      return this.view(pending ?? payment, user);
    } catch (e: any) {
      this.logger.error(`Could not start payment ${payment.reference}: ${e?.message}`);
      await this.repo.transition(payment.id, ['initiated'], 'failed', { failureReason: 'The payment provider could not be reached' });
      throw new BadGatewayException('The payment service is not available right now. Please try again shortly.');
    }
  }

  /** Entry point for gateway callbacks. Authenticity is verified with the provider's signature over the raw body. */
  async handleWebhook(providerName: string, headers: Record<string, any>, rawBody: Buffer | undefined) {
    if (providerName !== this.provider.name) throw new NotFoundException();
    if (!rawBody?.length) throw new BadRequestException('Empty body');
    const verification = this.provider.verifyWebhook(headers, rawBody);
    if (!verification.valid || !verification.event) {
      this.logger.warn(`Rejected ${providerName} webhook: ${verification.reason}`);
      throw new UnauthorizedException('Invalid signature');
    }
    await this.applyProviderEvent(verification.event, 'webhook');
    return { received: true };
  }

  /**
   * Applies a (verified) provider event. Safe to call many times with the same event: duplicates are dropped
   * by event id, and the transition to "successful" can be won by only one caller.
   */
  async applyProviderEvent(event: ProviderEvent, source: 'webhook' | 'poll' | 'mock' | 'reconciliation'): Promise<void> {
    const payment = await this.repo.findByReference(event.reference);
    if (!payment) {
      this.logger.warn(`Event ${event.eventId} for unknown reference ${event.reference}`);
      return;
    }
    const fresh = await this.repo.recordEvent(payment.id, { eventId: event.eventId, status: event.status, source, receivedAt: new Date() });
    if (!fresh) return; // duplicate delivery

    if (event.status === 'successful' && ((event.amount !== undefined && event.amount !== payment.amount) || (event.currency && event.currency !== payment.currency))) {
      this.logger.error(`Amount mismatch on ${payment.reference}: expected ${payment.currency} ${payment.amount}, gateway says ${event.currency} ${event.amount}`);
      await this.repo.transition(payment.id, ['initiated', 'pending', 'failed', 'cancelled', 'expired'], 'under_review', {
        anomalies: [...payment.anomalies, `amount_mismatch:${event.amount}${event.currency ?? ''}`],
      }, 'Gateway amount differs from the expected amount');
      return;
    }

    const next = nextPaymentStatus(payment.status, event.status);
    if (next.anomaly && !payment.anomalies.includes(next.anomaly)) {
      await this.repo.update(payment.id, { anomalies: [...payment.anomalies, next.anomaly] });
    }
    if (!next.changed) return;

    if (next.status === 'successful') {
      await this.completeSuccess(payment);
    } else if (next.status === 'failed' || next.status === 'cancelled' || next.status === 'expired') {
      const moved = await this.repo.transition(payment.id, ['initiated', 'pending'], next.status, { failureReason: next.status === 'failed' ? 'Declined by the payment provider' : undefined }, source);
      if (moved && next.status === 'failed') {
        void this.notifications.notify('payment.failed', [payment.studentId], { currency: payment.currency, amount: fmt(payment.amount) }, { hostelId: payment.hostelId });
      }
    } else if (next.status === 'pending') {
      await this.repo.transition(payment.id, ['initiated'], 'pending', {}, source);
    }
  }

  /** The ONLY place money is booked as received: ledger credit, invoice allocation, receipt, notifications. */
  private async completeSuccess(payment: Payment): Promise<Payment | null> {
    const claimed = await this.repo.transition(payment.id, CAN_BECOME_SUCCESSFUL, 'successful', { paidAt: new Date() });
    if (!claimed) return null; // someone else already completed it: exactly once
    await this.ledger.credit(claimed.studentId, claimed.amount, 'payment', { paymentId: claimed.id });

    let unapplied = 0;
    for (const a of claimed.allocations) {
      try {
        unapplied += a.amount - (await this.invoices.applyPayment(a.invoiceId, a.amount));
      } catch (e: any) {
        unapplied += a.amount;
        this.logger.error(`Payment ${claimed.reference}: could not apply ${a.amount} to invoice ${a.invoiceId}: ${e?.message}`);
      }
    }
    const receiptNo = await this.counters.reference(await this.settings.get<string>('payments.receiptPrefix'));
    const done = await this.repo.update(claimed.id, {
      receiptNo, unappliedAmount: unapplied,
      ...(unapplied > 0 ? { anomalies: [...claimed.anomalies, `unapplied:${unapplied}`] } : {}),
    });
    void this.notifications.notify('payment.received', [claimed.studentId], {
      currency: claimed.currency, amount: fmt(claimed.amount), receiptNo, paymentId: claimed.id,
    }, { hostelId: claimed.hostelId });
    this.events.emit('payment.succeeded', { paymentId: claimed.id, studentId: claimed.studentId, hostelId: claimed.hostelId, amount: claimed.amount });
    return done;
  }

  // ------------------------------------------------------------ offline payments (cash, bank, cheque)
  async recordOffline(user: AuthUser, dto: RecordOfflinePaymentDto) {
    const methods = await this.settings.get<Array<{ code: string }>>('payments.offlineMethods');
    if (!methods.some((m) => m.code === dto.method)) throw new BadRequestException(`Unknown method. Allowed: ${methods.map((m) => m.code).join(', ')}`);
    const invoices = await this.loadPayableInvoices(dto.invoiceIds, (inv) => inv.studentId === dto.studentId && canAccessHostel(user, inv.hostelId));
    const { amount, allocations } = await this.planAmount(invoices, dto.amount);
    const prefix = await this.settings.get<string>('payments.refPrefix');
    const now = new Date();
    const payment = await this.repo.create({
      reference: await this.counters.reference(prefix), studentId: dto.studentId, hostelId: invoices[0].hostelId, payerId: user.id,
      invoiceIds: invoices.map((i) => i.id), allocations, amount, currency: invoices[0].currency, provider: 'offline', method: dto.method,
      status: 'pending_approval', statusHistory: [{ status: 'pending_approval', at: now }], events: [], anomalies: [], refunds: [],
      offline: { note: dto.note, proofMediaId: dto.proofMediaId, recordedBy: user.id },
    } as Partial<Payment>);
    if (await this.settings.get<boolean>('payments.offlineApprovalRequired')) return this.view(payment, user);
    return this.view((await this.completeSuccess(payment)) ?? payment, user);
  }

  async approveOffline(user: AuthUser, id: string) {
    const payment = await this.getForStaff(user, id);
    if (payment.provider !== 'offline' || payment.status !== 'pending_approval') throw new BadRequestException('This payment is not waiting for approval');
    if (payment.offline?.recordedBy === user.id) throw new ForbiddenException('A different person must approve the payment you recorded');
    await this.repo.update(id, { offline: { ...payment.offline, approvedBy: user.id } });
    return this.view((await this.completeSuccess(payment)) ?? payment, user);
  }

  async rejectOffline(user: AuthUser, id: string, reason: string) {
    const payment = await this.getForStaff(user, id);
    const moved = await this.repo.transition(id, ['pending_approval'], 'rejected', { offline: { ...payment.offline, rejectedReason: reason } }, reason);
    if (!moved) throw new BadRequestException('This payment is not waiting for approval');
    return this.view(moved, user);
  }

  // ------------------------------------------------------------ refunds
  async requestRefund(user: AuthUser, id: string, dto: RefundRequestDto) {
    const payment = await this.getForStaff(user, id);
    if (!['successful', 'partially_refunded'].includes(payment.status)) throw new BadRequestException('Only received payments can be refunded');
    const committed = payment.refunds.filter((r) => ['requested', 'processing', 'completed'].includes(r.status)).reduce((s, r) => s + r.amount, 0);
    if (dto.amount > payment.amount - committed) throw new BadRequestException(`At most ${payment.currency} ${fmt(payment.amount - committed)} can still be refunded`);
    const refund: PaymentRefund = { id: randomUUID(), amount: dto.amount, reason: dto.reason, status: 'requested', requestedBy: user.id, at: new Date() };
    const updated = await this.repo.update(id, { refunds: [...payment.refunds, refund] });
    if (!(await this.settings.get<boolean>('payments.refundApprovalRequired'))) {
      return this.view(await this.executeRefund(updated, refund.id, user.id), user);
    }
    return this.view(updated, user);
  }

  async approveRefund(user: AuthUser, id: string, refundId: string) {
    const payment = await this.getForStaff(user, id);
    const refund = payment.refunds.find((r) => r.id === refundId);
    if (!refund || refund.status !== 'requested') throw new BadRequestException('This refund is not waiting for approval');
    if (refund.requestedBy === user.id) throw new ForbiddenException('A different person must approve the refund you requested');
    return this.view(await this.executeRefund(payment, refundId, user.id), user);
  }

  async rejectRefund(user: AuthUser, id: string, refundId: string, reason: string) {
    const payment = await this.getForStaff(user, id);
    const refund = payment.refunds.find((r) => r.id === refundId);
    if (!refund || refund.status !== 'requested') throw new BadRequestException('This refund is not waiting for approval');
    const refunds = payment.refunds.map((r) => (r.id === refundId ? { ...r, status: 'rejected' as const, error: reason, approvedBy: user.id } : r));
    return this.view(await this.repo.update(id, { refunds }), user);
  }

  private async executeRefund(payment: Payment, refundId: string, approver: string): Promise<Payment> {
    const refund = payment.refunds.find((r) => r.id === refundId);
    const patchRefund = (p: Partial<PaymentRefund>) => payment.refunds.map((r) => (r.id === refundId ? { ...r, ...p } : r));
    let status: PaymentRefund['status'] = 'completed';
    let providerRef: string | undefined;
    let error: string | undefined;

    if (payment.provider !== 'offline' && payment.providerRef) {
      try {
        const r = await this.provider.refund({ providerRef: payment.providerRef, reference: `${payment.reference}-R${payment.refunds.length}`, amount: refund.amount, reason: refund.reason });
        providerRef = r.refundRef;
        if (r.status === 'failed') { status = 'failed'; error = 'The payment provider declined the refund'; }
        // "pending" is treated as accepted: the gateway will pay the money back; finance confirms in reconciliation
      } catch (e: any) {
        status = 'failed';
        error = String(e?.message ?? e).slice(0, 200);
      }
    }
    if (status === 'failed') {
      return this.repo.update(payment.id, { refunds: patchRefund({ status, error, approvedBy: approver }) });
    }

    const { allocations, reversals } = allocateRefund(payment.allocations, refund.amount);
    for (const r of reversals) {
      await this.invoices.reversePayment(r.invoiceId, r.amount).catch((e) => this.logger.error(`reverse ${r.invoiceId}: ${e?.message}`));
    }
    await this.ledger.debit(payment.studentId, refund.amount, 'refund', { paymentId: payment.id, note: refund.reason, by: approver });
    const refunds = patchRefund({ status, providerRef, approvedBy: approver, completedAt: new Date() });
    const refundedTotal = refunds.filter((r) => r.status === 'completed').reduce((s, r) => s + r.amount, 0);
    const updated = await this.repo.update(payment.id, {
      refunds, allocations, status: refundedTotal >= payment.amount ? 'refunded' : 'partially_refunded',
    });
    void this.notifications.notify('refund.completed', [payment.studentId], { currency: payment.currency, amount: fmt(refund.amount) }, { hostelId: payment.hostelId });
    return updated;
  }

  // ------------------------------------------------------------ reading
  async list(user: AuthUser, q: PaymentQueryDto): Promise<Page<any>> {
    const filter: Record<string, any> = {};
    if (this.isStaff(user)) {
      Object.assign(filter, hostelScopeFilter(user));
      if (q.studentId) filter.studentId = q.studentId;
    } else {
      filter.studentId = user.id;
    }
    if (q.status) filter.status = q.status;
    if (q.invoiceId) filter.invoiceIds = q.invoiceId;
    if (q.from || q.to) {
      filter.createdAt = {};
      if (q.from) filter.createdAt.$gte = new Date(q.from);
      if (q.to) filter.createdAt.$lte = new Date(q.to);
    }
    const page = await this.repo.paginate(filter, { page: q.page, limit: q.limit, sort: toSort(q.sort) });
    return { ...page, items: page.items.map((p) => this.view(p, user)) };
  }

  async get(user: AuthUser, id: string) {
    return this.view(await this.loadAccessible(user, id), user);
  }

  async byReference(user: AuthUser, reference: string) {
    const payment = await this.repo.findByReference(reference);
    if (!payment) throw new NotFoundException('Payment not found');
    return this.view(await this.loadAccessible(user, payment.id), user);
  }

  /** Receipt data for a received payment (the web app renders or prints it). */
  async receipt(user: AuthUser, id: string) {
    const payment = await this.loadAccessible(user, id);
    if (!payment.receiptNo) throw new BadRequestException('No receipt: this payment has not been received');
    const student = await this.users.getById(payment.studentId);
    const lines = await Promise.all(
      payment.allocations.map(async (a) => ({ invoiceNumber: (await this.invoices.getInternal(a.invoiceId)).number, amount: a.amount })),
    );
    return {
      receiptNo: payment.receiptNo, paidAt: payment.paidAt, reference: payment.reference,
      student: { name: student.fullName, studentNo: student.studentNo },
      amount: payment.amount, currency: payment.currency, method: payment.method ?? payment.provider,
      appliedTo: lines, unappliedCredit: payment.unappliedAmount ?? 0, status: payment.status,
    };
  }

  async methods() {
    return { online: { provider: this.provider.name }, offline: await this.settings.get('payments.offlineMethods') };
  }

  // ------------------------------------------------------------ scheduled jobs
  /** Asks the gateway about payments still pending after 2 minutes (a missed webhook), and expires stale attempts. */
  async pollPending(): Promise<{ checked: number; expired: number }> {
    const stale = await this.repo.findPendingOlderThan(new Date(Date.now() - 2 * 60_000));
    let expired = 0;
    for (const p of stale) {
      try {
        const r = await this.provider.getStatus({ reference: p.reference, providerRef: p.providerRef });
        if (r.status !== 'pending') {
          await this.applyProviderEvent({ eventId: `poll:${p.id}:${r.status}`, reference: p.reference, providerRef: p.providerRef, status: r.status, amount: r.amount, currency: r.currency }, 'poll');
          continue;
        }
      } catch (e: any) {
        this.logger.warn(`Status check failed for ${p.reference}: ${e?.message}`);
      }
      if (p.expiresAt && new Date(p.expiresAt) < new Date()) {
        if (await this.repo.transition(p.id, ['initiated', 'pending'], 'expired', {}, 'No payment before the deadline')) expired++;
      }
    }
    return { checked: stale.length, expired };
  }

  /** Compares our payments with the gateway settlement report for a day and fixes or lists the differences. */
  async reconcile(date: Date, ranBy?: string): Promise<ReconciliationRun> {
    const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const end = new Date(start.getTime() + 86_400_000);
    const rows = await this.provider.settlementReport(start);
    const locals = await this.repo.findForReconciliation(this.provider.name, start, end);
    const byRef = new Map(locals.map((p) => [p.reference, p]));
    const seen = new Set(rows.map((r) => r.reference));
    const exceptions: ReconciliationRun['exceptions'] = [];
    let matched = 0, healed = 0;

    for (const row of rows) {
      const local = byRef.get(row.reference);
      if (!local) { exceptions.push({ type: 'missing_locally', reference: row.reference, detail: `${row.currency} ${row.amount} at the gateway, no payment here` }); continue; }
      if (row.amount !== local.amount || row.currency !== local.currency) {
        exceptions.push({ type: 'amount_mismatch', reference: row.reference, detail: `gateway ${row.currency} ${row.amount}, ours ${local.currency} ${local.amount}` });
        continue;
      }
      if (row.status === 'successful' && !['successful', 'refunded', 'partially_refunded'].includes(local.status)) {
        await this.applyProviderEvent({ eventId: `recon:${local.id}:successful`, reference: row.reference, providerRef: row.providerRef, status: 'successful', amount: row.amount, currency: row.currency }, 'reconciliation');
        healed++;
        exceptions.push({ type: 'healed', reference: row.reference, detail: `was ${local.status}, gateway says successful: applied` });
      } else if (row.status !== 'successful' && local.status === 'successful') {
        exceptions.push({ type: 'status_mismatch', reference: row.reference, detail: `ours successful, gateway ${row.status}` });
      } else {
        matched++;
      }
    }
    if (rows.length) {
      for (const p of locals) {
        if (p.status === 'successful' && !seen.has(p.reference)) exceptions.push({ type: 'missing_in_settlement', reference: p.reference, detail: 'successful here, not in the gateway report' });
      }
    }
    return this.recon.save({ provider: this.provider.name, date: start.toISOString().slice(0, 10), checked: rows.length, matched, healed, exceptions, ranBy });
  }

  listReconciliations(page = 1, limit = 20) {
    return this.recon.list(page, limit);
  }

  /** Development only: pretend the gateway reported a result. */
  async mockComplete(reference: string, status: 'successful' | 'failed' | 'cancelled') {
    if (this.provider.name !== 'mock' || this.config.get('env') === 'production') throw new NotFoundException();
    const payment = await this.repo.findByReference(reference);
    if (!payment) throw new NotFoundException('Payment not found');
    await this.applyProviderEvent({ eventId: `mock:${reference}:${status}:${Date.now()}`, reference, status, amount: payment.amount, currency: payment.currency }, 'mock');
    return this.repo.findByReference(reference).then((p) => ({ reference, status: p.status, receiptNo: p.receiptNo }));
  }

  // ------------------------------------------------------------ helpers
  private async loadPayableInvoices(ids: string[], allowed: (inv: Invoice) => boolean): Promise<Invoice[]> {
    const invoices = await Promise.all(Array.from(new Set(ids)).map((id) => this.invoices.getInternal(id)));
    for (const inv of invoices) {
      if (!allowed(inv)) throw new NotFoundException('Invoice not found');
      if (!PAYABLE.includes(inv.status)) throw new BadRequestException(`Invoice ${inv.number} cannot be paid (it is ${inv.status})`);
    }
    if (new Set(invoices.map((i) => i.hostelId)).size > 1) throw new BadRequestException('Pay invoices of one hostel at a time');
    if (new Set(invoices.map((i) => i.currency)).size > 1) throw new BadRequestException('Invoices have different currencies');
    return invoices;
  }

  private async planAmount(invoices: Invoice[], requested?: number) {
    const owed = invoices.reduce((s, i) => s + outstanding(i.instalments), 0);
    const amount = requested ?? owed;
    if (owed <= 0) throw new BadRequestException('Nothing is owed on these invoices');
    if (amount < 1 || amount > owed) throw new BadRequestException(`Amount must be between 1 and ${fmt(owed)}`);
    const { allocations } = allocateAcrossInvoices(invoices.map((i) => ({ id: i.id, due: earliestUnpaidDue(i), outstanding: outstanding(i.instalments) })), amount);
    return { amount, allocations };
  }

  private async getForStaff(user: AuthUser, id: string): Promise<Payment> {
    const payment = await this.repo.findById(id);
    if (!payment || !canAccessHostel(user, payment.hostelId)) throw new NotFoundException('Payment not found');
    return payment;
  }

  private async loadAccessible(user: AuthUser, id: string): Promise<Payment> {
    const payment = await this.repo.findById(id);
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.studentId === user.id) return payment;
    if (this.isStaff(user) && canAccessHostel(user, payment.hostelId)) return payment;
    throw new NotFoundException('Payment not found');
  }

  /** Students never see raw gateway events or anomaly details. */
  private view(p: Payment, user: AuthUser) {
    const staff = this.isStaff(user);
    const { events, anomalies, offline, ...rest } = p;
    return staff ? { ...rest, events, anomalies, offline } : { ...rest, refunds: p.refunds.map(({ id, amount, status, at }) => ({ id, amount, status, at })) };
  }
}
