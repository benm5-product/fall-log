import { type DateStr, addDays, daysBetween, formatDateShort, startOfMonth, startOfWeek } from './dates';
import type { Entry, Injury } from './entry';
import { INJURY_OPTIONS } from './entry';
import type { DateRange } from './range';

export interface Bucket {
  start: DateStr;
  label: string; // 'w/c 7/12' or 'Dec 2026'
  falls: number;
  near: number;
}

export interface Breakdown {
  label: string;
  falls: number;
  near: number;
  total: number;
}

export interface Report {
  range: DateRange;
  days: number;
  totals: {
    falls: number;
    near: number;
    injured: number; // falls with any injury
    neededHelp: number; // falls where she needed help to get up
    medical: number; // falls where she saw a doctor or went to hospital
  };
  fallsPerWeek: number; // average over the period
  period: 'week' | 'month';
  buckets: Bucket[];
  byCause: Breakdown[];
  byLocation: Breakdown[];
  injuries: { injury: Injury | null; label: string; count: number }[]; // falls only
  help: { yes: number; no: number; notRecorded: number }; // falls only
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Up to about 4 months is shown week by week; longer periods month by month. */
export const WEEKLY_MAX_DAYS = 120;

function addMonths(monthStart: DateStr, n: number): DateStr {
  const [y, m] = monthStart.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

export function makeBuckets(range: Pick<DateRange, 'from' | 'to'>, entries: Pick<Entry, 'kind' | 'occurredDate'>[]): { period: 'week' | 'month'; buckets: Bucket[] } {
  const weekly = daysBetween(range.from, range.to) + 1 <= WEEKLY_MAX_DAYS;
  const keyOf = weekly ? startOfWeek : startOfMonth;
  const buckets: Bucket[] = [];
  const index = new Map<string, Bucket>();
  for (let s = keyOf(range.from); s <= range.to; s = weekly ? addDays(s, 7) : addMonths(s, 1)) {
    const [y, m, d] = s.split('-').map(Number);
    const b: Bucket = { start: s, label: weekly ? `w/c ${d}/${m}` : `${MONTHS[m - 1]} ${y}`, falls: 0, near: 0 };
    buckets.push(b);
    index.set(s, b);
  }
  for (const e of entries) {
    if (e.occurredDate < range.from || e.occurredDate > range.to) continue;
    const b = index.get(keyOf(e.occurredDate));
    if (b) e.kind === 'fall' ? b.falls++ : b.near++;
  }
  return { period: weekly ? 'week' : 'month', buckets };
}

function breakdown(entries: Entry[], pick: (e: Entry) => string | null): Breakdown[] {
  const map = new Map<string, Breakdown>();
  for (const e of entries) {
    const label = pick(e) || 'Not recorded';
    const row = map.get(label) ?? { label, falls: 0, near: 0, total: 0 };
    e.kind === 'fall' ? row.falls++ : row.near++;
    row.total++;
    map.set(label, row);
  }
  // Most common first; "Not recorded" always last.
  return [...map.values()].sort((a, b) => (a.label === 'Not recorded' ? 1 : b.label === 'Not recorded' ? -1 : b.total - a.total || b.falls - a.falls || a.label.localeCompare(b.label)));
}

/** All the numbers for the PDF report. `entries` should already be limited to the range. */
export function buildReport(entries: Entry[], range: DateRange): Report {
  const falls = entries.filter((e) => e.kind === 'fall');
  const days = daysBetween(range.from, range.to) + 1;
  const { period, buckets } = makeBuckets(range, entries);
  const injuries = [
    ...INJURY_OPTIONS.map((o) => ({ injury: o.value as Injury | null, label: o.label, count: falls.filter((e) => e.injury === o.value).length })),
    { injury: null, label: 'Not recorded', count: falls.filter((e) => !e.injury).length },
  ];
  return {
    range,
    days,
    totals: {
      falls: falls.length,
      near: entries.length - falls.length,
      injured: falls.filter((e) => e.injury && e.injury !== 'none').length,
      neededHelp: falls.filter((e) => e.neededHelp === true).length,
      medical: falls.filter((e) => e.injury === 'saw_doctor' || e.injury === 'hospital').length,
    },
    fallsPerWeek: days > 0 ? Math.round((falls.length / days) * 7 * 10) / 10 : 0,
    period,
    buckets,
    byCause: breakdown(entries, (e) => e.cause),
    byLocation: breakdown(entries, (e) => e.location),
    injuries,
    help: {
      yes: falls.filter((e) => e.neededHelp === true).length,
      no: falls.filter((e) => e.neededHelp === false).length,
      notRecorded: falls.filter((e) => e.neededHelp === null).length,
    },
  };
}

export const periodText = (r: Pick<Report, 'range' | 'days'>) => `${formatDateShort(r.range.from)} to ${formatDateShort(r.range.to)} (${r.days} ${r.days === 1 ? 'day' : 'days'})`;
