import { generatePassCode, isBlacklisted, normalisePassCode, passWindow } from './visitor-logic';

describe('visitor pass', () => {
  it('generates readable unique-looking codes without look-alike characters', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = generatePassCode();
      expect(/^[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/.test(c)).toBe(true);
      seen.add(c);
    }
    expect(seen.size > 190).toBe(true);
  });
  it('normalises typed codes', () => {
    expect(normalisePassCode('k7m2q9xb')).toBe('K7M2-Q9XB');
    expect(normalisePassCode(' k7m2 - q9xb ')).toBe('K7M2-Q9XB');
  });
  it('allows entry from 2 hours before until the end of validity', () => {
    const w = passWindow({ expectedAt: new Date('2026-12-10T10:00:00Z') }, 12);
    expect(w.from.toISOString()).toBe('2026-12-10T08:00:00.000Z');
    expect(w.to.toISOString()).toBe('2026-12-10T22:00:00.000Z');
    expect(passWindow({ expectedAt: new Date('2026-12-10T10:00:00Z'), expectedUntil: new Date('2026-12-10T12:00:00Z') }, 12).to.toISOString()).toBe('2026-12-10T12:00:00.000Z');
  });
  it('matches blacklist entries by id or phone, per hostel or globally', () => {
    const list = [{ idNumber: 'AB 123-456', hostelId: 'h1' }, { phone: '+265 999 000 111', hostelId: null }];
    expect(isBlacklisted(list, { idNumber: 'ab123456' }, 'h1')).toBe(true);
    expect(isBlacklisted(list, { idNumber: 'ab123456' }, 'h2')).toBe(false);
    expect(isBlacklisted(list, { phone: '+265999000111' }, 'h2')).toBe(true);
    expect(isBlacklisted(list, {}, 'h1')).toBe(false);
  });
});
