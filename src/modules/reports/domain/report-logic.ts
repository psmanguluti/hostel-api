/** Pure helpers shared by the reports. */

export const AGEING_BUCKETS = ['1-30 days', '31-60 days', '61-90 days', 'over 90 days'] as const;
export type AgeingBucket = (typeof AGEING_BUCKETS)[number];

export function ageingBucket(daysOverdue: number): AgeingBucket {
  if (daysOverdue <= 30) return '1-30 days';
  if (daysOverdue <= 60) return '31-60 days';
  if (daysOverdue <= 90) return '61-90 days';
  return 'over 90 days';
}

/** Percentage with one decimal; 0 when the denominator is 0. */
export const pct = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

export const round1 = (n: number | null | undefined): number => (n == null ? 0 : Math.round(n * 10) / 10);

/** The uniform report shape: any report can be shown as a table, charted or exported to CSV. */
export interface ReportTable {
  title: string;
  generatedAt: string;
  period?: { from: string; to: string };
  summary: Record<string, number | string>;
  columns: string[];
  rows: Array<Record<string, any>>;
}

/** Default period = the last 30 days. */
export function resolvePeriod(from?: string, to?: string, now = new Date()): { from: Date; to: Date } {
  const end = to ? new Date(to) : new Date(now.getTime() + 86_400_000);
  const start = from ? new Date(from) : new Date(end.getTime() - 30 * 86_400_000);
  return { from: start, to: end };
}
