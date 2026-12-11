import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { EntryInput } from '../core/entry';
import { FallLogDB } from './db';
import { createEntriesRepo } from './entriesRepo';

class MemStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

const input = (o: Partial<EntryInput> = {}): EntryInput => ({
  kind: 'fall', occurredDate: '2026-12-11', occurredTime: '07:15', timeZone: 'Australia/Sydney',
  whenChoice: 'now', timeApproximate: false, location: 'Bathroom', cause: 'Slipped', injury: 'bruise', neededHelp: true, notes: '', ...o,
});

let n = 0;
const fresh = () => {
  const db = new FallLogDB(`test-${n++}`);
  const storage = new MemStorage();
  return { db, storage, repo: createEntriesRepo(db, storage) };
};

describe('entriesRepo', () => {
  it('creates entries with a UUID, timestamps and sync fields', async () => {
    const { repo } = fresh();
    const e = await repo.create(input());
    expect(e.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(e.createdAt).toBe(e.updatedAt);
    expect(e.deletedAt).toBeNull();
    expect(e.dirty).toBe(1);
    expect(e.deviceId).toBeTruthy();
    expect(await repo.list()).toHaveLength(1);
  });

  it('keeps the same device id across saves', async () => {
    const { repo } = fresh();
    const a = await repo.create(input());
    const b = await repo.create(input());
    expect(a.deviceId).toBe(b.deviceId);
  });

  it('lists newest first by when it happened, not when it was typed in', async () => {
    const { repo } = fresh();
    await repo.create(input({ occurredDate: '2026-12-11', occurredTime: '07:15', notes: 'b' }));
    await repo.create(input({ occurredDate: '2026-12-01', occurredTime: '09:00', notes: 'old, entered later' }));
    await repo.create(input({ occurredDate: '2026-12-11', occurredTime: '22:00', notes: 'c' }));
    expect((await repo.list()).map((e) => e.notes)).toEqual(['c', 'b', 'old, entered later']);
  });

  it('soft-deletes and restores', async () => {
    const { repo, db } = fresh();
    const e = await repo.create(input());
    await repo.softDelete(e.id);
    expect(await repo.list()).toHaveLength(0);
    const row = await db.entries.get(e.id);
    expect(row?.deletedAt).toBeTruthy();
    expect(row!.updatedAt >= e.updatedAt).toBe(true);
    await repo.restore(e.id);
    expect(await repo.list()).toHaveLength(1);
  });

  it('update changes answers, bumps updatedAt and keeps id and createdAt', async () => {
    const { repo } = fresh();
    const e = await repo.create(input());
    await new Promise((r) => setTimeout(r, 5));
    const u = await repo.update(e.id, input({ location: 'Kitchen', kind: 'near_miss' }));
    expect(u.id).toBe(e.id);
    expect(u.createdAt).toBe(e.createdAt);
    expect(u.updatedAt > e.updatedAt).toBe(true);
    expect(u.location).toBe('Kitchen');
    expect(u.injury).toBeNull();
  });

  it('never loses an entry if the database fails: keeps it and moves it in later', async () => {
    const { repo, db, storage } = fresh();
    const realAdd = db.entries.add.bind(db.entries);
    db.entries.add = (() => Promise.reject(new Error('disk full'))) as unknown as typeof db.entries.add;
    const e = await repo.create(input({ notes: 'saved while broken' }));
    expect((await repo.list()).map((x) => x.id)).toContain(e.id);
    db.entries.add = realAdd;
    expect(await repo.flushPending()).toBe(1);
    expect(storage.getItem('fall-log-pending-v1')).toBeNull();
    expect((await db.entries.get(e.id))?.notes).toBe('saved while broken');
    expect(await repo.list()).toHaveLength(1);
  });
});

describe('delete all', () => {
  it('soft-deletes many at once and restores them all', async () => {
    const { repo } = fresh();
    const a = await repo.create(input());
    const b = await repo.create(input({ kind: 'near_miss' }));
    await repo.softDeleteMany([a.id, b.id]);
    expect(await repo.list()).toHaveLength(0);
    await repo.restoreMany([a.id, b.id]);
    expect(await repo.list()).toHaveLength(2);
  });
});
