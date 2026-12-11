import type { Entry, Kind } from './entry';

export type KindFilter = 'all' | Kind;

export function countByKind(list: Pick<Entry, 'kind'>[]) {
  let falls = 0;
  let near = 0;
  for (const e of list) e.kind === 'fall' ? falls++ : near++;
  return { falls, near, total: falls + near };
}

export function filterByKind<T extends Pick<Entry, 'kind'>>(list: T[], f: KindFilter): T[] {
  return f === 'all' ? list : list.filter((e) => e.kind === f);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** '3 falls and 1 near miss' */
export function countsText(c: { falls: number; near: number }) {
  return `${plural(c.falls, 'fall', 'falls')} and ${plural(c.near, 'near miss', 'near misses')}`;
}
