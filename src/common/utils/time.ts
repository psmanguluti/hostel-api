/** Local wall-clock parts of a date in an IANA time zone (e.g. "Africa/Blantyre"). */
export function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hh = parseInt(get('hour'), 10) % 24;
  const mm = parseInt(get('minute'), 10);
  return { ymd: `${get('year')}-${get('month')}-${get('day')}`, hh, mm, minutesOfDay: hh * 60 + mm };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map((x) => parseInt(x, 10));
  return h * 60 + (m || 0);
};

/** True when the local time is between "HH:mm" start (inclusive) and end (exclusive). */
export function withinHours(date: Date, timeZone: string, start: string, end: string): boolean {
  const now = localParts(date, timeZone).minutesOfDay;
  const s = toMinutes(start), e = toMinutes(end);
  return s <= e ? now >= s && now < e : now >= s || now < e; // supports overnight ranges
}

export const startOfLocalDay = (date: Date, timeZone: string): Date => {
  const { ymd } = localParts(date, timeZone);
  // Build midnight in the zone by finding the offset at that instant
  const utcMidnight = new Date(`${ymd}T00:00:00Z`);
  const shown = localParts(utcMidnight, timeZone);
  const offsetMin = shown.minutesOfDay - 0 + (shown.ymd === ymd ? 0 : shown.ymd > ymd ? 1440 : -1440);
  return new Date(utcMidnight.getTime() - offsetMin * 60_000);
};
