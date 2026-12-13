/** Editing the "Where" and "What happened" option lists. */

export const MAX_ITEM_LENGTH = 40;

export function cleanItem(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/** Why `text` can't be added, in plain words, or '' if it can. */
export function addProblem(list: string[], text: string): string {
  const t = cleanItem(text);
  if (!t) return 'Please type something first.';
  if (t.length > MAX_ITEM_LENGTH) return `Please keep it under ${MAX_ITEM_LENGTH} letters.`;
  if (list.some((x) => x.toLowerCase() === t.toLowerCase())) return "That's already on the list.";
  return '';
}

export function addItem(list: string[], text: string): string[] {
  return addProblem(list, text) ? list : [...list, cleanItem(text)];
}

/** The list always keeps at least one choice. */
export function removeItem(list: string[], index: number): string[] {
  return list.length <= 1 ? list : list.filter((_, i) => i !== index);
}

export function moveItem(list: string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Makes a stored list safe to use: strings only, trimmed, no blanks or repeats. */
export function sanitiseList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== 'string') continue;
    const t = cleanItem(v).slice(0, MAX_ITEM_LENGTH);
    if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out.length ? out : fallback;
}
