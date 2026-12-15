import { ageingBucket, pct, resolvePeriod, round1 } from './report-logic';

describe('report helpers', () => {
  it('assigns ageing buckets at the boundaries', () => {
    expect(ageingBucket(1)).toBe('1-30 days');
    expect(ageingBucket(30)).toBe('1-30 days');
    expect(ageingBucket(31)).toBe('31-60 days');
    expect(ageingBucket(90)).toBe('61-90 days');
    expect(ageingBucket(91)).toBe('over 90 days');
  });
  it('computes percentages safely', () => {
    expect(pct(1, 3)).toBe(33.3);
    expect(pct(5, 0)).toBe(0);
    expect(round1(null)).toBe(0);
    expect(round1(4.26)).toBe(4.3);
  });
  it('defaults to the last 30 days', () => {
    const p = resolvePeriod(undefined, '2026-12-31T00:00:00Z');
    expect(p.to.toISOString()).toBe('2026-12-31T00:00:00.000Z');
    expect(p.from.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(resolvePeriod('2026-01-01', '2026-02-01').from.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });
});
