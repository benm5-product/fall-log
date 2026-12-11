import { describe, expect, it } from 'vitest';
import { normaliseInput, showEmergencyHint, type EntryInput } from './entry';

const base: EntryInput = {
  kind: 'fall', occurredDate: '2026-12-11', occurredTime: '07:15', timeZone: 'Australia/Sydney',
  whenChoice: 'now', timeApproximate: false, location: 'Bathroom', cause: 'Slipped', injury: 'none', neededHelp: false, notes: '',
};

describe('000 reminder', () => {
  it('shows for any injury', () => {
    for (const injury of ['bruise', 'cut', 'saw_doctor', 'hospital'] as const) expect(showEmergencyHint({ ...base, injury })).toBe(true);
  });
  it('shows when she needed help to get up, even if not hurt', () => {
    expect(showEmergencyHint({ ...base, injury: 'none', neededHelp: true })).toBe(true);
  });
  it('does not show when not hurt and got up alone, or skipped', () => {
    expect(showEmergencyHint(base)).toBe(false);
    expect(showEmergencyHint({ ...base, injury: null, neededHelp: null })).toBe(false);
  });
  it('never shows for a near miss', () => {
    expect(showEmergencyHint({ ...base, kind: 'near_miss', injury: 'cut', neededHelp: true })).toBe(false);
  });
});

describe('normaliseInput', () => {
  it('drops fall-only answers from near misses and trims notes', () => {
    const n = normaliseInput({ ...base, kind: 'near_miss', injury: 'cut', neededHelp: true, notes: '  held the bench \n', location: '' });
    expect(n.injury).toBeNull();
    expect(n.neededHelp).toBeNull();
    expect(n.notes).toBe('held the bench');
    expect(n.location).toBeNull();
  });
});
