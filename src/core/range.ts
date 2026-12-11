import { type DateStr, addDays, formatDateShort, windowStart } from './dates';
import type { Entry } from './entry';

export type RangePreset = '30d' | '3m' | '6m' | 'all' | 'custom';

export const RANGE_OPTIONS: { value: RangePreset; label: string }[] = [
  { value: '30d', label: 'Last 30 days' },
  { value: '3m', label: 'Last 3 months' },
  { value: '6m', label: 'Last 6 months' },
  { value: 'all', label: 'Everything' },
  { value: 'custom', label: 'Choose dates' },
];

export interface DateRange {
  from: DateStr;
  to: DateStr;
  /** 'the last 30 days', 'everything recorded', '1/10/2026 to 11/12/2026' */
  label: string;
}

/** Calendar months back: 3 months before 11 Dec is 12 Sep (so 11 Sep isn't counted twice). */
export function monthsBack(today: DateStr, months: number): DateStr {
  const [y, m, d] = today.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 - months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  const iso = `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(target.getUTCDate()).padStart(2, '0')}`;
  return addDays(iso, 1);
}

export function resolveRange(
  preset: RangePreset,
  today: DateStr,
  entries: Pick<Entry, 'occurredDate'>[],
  custom?: { from: DateStr; to: DateStr },
): DateRange {
  switch (preset) {
    case '30d':
      return { from: windowStart(30, today), to: today, label: 'the last 30 days' };
    case '3m':
      return { from: monthsBack(today, 3), to: today, label: 'the last 3 months' };
    case '6m':
      return { from: monthsBack(today, 6), to: today, label: 'the last 6 months' };
    case 'all': {
      const first = entries.reduce<DateStr>((min, e) => (e.occurredDate < min ? e.occurredDate : min), today);
      return { from: first, to: today, label: 'everything recorded' };
    }
    case 'custom': {
      const from = custom?.from || today;
      const to = custom?.to || today;
      return { from, to, label: `${formatDateShort(from)} to ${formatDateShort(to)}` };
    }
  }
}

export function inRange<T extends Pick<Entry, 'occurredDate'>>(list: T[], r: Pick<DateRange, 'from' | 'to'>): T[] {
  return list.filter((e) => e.occurredDate >= r.from && e.occurredDate <= r.to);
}

/** '12/09/2026 to 11/12/2026' */
export const rangeDates = (r: Pick<DateRange, 'from' | 'to'>) => `${formatDateShort(r.from)} to ${formatDateShort(r.to)}`;
