import { describe, expect, it } from 'vitest';
import type { Entry } from './entry';
import { buildReport, makeBuckets } from './report';

const e = (o: Partial<Entry>): Entry => ({
  id: Math.random().toString(36), kind: 'fall', occurredDate: '2026-12-11', occurredTime: '07:15', timeZone: 'Australia/Sydney',
  whenChoice: 'now', timeApproximate: false, location: 'Bathroom', cause: 'Slipped', injury: 'none', neededHelp: false, notes: '',
  createdAt: '', updatedAt: '', deletedAt: null, deviceId: 'd', dirty: 1, ...o,
});
const range = { from: '2026-11-12', to: '2026-12-11', label: 'the last 30 days' };

describe('report totals', () => {
  const entries = [
    e({ injury: 'bruise', neededHelp: true }),
    e({ occurredDate: '2026-12-01', injury: 'hospital', neededHelp: true, cause: 'Legs gave way', location: 'Lounge room' }),
    e({ occurredDate: '2026-11-20', injury: 'saw_doctor', neededHelp: false }),
    e({ occurredDate: '2026-11-15', injury: null, neededHelp: null, cause: null, location: null }),
    e({ kind: 'near_miss', occurredDate: '2026-11-30', injury: null, neededHelp: null, cause: 'Felt dizzy', location: 'Kitchen' }),
    e({ kind: 'near_miss', occurredDate: '2026-12-10', injury: null, neededHelp: null }),
  ];
  const r = buildReport(entries, range);

  it('counts falls, near misses, injuries, help and medical care', () => {
    expect(r.totals).toEqual({ falls: 4, near: 2, injured: 3, neededHelp: 2, medical: 2 });
    expect(r.days).toBe(30);
    expect(r.fallsPerWeek).toBe(0.9); // 4 falls / 30 days * 7
  });

  it('breaks down by cause and place, most common first, "Not recorded" last', () => {
    expect(r.byCause.map((b) => [b.label, b.falls, b.near, b.total])).toEqual([
      ['Slipped', 2, 1, 3],
      ['Legs gave way', 1, 0, 1], // ties: more falls first
      ['Felt dizzy', 0, 1, 1],
      ['Not recorded', 1, 0, 1],
    ]);
    expect(r.byLocation[0]).toEqual({ label: 'Bathroom', falls: 2, near: 1, total: 3 });
    expect(r.byLocation.at(-1)?.label).toBe('Not recorded');
  });

  it('injuries and help count falls only', () => {
    const inj = Object.fromEntries(r.injuries.map((i) => [i.label, i.count]));
    expect(inj).toEqual({ 'Not hurt': 0, 'Bruise or sore': 1, 'Cut or bleeding': 0, 'Hurt – saw doctor': 1, 'Went to hospital': 1, 'Not recorded': 1 });
    expect(r.help).toEqual({ yes: 2, no: 1, notRecorded: 1 });
    expect(r.injuries.reduce((s, i) => s + i.count, 0)).toBe(r.totals.falls);
  });

  it('bucket totals add up to the totals', () => {
    expect(r.buckets.reduce((s, b) => s + b.falls, 0)).toBe(4);
    expect(r.buckets.reduce((s, b) => s + b.near, 0)).toBe(2);
  });

  it('empty period', () => {
    const z = buildReport([], range);
    expect(z.totals).toEqual({ falls: 0, near: 0, injured: 0, neededHelp: 0, medical: 0 });
    expect(z.fallsPerWeek).toBe(0);
    expect(z.byCause).toEqual([]);
  });
});

describe('chart periods', () => {
  it('weekly (Monday start) for up to about 4 months, with empty weeks shown', () => {
    const { period, buckets } = makeBuckets(range, [e({ occurredDate: '2026-11-12' }), e({ occurredDate: '2026-12-11' })]);
    expect(period).toBe('week');
    expect(buckets[0]).toMatchObject({ start: '2026-11-09', label: 'w/c 9/11', falls: 1 });
    expect(buckets.at(-1)).toMatchObject({ start: '2026-12-07', label: 'w/c 7/12', falls: 1 });
    expect(buckets).toHaveLength(5);
    expect(buckets.slice(1, -1).every((b) => b.falls === 0)).toBe(true);
  });
  it('monthly for longer periods, across a year end', () => {
    const { period, buckets } = makeBuckets({ from: '2026-06-12', to: '2027-01-05' }, [e({ occurredDate: '2026-12-31' }), e({ occurredDate: '2027-01-01', kind: 'near_miss' })]);
    expect(period).toBe('month');
    expect(buckets.map((b) => b.label)).toEqual(['Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026', 'Nov 2026', 'Dec 2026', 'Jan 2027']);
    expect(buckets[6].falls).toBe(1);
    expect(buckets[7].near).toBe(1);
  });
  it('ignores entries outside the range', () => {
    const { buckets } = makeBuckets(range, [e({ occurredDate: '2026-11-11' })]);
    expect(buckets.reduce((s, b) => s + b.falls, 0)).toBe(0);
  });
});
