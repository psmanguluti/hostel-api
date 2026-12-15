import { cancellationOutcome, checkoutSettlement, paidPercent } from './settlement';

describe('cancellation', () => {
  const now = new Date('2026-12-01');
  it('is free when cancelling early enough', () => {
    expect(cancellationOutcome({ paid: 400000, startDate: new Date('2027-01-20'), now, freeDays: 14, feePercent: 10 })).toEqual({ free: true, fee: 0, refundable: 400000 });
  });
  it('keeps a percentage of what was paid when cancelling late', () => {
    expect(cancellationOutcome({ paid: 400000, startDate: new Date('2026-12-10'), now, freeDays: 14, feePercent: 10 })).toEqual({ free: false, fee: 40000, refundable: 360000 });
  });
  it('charges nothing when nothing was paid', () => {
    expect(cancellationOutcome({ paid: 0, startDate: new Date('2026-12-02'), now, freeDays: 14, feePercent: 10 }).fee).toBe(0);
  });
});

describe('check-out settlement', () => {
  it('refunds the deposit left after damages and unpaid amounts', () => {
    expect(checkoutSettlement({ depositTotal: 50000, paidTotal: 832500, damagesTotal: 15000, outstandingAfterDamages: 15000 }))
      .toEqual({ depositPaid: 50000, damagesTotal: 15000, outstandingAfterDamages: 15000, refundDue: 35000, stillOwed: 0 });
  });
  it('leaves a balance owed when damages exceed the deposit', () => {
    const r = checkoutSettlement({ depositTotal: 50000, paidTotal: 832500, damagesTotal: 80000, outstandingAfterDamages: 80000 });
    expect(r.refundDue).toBe(0);
    expect(r.stillOwed).toBe(30000);
  });
  it('only counts the deposit that was actually paid', () => {
    expect(checkoutSettlement({ depositTotal: 50000, paidTotal: 20000, damagesTotal: 0, outstandingAfterDamages: 0 }).depositPaid).toBe(20000);
  });
});

describe('paidPercent', () => {
  it('handles partial, full and free invoices', () => {
    expect(paidPercent(416250, 832500)).toBe(50);
    expect(paidPercent(900000, 832500)).toBe(100);
    expect(paidPercent(0, 0)).toBe(100);
  });
});
