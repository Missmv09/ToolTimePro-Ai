// Calendar math in a company's own time zone, with no date library.
//
// Durations (hours worked, break length) are always computed from absolute
// instants, so they are DST-safe by construction. Only *bucketing* — which
// workday or workweek a shift belongs to, where "today" starts — depends on the
// zone, and that is what these helpers do. A day is identified by its local
// calendar date key, 'YYYY-MM-DD'.

export const DEFAULT_TIMEZONE = 'America/Los_Angeles';

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = formatterCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(tz, f);
  }
  return f;
}

/** True if the runtime recognises `tz` as an IANA zone. */
export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.trim() === '') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The zone to use: `tz` if valid, otherwise the companies.timezone column default. */
export function resolveTimezone(tz: unknown): string {
  return isValidTimezone(tz) ? tz : DEFAULT_TIMEZONE;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallClock(instant: Date, tz: string): WallClock {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(tz).formatToParts(instant)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
  };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Local calendar date of `instant` in `tz`, as 'YYYY-MM-DD'. */
export function localDateKey(instant: Date | string, tz: string): string {
  const w = wallClock(new Date(instant), tz);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

function parseKey(key: string): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y, m, d];
}

/** Day of week of a date key, 0 = Sunday. */
export function dayOfWeek(key: string): number {
  const [y, m, d] = parseKey(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The date key `days` calendar days after `key` (negative for before). */
export function addDays(key: string, days: number): string {
  const [y, m, d] = parseKey(key);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** First day (date key) of the workweek containing `key`. */
export function workweekStartKey(key: string, weekStartsOn = 0): string {
  const offset = (dayOfWeek(key) - weekStartsOn + 7) % 7;
  return addDays(key, -offset);
}

/** Milliseconds `tz` is ahead of UTC at `instant`. */
function offsetMs(instant: Date, tz: string): number {
  const w = wallClock(instant, tz);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * The instant local midnight begins on `key` in `tz`. Correct across DST
 * changes (midnight itself is never skipped in US zones; for a zone where it
 * is, this returns the first instant of the day).
 */
export function startOfLocalDay(key: string, tz: string): Date {
  const [y, m, d] = parseKey(key);
  const guess = Date.UTC(y, m - 1, d);
  let candidate = guess - offsetMs(new Date(guess), tz);
  candidate = guess - offsetMs(new Date(candidate), tz);
  return new Date(candidate);
}

/** The date key `months` calendar months after `key`, clamped to month end. */
export function addMonths(key: string, months: number): string {
  const [y, m, d] = parseKey(key);
  const firstOfTarget = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0)).getUTCDate();
  return `${firstOfTarget.getUTCFullYear()}-${pad(firstOfTarget.getUTCMonth() + 1)}-${pad(Math.min(d, lastDay))}`;
}

/** Start instant of a dashboard range ('today' | 'week' | 'month') in `tz`. */
export function rangeStart(range: 'today' | 'week' | 'month', tz: string, now: Date = new Date()): Date {
  const today = localDateKey(now, tz);
  const key = range === 'today' ? today : range === 'week' ? addDays(today, -7) : addMonths(today, -1);
  return startOfLocalDay(key, tz);
}
