import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { Entry } from '../core/entry';
import { addDays } from '../core/dates';
import { buildPdf } from './pdf';

const fonts = async () => ({
  regular: new Uint8Array(await readFile(new URL('./fonts/AtkinsonHyperlegible-Regular.ttf', import.meta.url))),
  bold: new Uint8Array(await readFile(new URL('./fonts/AtkinsonHyperlegible-Bold.ttf', import.meta.url))),
});

const e = (o: Partial<Entry>): Entry => ({
  id: Math.random().toString(36), kind: 'fall', occurredDate: '2026-12-11', occurredTime: '07:15', timeZone: 'Australia/Sydney',
  whenChoice: 'now', timeApproximate: false, location: 'Bathroom', cause: 'Slipped', injury: 'bruise', neededHelp: true, notes: '',
  createdAt: '', updatedAt: '', deletedAt: null, deviceId: 'd', dirty: 1, ...o,
});

const causes = ['Tripped', 'Slipped', 'Lost balance', 'Felt dizzy', 'Legs gave way', 'Getting up'];
const places = ['Bedroom', 'Bathroom', 'Kitchen', 'Lounge room', 'Outside'];
const injuries = ['none', 'bruise', 'cut', 'saw_doctor', 'hospital'] as const;

function many(n: number, to = '2026-12-11'): Entry[] {
  return Array.from({ length: n }, (_, i) =>
    e({
      kind: i % 3 === 2 ? 'near_miss' : 'fall',
      occurredDate: addDays(to, -((i * 37) % 88)),
      occurredTime: `${String(6 + (i % 15)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`,
      timeApproximate: i % 4 === 0,
      cause: causes[i % causes.length],
      location: places[i % places.length],
      injury: i % 3 === 2 ? null : injuries[i % injuries.length],
      neededHelp: i % 3 === 2 ? null : i % 2 === 0,
      notes: i % 5 === 0 ? 'Getting up to the toilet at night, felt light-headed, held the rail; neighbour Zoë helped 😊' : i % 7 === 0 ? 'x'.repeat(120) : '',
    }),
  );
}

const range = { from: '2026-09-12', to: '2026-12-11', label: 'the last 3 months' };

describe('PDF report', () => {
  it('builds a valid, titled PDF for a normal period', async () => {
    const bytes = await buildPdf({ entries: many(12), range, name: 'Margaret', generatedOn: '2026-12-11', fonts: await fonts() });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getTitle()).toBe('Falls and near misses report for Margaret');
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    if (process.env.PDF_OUT) {
      await mkdir(process.env.PDF_OUT, { recursive: true });
      await writeFile(`${process.env.PDF_OUT}/normal.pdf`, bytes);
    }
  });

  it('handles a long log over many pages, emoji and very long words', async () => {
    const bytes = await buildPdf({ entries: many(150), range, name: '', generatedOn: '2026-12-11', fonts: await fonts() });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(4);
    if (process.env.PDF_OUT) await writeFile(`${process.env.PDF_OUT}/long.pdf`, bytes);
  });

  it('builds for an empty period and a long monthly period', async () => {
    const f = await fonts();
    const empty = await buildPdf({ entries: [], range, name: 'Margaret', generatedOn: '2026-12-11', fonts: f });
    expect((await PDFDocument.load(empty)).getPageCount()).toBe(2);
    const year = await buildPdf({ entries: many(40), range: { from: '2025-01-01', to: '2026-12-11', label: 'everything recorded' }, name: 'Margaret', generatedOn: '2026-12-11', fonts: f });
    expect((await PDFDocument.load(year)).getPageCount()).toBeGreaterThanOrEqual(2);
    if (process.env.PDF_OUT) {
      await writeFile(`${process.env.PDF_OUT}/empty.pdf`, empty);
      await writeFile(`${process.env.PDF_OUT}/year.pdf`, year);
    }
  });
});
