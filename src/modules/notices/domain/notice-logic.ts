import { Notice } from './notice.entity';

export interface Viewer {
  roles: string[];
  hostelIds: string[];
  globalScope: boolean;
}

/** Can this person see this notice right now? */
export function noticeVisibleTo(n: Pick<Notice, 'status' | 'publishedAt' | 'expiresAt' | 'hostelIds' | 'audienceRoles'>, v: Viewer, now: Date): boolean {
  if (n.status !== 'published') return false;
  if (n.publishedAt && new Date(n.publishedAt) > now) return false;
  if (n.expiresAt && new Date(n.expiresAt) < now) return false;
  if (n.audienceRoles.length && !n.audienceRoles.some((r) => v.roles.includes(r))) return false;
  if (n.hostelIds.length && !v.globalScope && !n.hostelIds.some((h) => v.hostelIds.includes(h))) return false;
  return true;
}

/** The same rule as a MongoDB filter, so paging happens in the database. */
export function feedFilter(v: Viewer, now: Date): Record<string, any> {
  const and: any[] = [
    { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
    { $or: [{ audienceRoles: { $size: 0 } }, { audienceRoles: { $in: v.roles } }] },
  ];
  if (!v.globalScope) and.push({ $or: [{ hostelIds: { $size: 0 } }, { hostelIds: { $in: v.hostelIds } }] });
  return { status: 'published', publishedAt: { $lte: now }, $and: and };
}
