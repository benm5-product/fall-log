import Dexie, { type EntityTable } from 'dexie';
import type { Entry } from '../core/entry';

export interface SettingRow {
  key: string;
  value: unknown;
  updatedAt: string;
  dirty: 0 | 1;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

/**
 * The on-phone database. Change the schema only by adding a new
 * `db.version(n)` block (with an upgrade function if old rows need changing),
 * never by editing an old one: her saved entries depend on it.
 */
export class FallLogDB extends Dexie {
  entries!: EntityTable<Entry, 'id'>;
  settings!: EntityTable<SettingRow, 'key'>;
  meta!: EntityTable<MetaRow, 'key'>;

  constructor(name = 'fall-log') {
    super(name);
    this.version(1).stores({
      entries: 'id, occurredDate, kind, updatedAt, dirty',
      settings: 'key, dirty',
      meta: 'key',
    });
  }
}

export const db = new FallLogDB();
