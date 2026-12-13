import type { Entry } from '../core/entry';
import type { SettingRowLike } from '../core/backup';
import { db } from './db';
import { entriesRepo } from './entriesRepo';
import { putSettingRows } from './settings';

/** Applies a restored backup in one step: either everything is saved or nothing is. */
export function applyRestore(entries: Entry[], settings: SettingRowLike[]): Promise<void> {
  return db.transaction('rw', db.entries, db.settings, async () => {
    await entriesRepo.importEntries(entries);
    await putSettingRows(settings);
  });
}
