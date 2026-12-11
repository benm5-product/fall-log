import { describe, expect, it } from 'vitest';
import { countByKind, countsText, filterByKind } from './summary';

const list = [{ kind: 'fall' as const }, { kind: 'near_miss' as const }, { kind: 'fall' as const }];

describe('summary', () => {
  it('counts by type', () => expect(countByKind(list)).toEqual({ falls: 2, near: 1, total: 3 }));
  it('filters', () => {
    expect(filterByKind(list, 'all')).toHaveLength(3);
    expect(filterByKind(list, 'fall')).toHaveLength(2);
    expect(filterByKind(list, 'near_miss')).toHaveLength(1);
  });
  it('uses singular and plural words', () => {
    expect(countsText({ falls: 1, near: 0 })).toBe('1 fall and 0 near misses');
    expect(countsText({ falls: 2, near: 1 })).toBe('2 falls and 1 near miss');
  });
});
