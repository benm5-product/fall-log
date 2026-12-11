import { formatDate, formatTime } from './dates';
import type { Entry } from './entry';
import { INJURY_LABEL, KIND_LABEL } from './entry';
import { chronological } from './csv';
import { type DateRange, rangeDates } from './range';
import { countByKind, countsText } from './summary';

export function reportTitle(name: string) {
  return name ? `Falls and near misses log for ${name}` : 'Falls and near misses log';
}

export function entryLine(e: Entry): string {
  const parts = [
    e.location,
    e.cause,
    e.kind === 'fall' && e.injury ? INJURY_LABEL[e.injury] : null,
    e.kind === 'fall' && e.neededHelp ? 'needed help to get up' : null,
  ].filter(Boolean);
  const when = `${formatDate(e.occurredDate)}, ${e.timeApproximate ? 'about ' : ''}${formatTime(e.occurredTime)}`;
  return `${when} – ${KIND_LABEL[e.kind]}${parts.length ? ': ' + parts.join(', ') : ''}${e.notes ? ` (${e.notes})` : ''}`;
}

/** Plain-text version for pasting into an email or message. */
export function toText(entries: Entry[], range: DateRange, name: string): string {
  const c = countByKind(entries);
  const head = `${reportTitle(name)}\n${rangeDates(range)}\n${countsText(c)}\n`;
  if (!entries.length) return `${head}\nNothing was recorded in this period.`;
  return `${head}\n${chronological(entries).map(entryLine).join('\n')}`;
}

/** Short message to go with an attached file. */
export function shareSummary(entries: Entry[], range: DateRange, name: string): string {
  return `${reportTitle(name)}, ${rangeDates(range)}: ${countsText(countByKind(entries))}. The full log is attached.`;
}

/** Email body for the fallback email link, shortened if very long (mail links have a size limit). */
export function mailBody(entries: Entry[], range: DateRange, name: string, max = 1800): string {
  const full = toText(entries, range, name);
  if (full.length <= max) return full;
  const cut = full.slice(0, max);
  return cut.slice(0, cut.lastIndexOf('\n')) + '\n…\n(The list is too long for an email link. Use "Copy the log" or "Share" to send all of it.)';
}
