import { DEFAULT_CAUSES, DEFAULT_LOCATIONS } from '../core/entry';
import { db } from './db';

export interface Settings {
  name: string;
  sendTo: string;
  locations: string[];
  causes: string[];
  textSize: 'large' | 'xlarge';
}

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  sendTo: '',
  locations: DEFAULT_LOCATIONS,
  causes: DEFAULT_CAUSES,
  textSize: 'large',
};

export async function getSettings(): Promise<Settings> {
  try {
    const rows = await db.settings.toArray();
    const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const r of rows) if (r.key in DEFAULT_SETTINGS) s[r.key] = r.value;
    return s as unknown as Settings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db.settings.put({ key, value, updatedAt: new Date().toISOString(), dirty: 1 });
}
