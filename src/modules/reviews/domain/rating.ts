/** Average rounded to one decimal place; 0 when there are no ratings. */
export function summarise(ratings: number[]): { avg: number; count: number } {
  if (!ratings.length) return { avg: 0, count: 0 };
  const avg = ratings.reduce((s, r) => s + r, 0) / ratings.length;
  return { avg: Math.round(avg * 10) / 10, count: ratings.length };
}

/** "Chikondi Banda" -> "Chikondi B." so reviews do not expose full names. */
export function publicName(fullName: string): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Resident';
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
