import type { DateStr, TimeStr } from './dates';

export type Kind = 'fall' | 'near_miss';
export type WhenChoice = 'now' | 'earlier_today' | 'yesterday' | 'picked';
export type Injury = 'none' | 'bruise' | 'cut' | 'saw_doctor' | 'hospital';

/**
 * One fall or near miss. This is the shape saved on the phone (IndexedDB) and,
 * later, in the cloud. Add fields only as optional, so older entries and
 * backups stay valid.
 */
export interface Entry {
  id: string; // UUID
  kind: Kind;
  occurredDate: DateStr; // wall-clock date in `timeZone`
  occurredTime: TimeStr; // wall-clock time in `timeZone`
  timeZone: string;
  whenChoice: WhenChoice;
  timeApproximate: boolean;
  location: string | null; // the words she tapped, kept as text
  cause: string | null;
  injury: Injury | null; // falls only
  neededHelp: boolean | null; // falls only
  notes: string;
  createdAt: string; // ISO timestamp (audit only)
  updatedAt: string; // ISO timestamp, used to merge changes when syncing
  deletedAt: string | null; // soft delete
  deviceId: string;
  dirty: 0 | 1; // changed since the last sync
}

/** What the logging flow collects. The storage layer adds the rest. */
export type EntryInput = Pick<
  Entry,
  | 'kind'
  | 'occurredDate'
  | 'occurredTime'
  | 'timeZone'
  | 'whenChoice'
  | 'timeApproximate'
  | 'location'
  | 'cause'
  | 'injury'
  | 'neededHelp'
  | 'notes'
>;

export const KIND_LABEL: Record<Kind, string> = { fall: 'Fall', near_miss: 'Near miss' };

export const INJURY_OPTIONS: { value: Injury; label: string }[] = [
  { value: 'none', label: 'Not hurt' },
  { value: 'bruise', label: 'Bruise or sore' },
  { value: 'cut', label: 'Cut or bleeding' },
  { value: 'saw_doctor', label: 'Hurt – saw doctor' },
  { value: 'hospital', label: 'Went to hospital' },
];
export const INJURY_LABEL = Object.fromEntries(INJURY_OPTIONS.map((o) => [o.value, o.label])) as Record<Injury, string>;

export const DEFAULT_LOCATIONS = [
  'Bedroom',
  'Bathroom',
  'Toilet',
  'Kitchen',
  'Lounge room',
  'Stairs / steps',
  'Outside',
  'Out and about',
];

export const DEFAULT_CAUSES = [
  'Tripped',
  'Slipped',
  'Lost balance',
  'Felt dizzy',
  'Legs gave way',
  'Getting up',
  'Reaching or bending',
  'Not sure',
];

export const isFall = (e: Pick<Entry, 'kind'>) => e.kind === 'fall';

/** Falls only: was she hurt (anything but "Not hurt")? */
export const wasInjured = (e: Pick<Entry, 'kind' | 'injury'>) => isFall(e) && !!e.injury && e.injury !== 'none';

/** Show the "call 000" reminder after saving: any injury, or she needed help to get up. */
export const showEmergencyHint = (e: Pick<Entry, 'kind' | 'injury' | 'neededHelp'>) =>
  wasInjured(e) || (isFall(e) && e.neededHelp === true);

export const helpLabel = (v: boolean | null) => (v === true ? 'Yes' : v === false ? 'No' : '');

/** Removes the fall-only answers from a near miss so they can never leak into reports. */
export function normaliseInput(input: EntryInput): EntryInput {
  const fall = input.kind === 'fall';
  return {
    ...input,
    location: input.location || null,
    cause: input.cause || null,
    injury: fall ? input.injury ?? null : null,
    neededHelp: fall ? input.neededHelp ?? null : null,
    notes: (input.notes ?? '').trim(),
  };
}
