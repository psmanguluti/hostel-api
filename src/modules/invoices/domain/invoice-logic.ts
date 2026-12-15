/**
 * Pure money rules for invoices (no framework, no database): allocating payments to instalments,
 * reversing them, deriving the status and calculating late fees. Whole currency units are used
 * (MWK has no practical sub-unit); all arithmetic stays in integers.
 */

export type InvoiceStatus = 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'void';

export interface InstalmentRow {
  sequence: number;
  percent: number;
  amount: number;
  dueDate: Date;
  paidAmount: number;
  lateFeesApplied: number;
  kind: 'regular' | 'late_fee' | 'adjustment';
}

export interface LateFeePolicy {
  enabled: boolean;
  graceDays: number;
  type: 'percent' | 'fixed';
  amount: number;
  /** How many times a fee may be charged on one instalment (one more each 30 days). */
  maxTimes: number;
}

const DAY = 86_400_000;
const unpaid = (i: InstalmentRow) => Math.max(0, i.amount - i.paidAmount);

export const paidTotal = (rows: InstalmentRow[]) => rows.reduce((s, r) => s + r.paidAmount, 0);
export const totalDue = (rows: InstalmentRow[]) => rows.reduce((s, r) => s + r.amount, 0);
export const outstanding = (rows: InstalmentRow[]) => rows.reduce((s, r) => s + unpaid(r), 0);

/** Applies a payment to the oldest unpaid instalments first. Returns the new rows and what was applied. */
export function allocatePayment(rows: InstalmentRow[], amount: number): { rows: InstalmentRow[]; applied: number; remaining: number } {
  const next = rows.map((r) => ({ ...r }));
  let remaining = amount;
  for (const r of [...next].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime() || a.sequence - b.sequence)) {
    if (remaining <= 0) break;
    const take = Math.min(unpaid(r), remaining);
    r.paidAmount += take;
    remaining -= take;
  }
  return { rows: next, applied: amount - remaining, remaining };
}

/** Takes money back from the most recent paid instalments first (used for refunds and reversals). */
export function reversePayment(rows: InstalmentRow[], amount: number): { rows: InstalmentRow[]; reversed: number } {
  const next = rows.map((r) => ({ ...r }));
  let remaining = amount;
  for (const r of [...next].sort((a, b) => b.dueDate.getTime() - a.dueDate.getTime() || b.sequence - a.sequence)) {
    if (remaining <= 0) break;
    const take = Math.min(r.paidAmount, remaining);
    r.paidAmount -= take;
    remaining -= take;
  }
  return { rows: next, reversed: amount - remaining };
}

export function deriveStatus(rows: InstalmentRow[], now: Date, current?: InvoiceStatus): InvoiceStatus {
  if (current === 'void') return 'void';
  if (outstanding(rows) === 0) return 'paid';
  const overdue = rows.some((r) => unpaid(r) > 0 && r.dueDate.getTime() < now.getTime());
  if (overdue) return 'overdue';
  return paidTotal(rows) > 0 ? 'partially_paid' : 'issued';
}

/** How many NEW late fees should be charged on this instalment right now (0 when none). */
export function lateFeesDue(row: InstalmentRow, policy: LateFeePolicy, now: Date): number {
  if (!policy.enabled || row.kind === 'late_fee' || unpaid(row) === 0) return 0;
  const daysLate = Math.floor((now.getTime() - row.dueDate.getTime()) / DAY);
  if (daysLate <= policy.graceDays) return 0;
  const shouldHave = Math.min(policy.maxTimes, 1 + Math.floor((daysLate - policy.graceDays - 1) / 30));
  return Math.max(0, shouldHave - row.lateFeesApplied);
}

export function lateFeeAmount(row: InstalmentRow, policy: LateFeePolicy): number {
  const base = unpaid(row);
  return policy.type === 'percent' ? Math.round((base * policy.amount) / 100) : Math.round(policy.amount);
}

/** Is it time to send a reminder? daysBefore / daysAfter are offsets from the due date. */
export function reminderOffsetToday(dueDate: Date, now: Date, cfg: { daysBefore: number[]; daysAfter: number[] }): number | null {
  const diff = Math.floor((now.getTime() - dueDate.getTime()) / DAY); // negative = before the due date
  if (diff < 0 && cfg.daysBefore.includes(-diff)) return diff;
  if (diff > 0 && cfg.daysAfter.includes(diff)) return diff;
  if (diff === 0) return 0;
  return null;
}
