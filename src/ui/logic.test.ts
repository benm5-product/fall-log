import { describe, expect, it } from 'vitest';
import type { Entry } from '../core/entry';
import { countLastDays } from './screens/Home';
import { whenProblem } from './screens/Ask';

const e = (occurredDate: string, kind: Entry['kind'] = 'fall') => ({ occurredDate, kind } as Entry);

describe('30-day counts on Home', () => {
  it('counts today and the 29 days before, by type', () => {
    const list = [e('2026-12-11'), e('2026-11-12'), e('2026-11-11'), e('2026-12-01', 'near_miss')];
    expect(countLastDays(list, 30, '2026-12-11')).toEqual({ falls: 2, near: 1 });
  });
});

describe('when question checks', () => {
  const now = { date: '2026-12-11', time: '10:00' };
  it('accepts just now and past times', () => {
    expect(whenProblem({ whenChoice: 'now', date: '', time: '' }, now)).toBe('');
    expect(whenProblem({ whenChoice: 'earlier_today', date: '2026-12-11', time: '09:59' }, now)).toBe('');
    expect(whenProblem({ whenChoice: 'yesterday', date: '2026-12-10', time: '23:00' }, now)).toBe('');
  });
  it('rejects the future and missing answers', () => {
    expect(whenProblem({ whenChoice: 'earlier_today', date: '2026-12-11', time: '10:01' }, now)).toMatch(/hasn't happened/);
    expect(whenProblem({ whenChoice: 'picked', date: '2026-12-12', time: '08:00' }, now)).toMatch(/hasn't happened/);
    expect(whenProblem({ whenChoice: 'picked', date: '', time: '08:00' }, now)).toMatch(/day/);
    expect(whenProblem({ whenChoice: 'yesterday', date: '2026-12-10', time: '' }, now)).toMatch(/time/);
  });
});
