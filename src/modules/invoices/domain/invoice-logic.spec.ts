import {
  allocatePayment, deriveStatus, InstalmentRow, lateFeeAmount, lateFeesDue, outstanding, paidTotal, reminderOffsetToday,
  reversePayment,
} from './invoice-logic';

const row = (sequence: number, amount: number, due: string, paid = 0, extra: Partial<InstalmentRow> = {}): InstalmentRow => ({
  sequence, percent: 0, amount, dueDate: new Date(due), paidAmount: paid, lateFeesApplied: 0, kind: 'regular', ...extra,
});
const plan = () => [row(1, 416250, '2026-09-01'), row(2, 249750, '2026-10-13'), row(3, 166500, '2026-11-24')];

describe('allocatePayment', () => {
  it('fills the oldest instalment first and carries the rest forward', () => {
    const r = allocatePayment(plan(), 500000);
    expect(r.rows.map((x) => x.paidAmount)).toEqual([416250, 83750, 0]);
    expect(r.applied).toBe(500000);
    expect(r.remaining).toBe(0);
  });
  it('reports money that does not fit as remaining', () => {
    const r = allocatePayment(plan(), 900000);
    expect(r.applied).toBe(832500);
    expect(r.remaining).toBe(67500);
    expect(outstanding(r.rows)).toBe(0);
  });
  it('does not change the input rows', () => {
    const rows = plan();
    allocatePayment(rows, 1000);
    expect(paidTotal(rows)).toBe(0);
  });
});

describe('reversePayment', () => {
  it('takes money back from the newest paid instalments first', () => {
    const paid = allocatePayment(plan(), 500000).rows;
    const r = reversePayment(paid, 100000);
    expect(r.rows.map((x) => x.paidAmount)).toEqual([400000, 0, 0]);
    expect(r.reversed).toBe(100000);
  });
});

describe('deriveStatus', () => {
  const now = new Date('2026-09-15');
  it('issued, partially paid, overdue and paid', () => {
    expect(deriveStatus(plan().map((r, i) => ({ ...r, dueDate: new Date(`2026-1${i}-01`) })), new Date('2026-08-01'))).toBe('issued');
    expect(deriveStatus([row(1, 100, '2026-12-01', 40)], now)).toBe('partially_paid');
    expect(deriveStatus([row(1, 100, '2026-09-01', 40)], now)).toBe('overdue');
    expect(deriveStatus([row(1, 100, '2026-09-01', 100)], now)).toBe('paid');
  });
  it('keeps void', () => {
    expect(deriveStatus([row(1, 100, '2026-09-01')], now, 'void')).toBe('void');
  });
});

describe('late fees', () => {
  const policy = { enabled: true, graceDays: 7, type: 'percent' as const, amount: 5, maxTimes: 2 };
  it('charges nothing inside the grace period', () => {
    expect(lateFeesDue(row(1, 1000, '2026-09-01'), policy, new Date('2026-09-08'))).toBe(0);
  });
  it('charges once after the grace period, again after 30 more days, never beyond maxTimes', () => {
    const r = row(1, 1000, '2026-09-01');
    expect(lateFeesDue(r, policy, new Date('2026-09-10'))).toBe(1);
    expect(lateFeesDue({ ...r, lateFeesApplied: 1 }, policy, new Date('2026-09-10'))).toBe(0);
    expect(lateFeesDue({ ...r, lateFeesApplied: 1 }, policy, new Date('2026-10-20'))).toBe(1);
    expect(lateFeesDue({ ...r, lateFeesApplied: 2 }, policy, new Date('2027-03-01'))).toBe(0);
  });
  it('is based on what is still unpaid, and skips paid, disabled and late-fee rows', () => {
    expect(lateFeeAmount(row(1, 1000, '2026-09-01', 600), policy)).toBe(20);
    expect(lateFeeAmount(row(1, 1000, '2026-09-01'), { ...policy, type: 'fixed', amount: 2500 })).toBe(2500);
    expect(lateFeesDue(row(1, 1000, '2026-09-01', 1000), policy, new Date('2026-10-01'))).toBe(0);
    expect(lateFeesDue(row(1, 1000, '2026-09-01'), { ...policy, enabled: false }, new Date('2026-10-01'))).toBe(0);
    expect(lateFeesDue(row(2, 50, '2026-09-01', 0, { kind: 'late_fee' }), policy, new Date('2026-10-01'))).toBe(0);
  });
});

describe('reminders', () => {
  const cfg = { daysBefore: [3], daysAfter: [1, 7] };
  it('fires on the configured offsets only', () => {
    const due = new Date('2026-09-10');
    expect(reminderOffsetToday(due, new Date('2026-09-07'), cfg)).toBe(-3);
    expect(reminderOffsetToday(due, new Date('2026-09-08'), cfg)).toBe(null);
    expect(reminderOffsetToday(due, new Date('2026-09-11'), cfg)).toBe(1);
    expect(reminderOffsetToday(due, new Date('2026-09-17'), cfg)).toBe(7);
    expect(reminderOffsetToday(due, new Date('2026-09-12'), cfg)).toBe(null);
  });
});
