import type { Entry, EntryInput } from '../core/entry';
import { normaliseInput } from '../core/entry';
import { whenKey } from '../core/dates';
import { db as defaultDb, type FallLogDB } from './db';
import { uuid } from './uuid';

/**
 * Every read and write of entries goes through here, so cloud sync can be
 * added later in one place. Writes set `updatedAt` and mark the row `dirty`;
 * deletes are soft (they set `deletedAt`) so a sync can pass them on.
 */

const PENDING_KEY = 'fall-log-pending-v1';

export function sortNewestFirst<T extends Pick<Entry, 'occurredDate' | 'occurredTime' | 'createdAt'>>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const k = whenKey(b.occurredDate, b.occurredTime).localeCompare(whenKey(a.occurredDate, a.occurredTime));
    return k || b.createdAt.localeCompare(a.createdAt);
  });
}

export function createEntriesRepo(db: FallLogDB = defaultDb, storage: Storage | undefined = globalThis.localStorage) {
  async function deviceId(): Promise<string> {
    try {
      const row = await db.meta.get('deviceId');
      if (row && typeof row.value === 'string') return row.value;
      const id = uuid();
      await db.meta.put({ key: 'deviceId', value: id });
      return id;
    } catch {
      return 'unknown';
    }
  }

  function build(input: EntryInput, device: string): Entry {
    const now = new Date().toISOString();
    return {
      id: uuid(),
      ...normaliseInput(input),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deviceId: device,
      dirty: 1,
    };
  }

  function readPending(): Entry[] {
    try {
      const raw = storage?.getItem(PENDING_KEY);
      return raw ? (JSON.parse(raw) as Entry[]) : [];
    } catch {
      return [];
    }
  }

  return {
    /**
     * Saves a new entry. If the database can't be opened (rare: some private
     * browsing modes, a full disk), the entry is kept in localStorage and moved
     * into the database the next time the app starts, so logging never fails.
     */
    async create(input: EntryInput): Promise<Entry> {
      const entry = build(input, await deviceId());
      try {
        await db.entries.add(entry);
      } catch (err) {
        if (!storage) throw err;
        storage.setItem(PENDING_KEY, JSON.stringify([...readPending(), entry]));
      }
      return entry;
    },

    /** Moves any entries that had to be saved to localStorage into the database. */
    async flushPending(): Promise<number> {
      const pending = readPending();
      if (!pending.length) return 0;
      await db.entries.bulkPut(pending);
      storage?.removeItem(PENDING_KEY);
      return pending.length;
    },

    async get(id: string): Promise<Entry | undefined> {
      return db.entries.get(id);
    },

    async update(id: string, input: EntryInput): Promise<Entry> {
      const old = await db.entries.get(id);
      if (!old) throw new Error('Entry not found');
      const entry: Entry = { ...old, ...normaliseInput(input), updatedAt: new Date().toISOString(), dirty: 1 };
      await db.entries.put(entry);
      return entry;
    },

    async softDelete(id: string): Promise<void> {
      const now = new Date().toISOString();
      await db.entries.update(id, { deletedAt: now, updatedAt: now, dirty: 1 });
    },

    async restore(id: string): Promise<void> {
      await db.entries.update(id, { deletedAt: null, updatedAt: new Date().toISOString(), dirty: 1 });
    },

    /** Soft-deletes several entries at once (e.g. "Delete all"). */
    async softDeleteMany(ids: string[]): Promise<void> {
      const now = new Date().toISOString();
      await db.transaction('rw', db.entries, async () => {
        for (const id of ids) await db.entries.update(id, { deletedAt: now, updatedAt: now, dirty: 1 });
      });
    },

    async restoreMany(ids: string[]): Promise<void> {
      const now = new Date().toISOString();
      await db.transaction('rw', db.entries, async () => {
        for (const id of ids) await db.entries.update(id, { deletedAt: null, updatedAt: now, dirty: 1 });
      });
    },

    /** Every entry, including deleted ones (for backups). */
    async listAll(): Promise<Entry[]> {
      return db.entries.toArray();
    },

    /** Adds and updates entries from a restored backup in one step (all or nothing). */
    async importEntries(entries: Entry[]): Promise<void> {
      await db.entries.bulkPut(entries.map((e) => ({ ...e, dirty: 1 as const })));
    },

    /** Live (not deleted) entries, newest first, plus anything still waiting in localStorage. */
    async list(): Promise<Entry[]> {
      const rows = await db.entries.toArray();
      const ids = new Set(rows.map((r) => r.id));
      const all = [...rows, ...readPending().filter((p) => !ids.has(p.id))];
      return sortNewestFirst(all.filter((e) => !e.deletedAt));
    },
  };
}

export type EntriesRepo = ReturnType<typeof createEntriesRepo>;
export const entriesRepo = createEntriesRepo();

/** Asks the browser not to clear the app's storage when the phone is low on space. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported: nothing to do */
  }
}
