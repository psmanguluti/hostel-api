import { evaluateLeave, nightsBetween, overlaps } from './leave-logic';

const rules = { maxNights: 14, minNoticeHours: 12, blackoutDates: [{ from: '2026-12-20', to: '2026-12-31', reason: 'Exams' }] };
const now = new Date('2026-12-01T08:00:00Z');

describe('leave rules', () => {
  it('accepts a normal request', () => {
    expect(evaluateLeave(rules, { from: new Date('2026-12-05T10:00:00Z'), to: new Date('2026-12-08T10:00:00Z'), type: 'weekend' }, now)).toEqual([]);
  });
  it('rejects too long, too late and blackout overlaps', () => {
    expect(evaluateLeave(rules, { from: new Date('2026-12-05'), to: new Date('2026-12-30'), type: 'extended' }, now).length >= 2).toBe(true);
    expect(evaluateLeave(rules, { from: new Date('2026-12-01T10:00:00Z'), to: new Date('2026-12-02T10:00:00Z'), type: 'overnight' }, now)[0]).toContain('12 hours');
  });
  it('lets emergencies skip the notice period only', () => {
    expect(evaluateLeave(rules, { from: new Date('2026-12-01T10:00:00Z'), to: new Date('2026-12-02T10:00:00Z'), type: 'emergency' }, now)).toEqual([]);
    expect(evaluateLeave(rules, { from: new Date('2026-12-22'), to: new Date('2026-12-23'), type: 'emergency' }, now)[0]).toContain('Exams');
  });
  it('rejects a return date before the leave date', () => {
    expect(evaluateLeave(rules, { from: new Date('2026-12-05'), to: new Date('2026-12-04'), type: 'weekend' }, now).length).toBe(1);
  });
  it('counts nights and overlaps', () => {
    expect(nightsBetween(new Date('2026-12-05T10:00:00Z'), new Date('2026-12-08T09:00:00Z'))).toBe(3);
    expect(overlaps({ from: new Date('2026-12-01'), to: new Date('2026-12-05') }, { from: new Date('2026-12-04'), to: new Date('2026-12-08') })).toBe(true);
    expect(overlaps({ from: new Date('2026-12-01'), to: new Date('2026-12-05') }, { from: new Date('2026-12-05'), to: new Date('2026-12-08') })).toBe(false);
  });
});
