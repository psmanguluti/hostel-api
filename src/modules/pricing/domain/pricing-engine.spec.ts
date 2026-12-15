import {
  buildInstalments, calculatePrice, matchesCondition, prorationFactor, PricingRule, roundAmount,
} from './pricing-engine';

const rule = (r: Partial<PricingRule> & Pick<PricingRule, 'code' | 'kind' | 'effect'>): PricingRule => ({
  id: r.code, label: r.code, conditions: [], priority: 100, ...r,
});

const RULES: PricingRule[] = [
  rule({ code: 'rent', kind: 'charge', component: 'base_rent', priority: 10, recurring: true,
    conditions: [{ field: 'roomCategory', op: 'eq', value: 'double' }, { field: 'billingPeriod', op: 'eq', value: 'semester' }],
    effect: { type: 'fixed', amount: 450000 } }),
  rule({ code: 'meals', kind: 'charge', component: 'addon:meals', priority: 20, recurring: true,
    conditions: [{ field: 'addOns', op: 'includes', value: 'meals' }], effect: { type: 'fixed', amount: 300000 } }),
  rule({ code: 'laundry', kind: 'charge', component: 'addon:laundry', priority: 21, recurring: true,
    conditions: [{ field: 'addOns', op: 'includes', value: 'laundry' }], effect: { type: 'fixed', amount: 40000 } }),
  rule({ code: 'registration', kind: 'fee', priority: 30, effect: { type: 'fixed', amount: 15000 } }),
  rule({ code: 'deposit', kind: 'deposit', priority: 40, effect: { type: 'fixed', amount: 50000 } }),
  rule({ code: 'early', kind: 'discount', priority: 50, exclusiveGroup: 'benefit',
    conditions: [{ field: 'bookingDaysAhead', op: 'gte', value: 30 }], effect: { type: 'percent', percent: 5, of: 'base_rent' } }),
  rule({ code: 'sponsor', kind: 'discount', priority: 51, exclusiveGroup: 'benefit', stackable: false,
    conditions: [{ field: 'student.sponsored', op: 'eq', value: true }], effect: { type: 'percent', percent: 100, of: 'base_rent' } }),
];

const base = { roomCategory: 'double', billingPeriod: 'semester', periods: 1, addOns: ['meals', 'laundry'], bookingDaysAhead: 45 };

describe('pricing engine', () => {
  it('prices the proposal example: rent + add-ons + fee + deposit - early booking discount', () => {
    const r = calculatePrice(RULES, base);
    expect(r.subtotal).toBe(450000 + 300000 + 40000 + 15000);
    expect(r.discountTotal).toBe(-22500);
    expect(r.depositTotal).toBe(50000);
    expect(r.total).toBe(832500);
  });

  it('uses only the larger discount inside an exclusive group', () => {
    const r = calculatePrice(RULES, { ...base, student: { sponsored: true } });
    expect(r.discountTotal).toBe(-450000);
    expect(r.total).toBe(405000);
    expect(r.skippedDiscounts.map((s) => s.code)).toContain('early');
  });

  it('drops add-ons that were not chosen', () => {
    const r = calculatePrice(RULES, { ...base, addOns: [] });
    expect(r.lines.find((l) => l.code === 'meals')).toBeUndefined();
    expect(r.subtotal).toBe(450000 + 15000);
  });

  it('ignores rules that do not match the room category or are outside their dates', () => {
    expect(calculatePrice(RULES, { ...base, roomCategory: 'single' }).lines.find((l) => l.code === 'rent')).toBeUndefined();
    const expired = [rule({ code: 'x', kind: 'fee', effect: { type: 'fixed', amount: 10 }, effectiveTo: '2020-01-01' })];
    expect(calculatePrice(expired, {}).total).toBe(0);
  });

  it('applies tax after discounts', () => {
    const withTax = [...RULES, rule({ code: 'vat', kind: 'tax', priority: 90, effect: { type: 'percent', percent: 10 } })];
    const r = calculatePrice(withTax, base);
    expect(r.taxTotal).toBe(Math.round((805000 - 22500) * 0.1));
  });

  it('never lets discounts exceed the subtotal', () => {
    const rules = [
      rule({ code: 'fee', kind: 'fee', effect: { type: 'fixed', amount: 1000 } }),
      rule({ code: 'big', kind: 'discount', effect: { type: 'fixed', amount: 5000 } }),
    ];
    const r = calculatePrice(rules, {});
    expect(r.discountTotal).toBe(-1000);
    expect(r.total).toBe(0);
  });

  it('multiplies recurring rules by periods and proration', () => {
    const rules = [rule({ code: 'rent', kind: 'charge', recurring: true, effect: { type: 'fixed', amount: 100000 } })];
    expect(calculatePrice(rules, { periods: 3 }).total).toBe(300000);
    expect(calculatePrice(rules, { periods: 1, prorationFactor: 0.5 }).total).toBe(50000);
  });

  it('supports per-unit rules and rounding', () => {
    const rules = [rule({ code: 'power', kind: 'charge', effect: { type: 'perUnit', unitField: 'kwh', amount: 163.4 } })];
    expect(calculatePrice(rules, { units: { kwh: 10 } }).total).toBe(1634);
    expect(calculatePrice(rules, { units: { kwh: 10 } }, { mode: 'up', unit: 100 }).total).toBe(1700);
  });

  it('evaluates condition operators', () => {
    const ctx = { periods: 4, student: { nationality: 'MW' }, addOns: ['a'] };
    expect(matchesCondition({ field: 'periods', op: 'between', value: [2, 6] }, ctx)).toBe(true);
    expect(matchesCondition({ field: 'student.nationality', op: 'in', value: ['MW', 'ZM'] }, ctx)).toBe(true);
    expect(matchesCondition({ field: 'student.nationality', op: 'nin', value: ['MW'] }, ctx)).toBe(false);
    expect(matchesCondition({ field: 'student.level', op: 'exists', value: false }, ctx)).toBe(true);
  });
});

describe('helpers', () => {
  it('rounds in all modes', () => {
    expect(roundAmount(12.5, { mode: 'nearest', unit: 1 })).toBe(13);
    expect(roundAmount(1201, { mode: 'down', unit: 100 })).toBe(1200);
    expect(roundAmount(1201, { mode: 'up', unit: 100 })).toBe(1300);
  });

  it('prorates a mid-period move in', () => {
    const f = prorationFactor({
      periodStart: new Date('2026-09-01'), periodEnd: new Date('2026-09-30'), stayStart: new Date('2026-09-16'),
    });
    expect(f).toBeCloseTo(0.5, 5);
    expect(prorationFactor({
      periodStart: new Date('2026-09-01'), periodEnd: new Date('2026-09-30'), stayStart: new Date('2026-09-20'), method: 'half_month',
    })).toBe(0.5);
  });

  it('splits instalments so they always add up', () => {
    const parts = buildInstalments(832500, [{ percent: 50, dueInDays: 0 }, { percent: 30, dueInDays: 42 }, { percent: 20, dueInDays: 84 }], new Date('2026-09-01'));
    expect(parts.map((p) => p.amount).reduce((a, b) => a + b, 0)).toBe(832500);
    expect(parts[0].amount).toBe(416250);
    expect(parts[2].dueDate.toISOString().slice(0, 10)).toBe('2026-11-24');
  });
});
