import { describe, expect, it } from 'vitest';
import type { Entry } from './entry';
import { addItem, addProblem, moveItem, removeItem, sanitiseList } from './lists';
import { makeBackup, parseBackup, planMerge, planSettings, readEntry } from './backup';

describe('editing lists', () => {
  const l = ['Bedroom', 'Kitchen'];
  it('adds, trimming spaces, refusing blanks, repeats and very long text', () => {
    expect(addItem(l, '  Front   garden ')).toEqual(['Bedroom', 'Kitchen', 'Front garden']);
    expect(addProblem(l, '   ')).toMatch(/type something/);
    expect(addProblem(l, 'kitchen')).toMatch(/already/);
    expect(addProblem(l, 'x'.repeat(41))).toMatch(/under 40/);
    expect(addItem(l, 'kitchen')).toBe(l);
  });
  it('removes but always keeps one', () => {
    expect(removeItem(l, 0)).toEqual(['Kitchen']);
    expect(removeItem(['Only'], 0)).toEqual(['Only']);
  });
  it('moves up and down, not past the ends', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
  it('sanitises stored lists', () => {
    expect(sanitiseList([' A ', 'a', 3, '', 'B'], ['x'])).toEqual(['A', 'B']);
    expect(sanitiseList('nope', ['x'])).toEqual(['x']);
    expect(sanitiseList([], ['x'])).toEqual(['x']);
  });
});

const e = (o: Partial<Entry> = {}): Entry => ({
  id: 'a', kind: 'fall', occurredDate: '2026-12-11', occurredTime: '07:15', timeZone: 'Australia/Sydney',
  whenChoice: 'now', timeApproximate: false, location: 'Bathroom', cause: 'Slipped', injury: 'bruise', neededHelp: true, notes: 'n',
  createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z', deletedAt: null, deviceId: 'd', dirty: 0, ...o,
});

describe('backup files', () => {
  it('round-trips entries (including deleted ones) and settings', () => {
    const file = makeBackup([e(), e({ id: 'b', deletedAt: '2026-12-12T00:00:00.000Z' })], [{ key: 'name', value: 'Margaret', updatedAt: '2026-12-01T00:00:00.000Z' }], new Date('2026-12-13T00:00:00Z'));
    const p = parseBackup(JSON.stringify(file));
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.entries).toHaveLength(2);
    expect(p.entries[0]).toEqual({ ...e(), dirty: 1 });
    expect(p.entries[1].deletedAt).toBe('2026-12-12T00:00:00.000Z');
    expect(p.settings).toEqual([{ key: 'name', value: 'Margaret', updatedAt: '2026-12-01T00:00:00.000Z' }]);
    expect(p.exportedAt).toBe('2026-12-13T00:00:00.000Z');
  });
  it('refuses files that are not backups, or from a newer app', () => {
    expect(parseBackup('hello')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"bench-clock","entries":[]}')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"fall-log","version":2,"entries":[]}')).toMatchObject({ ok: false, problem: expect.stringMatching(/newer version/) });
  });
  it('skips broken or repeated entries but keeps the rest', () => {
    const p = parseBackup(JSON.stringify({ app: 'fall-log', version: 1, entries: [e(), e(), { id: 'x', kind: 'fall', occurredDate: '2026-02-30', occurredTime: '07:00' }, null, e({ id: 'c' })] }));
    expect(p).toMatchObject({ ok: true, skipped: 3 });
    if (p.ok) expect(p.entries.map((x) => x.id)).toEqual(['a', 'c']);
  });
  it('fills safe defaults and drops fall-only answers from near misses', () => {
    const r = readEntry({ id: 'z', kind: 'near_miss', occurredDate: '2026-12-01', occurredTime: '09:00', injury: 'cut', neededHelp: true, location: '  ' });
    expect(r).toMatchObject({ injury: null, neededHelp: null, location: null, notes: '', whenChoice: 'picked', timeZone: 'Australia/Sydney', deletedAt: null });
  });
});

describe('restoring merges, never deletes', () => {
  it('adds missing entries, updates only when the backup copy is newer', () => {
    const local = [e({ id: 'a', updatedAt: '2026-12-10T00:00:00.000Z' }), e({ id: 'b', updatedAt: '2026-12-12T00:00:00.000Z' }), e({ id: 'only-here' })];
    const incoming = [e({ id: 'a', updatedAt: '2026-12-11T00:00:00.000Z' }), e({ id: 'b', updatedAt: '2026-12-11T00:00:00.000Z' }), e({ id: 'new' })];
    const plan = planMerge(local, incoming);
    expect(plan.add.map((x) => x.id)).toEqual(['new']);
    expect(plan.update.map((x) => x.id)).toEqual(['a']);
    expect(plan.same).toBe(1);
  });
  it('settings: newer wins', () => {
    const local = [{ key: 'name', value: 'Mum', updatedAt: '2026-12-10T00:00:00Z' }, { key: 'sendTo', value: 'a@b', updatedAt: '2026-12-12T00:00:00Z' }];
    const inc = [{ key: 'name', value: 'Margaret', updatedAt: '2026-12-11T00:00:00Z' }, { key: 'sendTo', value: 'old@b', updatedAt: '2026-12-01T00:00:00Z' }, { key: 'textSize', value: 'xlarge', updatedAt: '2026-12-01T00:00:00Z' }];
    expect(planSettings(local, inc).map((s) => s.key)).toEqual(['name', 'textSize']);
  });
});
