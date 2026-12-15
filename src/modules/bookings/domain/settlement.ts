/** Pure money rules for bookings: cancellation fee, check-out deposit settlement and paid percentage. */

const DAY = 86_400_000;

/** Share of the invoice that is paid, 0..100. A zero-value invoice counts as fully paid. */
export const paidPercent = (paid: number, total: number): number => (total <= 0 ? 100 : Math.min(100, (paid / total) * 100));

/**
 * Cancelling at least `freeDays` before the start date is free; later, `feePercent` of what was PAID is kept.
 * The rest (`refundable`) becomes credit on the student account to be paid back.
 */
export function cancellationOutcome(p: { paid: number; startDate: Date; now: Date; freeDays: number; feePercent: number }) {
  const daysUntilStart = Math.floor((p.startDate.getTime() - p.now.getTime()) / DAY);
  const free = daysUntilStart >= p.freeDays;
  const fee = free ? 0 : Math.round((p.paid * p.feePercent) / 100);
  return { free, fee, refundable: Math.max(0, p.paid - fee) };
}

/**
 * Check-out: damages are added to the invoice first, so `outstandingAfterDamages` already includes them.
 * The refundable deposit offsets whatever is still owed; any rest is paid back, any shortfall stays owed.
 */
export function checkoutSettlement(p: { depositTotal: number; paidTotal: number; damagesTotal: number; outstandingAfterDamages: number }) {
  const depositPaid = Math.min(p.depositTotal, p.paidTotal);
  return {
    depositPaid,
    damagesTotal: p.damagesTotal,
    outstandingAfterDamages: p.outstandingAfterDamages,
    refundDue: Math.max(0, depositPaid - p.outstandingAfterDamages),
    stillOwed: Math.max(0, p.outstandingAfterDamages - depositPaid),
  };
}
