import { DEFAULT_CAUSES, DEFAULT_LOCATIONS } from '../core/entry';
import { sanitiseList } from '../core/lists';
import type { SettingRowLike } from '../core/backup';
import { db } from './db';

export type TextSize = 'large' | 'xlarge';

export interface Settings {
  name: string;
  sendTo: string;
  locations: string[];
  causes: string[];
  textSize: TextSize;
}

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  sendTo: '',
  locations: DEFAULT_LOCATIONS,
  causes: DEFAULT_CAUSES,
  textSize: 'large',
};

/** Turns stored rows into settings, ignoring anything odd (e.g. from an old backup). */
export function readSettings(rows: { key: string; value: unknown }[]): Settings {
  const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    name: typeof v.name === 'string' ? v.name.slice(0, 80) : '',
    sendTo: typeof v.sendTo === 'string' ? v.sendTo.slice(0, 200) : '',
    locations: sanitiseList(v.locations, DEFAULT_LOCATIONS),
    causes: sanitiseList(v.causes, DEFAULT_CAUSES),
    textSize: v.textSize === 'xlarge' ? 'xlarge' : 'large',
  };
}

export async function getSettings(): Promise<Settings> {
  try {
    return readSettings(await db.settings.toArray());
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db.settings.put({ key, value, updatedAt: new Date().toISOString(), dirty: 1 });
}

export async function getSettingRows(): Promise<SettingRowLike[]> {
  return (await db.settings.toArray()).map(({ key, value, updatedAt }) => ({ key, value, updatedAt }));
}

export async function putSettingRows(rows: SettingRowLike[]): Promise<void> {
  await db.settings.bulkPut(rows.filter((r) => r.key in DEFAULT_SETTINGS).map((r) => ({ ...r, dirty: 1 as const })));
}
