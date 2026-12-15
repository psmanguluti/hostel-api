import { localParts, startOfLocalDay, withinHours } from './time';

describe('time', () => {
  it('converts to Africa/Blantyre (UTC+2)', () => {
    const p = localParts(new Date('2026-12-09T20:30:00Z'), 'Africa/Blantyre');
    expect(p.ymd).toBe('2026-12-09');
    expect(p.hh).toBe(22);
    expect(p.mm).toBe(30);
  });
  it('checks visiting hours, including overnight ranges', () => {
    const noon = new Date('2026-12-09T10:00:00Z'); // 12:00 local
    expect(withinHours(noon, 'Africa/Blantyre', '08:00', '20:00')).toBe(true);
    expect(withinHours(new Date('2026-12-09T19:00:00Z'), 'Africa/Blantyre', '08:00', '20:00')).toBe(false);
    expect(withinHours(new Date('2026-12-09T22:30:00Z'), 'Africa/Blantyre', '22:00', '06:00')).toBe(true);
  });
  it('finds the start of the local day', () => {
    expect(startOfLocalDay(new Date('2026-12-09T20:30:00Z'), 'Africa/Blantyre').toISOString()).toBe('2026-12-08T22:00:00.000Z');
  });
});
