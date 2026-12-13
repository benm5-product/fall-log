import { isDateStr, isTimeStr } from './dates';
import type { Entry, Injury, Kind, WhenChoice } from './entry';

/**
 * Backup files: everything on the phone, as JSON, so the log can be moved to a
 * new phone or kept safe. Restoring merges by entry id: entries missing here
 * are added, and an entry changed more recently in the backup replaces this
 * phone's copy. Nothing on the phone is deleted by a restore.
 */

export const BACKUP_APP = 'fall-log';
export const BACKUP_VERSION = 1;

export interface SettingRowLike {
  key: string;
  value: unknown;
  updatedAt: string;
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  entries: Entry[]; // including deleted ones, so a deletion can be restored too
  settings: SettingRowLike[];
}

export function makeBackup(entries: Entry[], settings: SettingRowLike[], now = new Date()): BackupFile {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    entries: entries.map((e) => ({ ...e })),
    settings: settings.map(({ key, value, updatedAt }) => ({ key, value, updatedAt })),
  };
}

const KINDS: Kind[] = ['fall', 'near_miss'];
const WHENS: WhenChoice[] = ['now', 'earlier_today', 'yesterday', 'picked'];
const INJURIES: Injury[] = ['none', 'bruise', 'cut', 'saw_doctor', 'hospital'];
const isIso = (s: unknown): s is string => typeof s === 'string' && !Number.isNaN(Date.parse(s));
const strOrNull = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Checks one entry from a backup and fills in safe defaults. Returns null if it can't be used. */
export function readEntry(raw: unknown): Entry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id || !KINDS.includes(r.kind as Kind)) return null;
  if (!isDateStr(r.occurredDate) || !isTimeStr(r.occurredTime)) return null;
  const fall = r.kind === 'fall';
  const createdAt = isIso(r.createdAt) ? r.createdAt : new Date(0).toISOString();
  return {
    id: r.id,
    kind: r.kind as Kind,
    occurredDate: r.occurredDate,
    occurredTime: r.occurredTime,
    timeZone: typeof r.timeZone === 'string' && r.timeZone ? r.timeZone : 'Australia/Sydney',
    whenChoice: WHENS.includes(r.whenChoice as WhenChoice) ? (r.whenChoice as WhenChoice) : 'picked',
    timeApproximate: r.timeApproximate === true,
    location: strOrNull(r.location),
    cause: strOrNull(r.cause),
    injury: fall && INJURIES.includes(r.injury as Injury) ? (r.injury as Injury) : null,
    neededHelp: fall && typeof r.neededHelp === 'boolean' ? r.neededHelp : null,
    notes: typeof r.notes === 'string' ? r.notes : '',
    createdAt,
    updatedAt: isIso(r.updatedAt) ? r.updatedAt : createdAt,
    deletedAt: isIso(r.deletedAt) ? r.deletedAt : null,
    deviceId: typeof r.deviceId === 'string' ? r.deviceId : 'backup',
    dirty: 1,
  };
}

export type ParsedBackup =
  | { ok: true; entries: Entry[]; settings: SettingRowLike[]; skipped: number; exportedAt: string }
  | { ok: false; problem: string };

export function parseBackup(text: string): ParsedBackup {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return { ok: false, problem: "This file isn't a Fall log backup. Please choose the file that ends in .json." };
  }
  const d = data as Partial<BackupFile> | null;
  if (!d || typeof d !== 'object' || d.app !== BACKUP_APP || !Array.isArray(d.entries)) {
    return { ok: false, problem: "This file isn't a Fall log backup. Please choose the file that ends in .json." };
  }
  if (typeof d.version !== 'number' || d.version > BACKUP_VERSION) {
    return { ok: false, problem: 'This backup was made by a newer version of Fall log. Please update the app, then try again.' };
  }
  const entries: Entry[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const raw of d.entries) {
    const e = readEntry(raw);
    if (!e || seen.has(e.id)) skipped++;
    else {
      seen.add(e.id);
      entries.push(e);
    }
  }
  const settings = (Array.isArray(d.settings) ? d.settings : []).filter(
    (s): s is SettingRowLike => !!s && typeof s === 'object' && typeof (s as SettingRowLike).key === 'string' && isIso((s as SettingRowLike).updatedAt),
  );
  return { ok: true, entries, settings, skipped, exportedAt: isIso(d.exportedAt) ? d.exportedAt : '' };
}

export interface MergePlan {
  add: Entry[]; // not on this phone
  update: Entry[]; // changed more recently in the backup
  same: number; // already up to date here
}

/** Works out what restoring would change. Newer `updatedAt` wins; nothing is removed. */
export function planMerge(local: Pick<Entry, 'id' | 'updatedAt'>[], incoming: Entry[]): MergePlan {
  const byId = new Map(local.map((e) => [e.id, e]));
  const plan: MergePlan = { add: [], update: [], same: 0 };
  for (const e of incoming) {
    const here = byId.get(e.id);
    if (!here) plan.add.push(e);
    else if (e.updatedAt > here.updatedAt) plan.update.push(e);
    else plan.same++;
  }
  return plan;
}

/** Settings from the backup that are newer than this phone's. */
export function planSettings(local: SettingRowLike[], incoming: SettingRowLike[]): SettingRowLike[] {
  const byKey = new Map(local.map((s) => [s.key, s]));
  return incoming.filter((s) => !byKey.has(s.key) || s.updatedAt > byKey.get(s.key)!.updatedAt);
}
