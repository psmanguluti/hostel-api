/** Pure leave rules (settings: leave.rules). Returns the problems found, empty when the request is acceptable. */
export interface LeaveRules {
  maxNights: number;
  minNoticeHours: number;
  blackoutDates: Array<{ from: string; to: string; reason?: string }>;
}

const DAY = 86_400_000;

export function nightsBetween(from: Date, to: Date): number {
  return Math.max(0, Math.ceil((to.getTime() - from.getTime()) / DAY));
}

export function evaluateLeave(rules: LeaveRules, req: { from: Date; to: Date; type: string }, now: Date): string[] {
  const problems: string[] = [];
  if (req.to <= req.from) return ['The return date must be after the leave date'];
  const nights = nightsBetween(req.from, req.to);
  if (nights > rules.maxNights) problems.push(`Leave cannot be longer than ${rules.maxNights} nights`);
  if (req.type !== 'emergency' && (req.from.getTime() - now.getTime()) / 3_600_000 < rules.minNoticeHours) {
    problems.push(`Leave needs at least ${rules.minNoticeHours} hours notice (use "emergency" for urgent cases)`);
  }
  for (const b of rules.blackoutDates ?? []) {
    if (req.from <= new Date(b.to) && req.to >= new Date(b.from)) problems.push(`Leave is not allowed ${b.from.slice(0, 10)} to ${b.to.slice(0, 10)}${b.reason ? ` (${b.reason})` : ''}`);
  }
  return problems;
}

export const overlaps = (a: { from: Date; to: Date }, b: { from: Date; to: Date }) => a.from < b.to && b.from < a.to;
