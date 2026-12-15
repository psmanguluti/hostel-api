/** Pure payment rules: the status state machine and how a payment is spread over invoices. */

export type PaymentStatus =
  | 'initiated' | 'pending' | 'pending_approval' | 'successful' | 'failed' | 'cancelled' | 'expired'
  | 'under_review' | 'rejected' | 'refunded' | 'partially_refunded';

export type ProviderStatus = 'pending' | 'successful' | 'failed' | 'cancelled' | 'expired';

export interface Transition {
  status: PaymentStatus;
  changed: boolean;
  /** Something worth a human's attention. */
  anomaly?: 'late_success' | 'conflicting_event';
}

const IN_FLIGHT: PaymentStatus[] = ['initiated', 'pending'];
const GAVE_UP: PaymentStatus[] = ['failed', 'cancelled', 'expired'];
const MONEY_IN: PaymentStatus[] = ['successful', 'refunded', 'partially_refunded'];

/** Statuses from which a confirmed payment may still be accepted (money really arrived). */
export const CAN_BECOME_SUCCESSFUL: PaymentStatus[] = [...IN_FLIGHT, ...GAVE_UP, 'pending_approval'];

/**
 * What a provider event does to a payment. The important safety rules:
 *  - a success that arrives after we gave up (expired / failed / cancelled) is still accepted: the money is real;
 *  - once money is in, a later failed/cancelled event never undoes it (flagged as an anomaly);
 *  - repeated identical events change nothing.
 */
export function nextPaymentStatus(current: PaymentStatus, incoming: ProviderStatus): Transition {
  if (IN_FLIGHT.includes(current)) {
    const status = incoming as PaymentStatus;
    return { status, changed: status !== current };
  }
  if (GAVE_UP.includes(current)) {
    return incoming === 'successful'
      ? { status: 'successful', changed: true, anomaly: 'late_success' }
      : { status: current, changed: false };
  }
  if (MONEY_IN.includes(current)) {
    return incoming === 'failed' || incoming === 'cancelled'
      ? { status: current, changed: false, anomaly: 'conflicting_event' }
      : { status: current, changed: false };
  }
  return { status: current, changed: false };
}

export interface Payable { id: string; due: Date; outstanding: number }
export interface Allocation { invoiceId: string; amount: number; refunded?: number }

/** Spreads an amount over invoices, earliest due date first. Anything that does not fit is `unallocated`. */
export function allocateAcrossInvoices(invoices: Payable[], amount: number): { allocations: Allocation[]; unallocated: number } {
  let left = amount;
  const allocations: Allocation[] = [];
  for (const inv of [...invoices].sort((a, b) => a.due.getTime() - b.due.getTime())) {
    if (left <= 0) break;
    const take = Math.min(inv.outstanding, left);
    if (take > 0) {
      allocations.push({ invoiceId: inv.id, amount: take, refunded: 0 });
      left -= take;
    }
  }
  return { allocations, unallocated: left };
}

/** Splits a refund over the payment's allocations, newest allocation first, never exceeding what each one holds. */
export function allocateRefund(allocations: Allocation[], amount: number): { allocations: Allocation[]; reversals: Allocation[] } {
  const next = allocations.map((a) => ({ ...a, refunded: a.refunded ?? 0 }));
  const reversals: Allocation[] = [];
  let left = amount;
  for (const a of [...next].reverse()) {
    if (left <= 0) break;
    const take = Math.min(a.amount - a.refunded, left);
    if (take > 0) {
      a.refunded += take;
      left -= take;
      reversals.push({ invoiceId: a.invoiceId, amount: take });
    }
  }
  return { allocations: next, reversals };
}
