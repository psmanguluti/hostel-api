import { feedFilter, noticeVisibleTo } from './notice-logic';

const base = { status: 'published' as const, publishedAt: new Date('2026-12-01'), hostelIds: [] as string[], audienceRoles: [] as string[] };
const student = { roles: ['student'], hostelIds: ['h1'], globalScope: false };
const now = new Date('2026-12-10');

describe('notice visibility', () => {
  it('shows general notices to everybody', () => {
    expect(noticeVisibleTo(base, student, now)).toBe(true);
  });
  it('limits by hostel, but global staff see all', () => {
    expect(noticeVisibleTo({ ...base, hostelIds: ['h2'] }, student, now)).toBe(false);
    expect(noticeVisibleTo({ ...base, hostelIds: ['h1', 'h2'] }, student, now)).toBe(true);
    expect(noticeVisibleTo({ ...base, hostelIds: ['h2'] }, { roles: ['super_admin'], hostelIds: [], globalScope: true }, now)).toBe(true);
  });
  it('limits by role', () => {
    expect(noticeVisibleTo({ ...base, audienceRoles: ['warden'] }, student, now)).toBe(false);
    expect(noticeVisibleTo({ ...base, audienceRoles: ['student', 'warden'] }, student, now)).toBe(true);
  });
  it('hides drafts, scheduled, expired and not-yet-published notices', () => {
    expect(noticeVisibleTo({ ...base, status: 'draft' as any }, student, now)).toBe(false);
    expect(noticeVisibleTo({ ...base, expiresAt: new Date('2026-12-05') }, student, now)).toBe(false);
    expect(noticeVisibleTo({ ...base, publishedAt: new Date('2026-12-20') }, student, now)).toBe(false);
  });
  it('builds a database filter with the same constraints', () => {
    const f = feedFilter(student, now);
    expect(f.status).toBe('published');
    expect(f.$and.length).toBe(3);
    expect(feedFilter({ ...student, globalScope: true }, now).$and.length).toBe(2);
  });
});
