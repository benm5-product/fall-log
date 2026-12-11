import { formatDateShort, formatTime, whenKey } from './dates';
import type { Entry } from './entry';
import { INJURY_LABEL, KIND_LABEL, helpLabel } from './entry';

export const CSV_COLUMNS = ['Date', 'Time', 'Type', 'Where', 'What happened', 'Injury', 'Needed help to get up', 'Notes'];

/**
 * One CSV cell. Quotes cells containing commas, quotes, line breaks or
 * edge spaces, and doubles inner quotes. Cells that a spreadsheet would run
 * as a formula (starting with = + - @ or a tab) get a leading apostrophe.
 */
export function csvCell(value: unknown): string {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function entryRow(e: Entry): string[] {
  const fall = e.kind === 'fall';
  return [
    formatDateShort(e.occurredDate),
    formatTime(e.occurredTime),
    KIND_LABEL[e.kind],
    e.location ?? '',
    e.cause ?? '',
    fall && e.injury ? INJURY_LABEL[e.injury] : '',
    fall ? helpLabel(e.neededHelp) : '',
    e.notes,
  ];
}

/** Oldest first, as in a diary. */
export function chronological<T extends Pick<Entry, 'occurredDate' | 'occurredTime' | 'createdAt'>>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => whenKey(a.occurredDate, a.occurredTime).localeCompare(whenKey(b.occurredDate, b.occurredTime)) || a.createdAt.localeCompare(b.createdAt),
  );
}

/**
 * The spreadsheet file: header row, then one row per entry, oldest first.
 * Starts with a byte-order mark so Excel reads accented names correctly,
 * and uses Windows line endings, which every spreadsheet accepts.
 */
export function toCsv(entries: Entry[]): string {
  const rows = [CSV_COLUMNS, ...chronological(entries).map(entryRow)];
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
