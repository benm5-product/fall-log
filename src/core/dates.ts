/**
 * Date handling for the fall log.
 *
 * When a fall happened is stored as a wall-clock date ('2026-12-11') and time
 * ('07:15') in the app's time zone, never as a UTC timestamp. That way an
 * entry always shows the day and time she chose, whatever time zone the phone
 * (or a test machine, or a server) is in.
 *
 * Calendar maths on 'YYYY-MM-DD' strings is done in UTC, where every day is
 * exactly 24 hours long, so daylight saving can never shift a date.
 */

export const APP_TIME_ZONE = 'Australia/Sydney';
const LOCALE = 'en-AU';

export type DateStr = string; // 'YYYY-MM-DD'
export type TimeStr = string; // 'HH:mm' (24-hour)

const pad = (n: number) => String(n).padStart(2, '0');

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string) {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
}

/** The current date and time on the wall clock in `timeZone`. */
export function nowIn(timeZone = APP_TIME_ZONE, now: Date = new Date()): { date: DateStr; time: TimeStr } {
  const p: Record<string, string> = {};
  for (const { type, value } of partsFormatter(timeZone).formatToParts(now)) p[type] = value;
  const hour = p.hour === '24' ? '00' : p.hour; // some engines print midnight as 24
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${hour}:${p.minute}` };
}

export function todayIn(timeZone = APP_TIME_ZONE, now: Date = new Date()): DateStr {
  return nowIn(timeZone, now).date;
}

export function isDateStr(s: unknown): s is DateStr {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export function isTimeStr(s: unknown): s is TimeStr {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

function toUtc(date: DateStr): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function fromUtc(t: Date): DateStr {
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Calendar arithmetic: addDays('2026-03-01', -1) === '2026-02-28'. */
export function addDays(date: DateStr, days: number): DateStr {
  const t = toUtc(date);
  t.setUTCDate(t.getUTCDate() + days);
  return fromUtc(t);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: DateStr, b: DateStr): number {
  return Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000);
}

/** Monday of the week containing `date` (Australian weeks start on Monday). */
export function startOfWeek(date: DateStr): DateStr {
  const dow = toUtc(date).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

export function startOfMonth(date: DateStr): DateStr {
  return date.slice(0, 8) + '01';
}

/** First day of the "last N days" window that ends today (today counts as day 1). */
export function windowStart(days: number, today: DateStr): DateStr {
  return addDays(today, -(days - 1));
}

/** Sort key that orders entries by when they happened. */
export function whenKey(date: DateStr, time: TimeStr): string {
  return `${date}T${time}`;
}

// Formatting. The date is turned into a UTC midnight and formatted in UTC, so
// the phone's own time zone can't move it to the day before or after.

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(key: string, opts: Intl.DateTimeFormatOptions) {
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(LOCALE, { ...opts, timeZone: 'UTC' });
    fmtCache.set(key, f);
  }
  return f;
}

function parts(key: string, opts: Intl.DateTimeFormatOptions, date: DateStr) {
  const p: Record<string, string> = {};
  for (const { type, value } of fmt(key, opts).formatToParts(toUtc(date))) p[type] = value;
  return p;
}

/** 'Fri 11 Dec 2026' (built from parts so every phone shows it the same way) */
export function formatDate(date: DateStr): string {
  const p = parts('d', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, date);
  return `${p.weekday} ${p.day} ${p.month} ${p.year}`;
}

/** 'Friday 11 December' */
export function formatDateLong(date: DateStr): string {
  const p = parts('dl', { weekday: 'long', day: 'numeric', month: 'long' }, date);
  return `${p.weekday} ${p.day} ${p.month}`;
}

/** 'December 2026' */
export function formatMonth(date: DateStr): string {
  const p = parts('m', { month: 'long', year: 'numeric' }, date);
  return `${p.month} ${p.year}`;
}

/** '11/12/2026' */
export function formatDateShort(date: DateStr): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** '7:15 am' */
export function formatTime(time: TimeStr): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`;
}

/** 'Today', 'Yesterday' or the formatted date. */
export function relativeDay(date: DateStr, today: DateStr): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  return formatDate(date);
}
