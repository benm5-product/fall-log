import { describe, expect, it } from 'vitest';
import type { Entry } from './entry';
import { CSV_COLUMNS, csvCell, toCsv } from './csv';
import { inRange, monthsBack, resolveRange } from './range';
import { mailBody, toText } from './text';

const e = (o: Partial<Entry>): Entry => ({
  id: Math.random().toString(36), kind: 'fall', occurredDate: '2026-12-11', occurredTime: '07:15', timeZone: 'Australia/Sydney',
  whenChoice: 'now', timeApproximate: false, location: 'Bathroom', cause: 'Slipped', injury: 'bruise', neededHelp: true, notes: '',
  createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z', deletedAt: null, deviceId: 'd', dirty: 1, ...o,
});

describe('CSV escaping', () => {
  it('leaves plain text alone', () => expect(csvCell('Lounge room')).toBe('Lounge room'));
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Wet floor, new shoes')).toBe('"Wet floor, new shoes"');
    expect(csvCell('She said "ouch"')).toBe('"She said ""ouch"""');
    expect(csvCell('line one\nline two')).toBe('"line one\nline two"');
    expect(csvCell('a\r\nb')).toBe('"a\r\nb"');
  });
  it('keeps edge spaces by quoting', () => expect(csvCell(' x')).toBe('" x"'));
  it('stops spreadsheets running text as a formula', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+61 400')).toBe("'+61 400");
    expect(csvCell('-dizzy')).toBe("'-dizzy");
    expect(csvCell('@home')).toBe("'@home");
  });
  it('handles empty and missing values', () => {
    expect(csvCell('')).toBe('');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });
  it('keeps accented names', () => expect(csvCell('Zoë’s place')).toBe('Zoë’s place'));
});

describe('CSV file', () => {
  it('has the agreed columns, Australian dates, oldest first', () => {
    const csv = toCsv([
      e({ occurredDate: '2026-12-11', occurredTime: '07:15', notes: 'Wet floor, after shower' }),
      e({ kind: 'near_miss', occurredDate: '2026-12-02', occurredTime: '15:40', location: 'Kitchen', cause: 'Felt dizzy', injury: null, neededHelp: null }),
    ]);
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines[0]).toBe('Date,Time,Type,Where,What happened,Injury,Needed help to get up,Notes');
    expect(lines[1]).toBe('02/12/2026,3:40 pm,Near miss,Kitchen,Felt dizzy,,,');
    expect(lines[2]).toBe('11/12/2026,7:15 am,Fall,Bathroom,Slipped,Bruise or sore,Yes,"Wet floor, after shower"');
    expect(lines[3]).toBe('');
  });
  it('a near miss never shows injury answers, even if old data has them', () => {
    const csv = toCsv([e({ kind: 'near_miss', injury: 'cut', neededHelp: true })]);
    expect(csv).toContain('Near miss,Bathroom,Slipped,,,');
  });
  it('skipped answers are blank, "No" help is written', () => {
    const csv = toCsv([e({ location: null, cause: null, injury: null, neededHelp: false })]);
    expect(csv).toContain('Fall,,,,No,');
  });
  it('header only when empty', () => expect(toCsv([])).toBe('﻿' + CSV_COLUMNS.join(',') + '\r\n'));
});

describe('date ranges', () => {
  const today = '2026-12-11';
  it('last 30 days includes today', () => expect(resolveRange('30d', today, [])).toMatchObject({ from: '2026-11-12', to: today }));
  it('months are calendar months', () => {
    expect(resolveRange('3m', today, []).from).toBe('2026-09-12');
    expect(resolveRange('6m', today, []).from).toBe('2026-06-12');
    expect(monthsBack('2026-05-31', 3)).toBe('2026-03-01'); // 28 Feb + 1, not 3 Mar
    expect(monthsBack('2026-03-15', 3)).toBe('2025-12-16');
  });
  it('everything starts at the first entry', () => {
    expect(resolveRange('all', today, [{ occurredDate: '2026-02-03' }, { occurredDate: '2026-05-01' }]).from).toBe('2026-02-03');
    expect(resolveRange('all', today, []).from).toBe(today);
  });
  it('custom range', () => {
    expect(resolveRange('custom', today, [], { from: '2026-10-01', to: '2026-10-31' })).toEqual({ from: '2026-10-01', to: '2026-10-31', label: '01/10/2026 to 31/10/2026' });
  });
  it('inRange includes both end days', () => {
    const list = [{ occurredDate: '2026-09-30' }, { occurredDate: '2026-10-01' }, { occurredDate: '2026-10-31' }, { occurredDate: '2026-11-01' }];
    expect(inRange(list, { from: '2026-10-01', to: '2026-10-31' })).toHaveLength(2);
  });
});

describe('text version', () => {
  const range = { from: '2026-09-12', to: '2026-12-11', label: 'the last 3 months' };
  it('has a title, dates, totals and one line per entry, oldest first', () => {
    const t = toText([
      e({ notes: 'Wet floor' }),
      e({ kind: 'near_miss', occurredDate: '2026-12-02', occurredTime: '15:40', location: 'Kitchen', cause: 'Felt dizzy', timeApproximate: true }),
    ], range, 'Margaret');
    expect(t).toBe(
      'Falls and near misses log for Margaret\n12/09/2026 to 11/12/2026\n1 fall and 1 near miss\n\n' +
      'Wed 2 Dec 2026, about 3:40 pm – Near miss: Kitchen, Felt dizzy\n' +
      'Fri 11 Dec 2026, 7:15 am – Fall: Bathroom, Slipped, Bruise or sore, needed help to get up (Wet floor)',
    );
  });
  it('says so when nothing was recorded', () => expect(toText([], range, '')).toContain('Nothing was recorded in this period.'));
  it('shortens long email bodies at a line break', () => {
    const many = Array.from({ length: 80 }, (_, i) => e({ notes: `entry ${i}` }));
    const b = mailBody(many, range, '');
    expect(b.length).toBeLessThan(2000);
    expect(b).toContain('too long for an email link');
  });
});
