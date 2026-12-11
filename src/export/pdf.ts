import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, type PDFFont, type PDFPage, rgb, type RGB } from 'pdf-lib';
import { type DateStr, formatDateShort, formatTime } from '../core/dates';
import type { Entry } from '../core/entry';
import { INJURY_LABEL, KIND_LABEL, helpLabel } from '../core/entry';
import { chronological } from '../core/csv';
import type { DateRange } from '../core/range';
import { type Breakdown, type Report, buildReport, periodText } from '../core/report';

/**
 * The NDIS / GP / OT report as a PDF (A4, portrait): who and when, totals,
 * a chart of falls per week or month, breakdowns by cause, place and injury,
 * then every entry in a table.
 */

export interface PdfFonts {
  regular: Uint8Array;
  bold: Uint8Array;
}

export interface PdfInput {
  entries: Entry[]; // already limited to the range
  range: DateRange;
  name: string;
  generatedOn: DateStr;
  fonts: PdfFonts;
}

const A4 = { w: 595.28, h: 841.89 };
const M = 42; // page margin
const FOOT = 28; // space kept for the footer
const C = {
  ink: rgb(0.11, 0.145, 0.16),
  soft: rgb(0.33, 0.37, 0.39),
  line: rgb(0.82, 0.8, 0.76),
  faint: rgb(0.96, 0.95, 0.93),
  fall: rgb(0.784, 0.251, 0.165), // #c8402a
  near: rgb(0.851, 0.6, 0.169), // amber, lighter so stacked bars read clearly
  white: rgb(1, 1, 1),
};

export const REPORT_TITLE = 'Falls and near misses report';

export async function buildPdf({ entries, range, name, generatedOn, fonts }: PdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fonts.regular, { subset: true });
  const bold = await doc.embedFont(fonts.bold, { subset: true });
  const known = new Set(regular.getCharacterSet());

  // Characters the font can't draw (e.g. emoji in notes) become '?', so the report always builds.
  const clean = (s: string) =>
    Array.from(s.replace(/\r\n?/g, '\n').replace(/\t/g, ' '))
      .map((ch) => (ch === '\n' || known.has(ch.codePointAt(0)!) ? ch : '?'))
      .join('');

  const list = chronological(entries);
  const report = buildReport(list, range);
  const title = name ? `${REPORT_TITLE} for ${name}` : REPORT_TITLE;

  doc.setTitle(title);
  doc.setSubject(`Falls and near misses, ${periodText(report)}`);
  if (name) doc.setAuthor(name);
  doc.setCreator('Fall log');
  doc.setProducer('Fall log');
  doc.setLanguage('en-AU');

  let page: PDFPage = doc.addPage([A4.w, A4.h]);
  let y = A4.h - M;
  const width = A4.w - 2 * M;

  const text = (s: string, x: number, yy: number, size: number, font: PDFFont = regular, color: RGB = C.ink) =>
    page.drawText(clean(s), { x, y: yy, size, font, color });

  function wrap(s: string, font: PDFFont, size: number, max: number): string[] {
    const out: string[] = [];
    for (const para of clean(s).split('\n')) {
      let line = '';
      for (const word of para.split(/ +/)) {
        const tryLine = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(tryLine, size) <= max) {
          line = tryLine;
          continue;
        }
        if (line) out.push(line);
        // A single word longer than the column is broken up.
        let w = word;
        while (font.widthOfTextAtSize(w, size) > max && w.length > 1) {
          let i = w.length - 1;
          while (i > 1 && font.widthOfTextAtSize(w.slice(0, i), size) > max) i--;
          out.push(w.slice(0, i));
          w = w.slice(i);
        }
        line = w;
      }
      out.push(line);
    }
    return out;
  }

  function newPage() {
    page = doc.addPage([A4.w, A4.h]);
    y = A4.h - M;
  }
  function need(h: number) {
    if (y - h < M + FOOT) newPage();
  }
  function heading(s: string, size = 14) {
    need(size + 60);
    y -= size + 6;
    text(s, M, y, size, bold);
    y -= 10;
  }
  function para(s: string, size = 10.5, color: RGB = C.ink, font: PDFFont = regular) {
    for (const line of wrap(s, font, size, width)) {
      need(size * 1.4);
      y -= size * 1.4;
      text(line, M, y, size, font, color);
    }
  }

  interface Col { title: string; width: number; align?: 'left' | 'right' }
  function table(cols: Col[], rows: string[][], size = 9, firstBold = false) {
    const pad = 4;
    const lh = size * 1.3;
    const drawHeader = () => {
      const hh = lh + pad * 2;
      need(hh + lh + pad * 2);
      page.drawRectangle({ x: M, y: y - hh, width, height: hh, color: C.ink });
      let x = M;
      for (const c of cols) {
        const tw = bold.widthOfTextAtSize(clean(c.title), size);
        text(c.title, c.align === 'right' ? x + c.width - pad - tw : x + pad, y - pad - size, size, bold, C.white);
        x += c.width;
      }
      y -= hh;
    };
    drawHeader();
    rows.forEach((r, ri) => {
      const cells = r.map((v, i) => wrap(v || '', i === 0 && firstBold ? bold : regular, size, cols[i].width - pad * 2));
      const rh = Math.max(...cells.map((l) => l.length)) * lh + pad * 2;
      if (y - rh < M + FOOT) {
        newPage();
        drawHeader();
      }
      if (ri % 2 === 1) page.drawRectangle({ x: M, y: y - rh, width, height: rh, color: C.faint });
      let x = M;
      cells.forEach((lines, i) => {
        const c = cols[i];
        const font = i === 0 && firstBold ? bold : regular;
        lines.forEach((ln, li) => {
          const tw = font.widthOfTextAtSize(ln, size);
          page.drawText(ln, { x: c.align === 'right' ? x + c.width - pad - tw : x + pad, y: y - pad - size - li * lh + 1, size, font, color: C.ink });
        });
        x += c.width;
      });
      y -= rh;
      page.drawLine({ start: { x: M, y }, end: { x: M + width, y }, thickness: 0.5, color: C.line });
    });
    y -= 6;
  }

  // ---- Who and when ----
  y -= 22;
  text(REPORT_TITLE, M, y, 22, bold);
  y -= 8;
  const facts: [string, string][] = [
    ...(name ? ([['Name', name]] as [string, string][]) : []),
    ['Period', periodText(report)],
    ['Report made', formatDateShort(generatedOn)],
  ];
  for (const [k, v] of facts) {
    y -= 17;
    text(`${k}:`, M, y, 11.5, bold);
    text(v, M + 92, y, 11.5);
  }
  y -= 6;
  para(
    `Each entry was recorded ${name ? `by ${name}` : 'by the person'} (or someone helping) in the Fall log app, usually soon after it happened. ` +
      'A near miss is when they nearly fell but did not. Times are Sydney time; "about" means the time is approximate.',
    9.5,
    C.soft,
  );

  // ---- Totals ----
  heading('Summary');
  const boxes: [string, number][] = [
    ['Falls', report.totals.falls],
    ['Near misses', report.totals.near],
    ['Falls with an injury', report.totals.injured],
    ['Needed help to get up', report.totals.neededHelp],
    ['Saw a doctor or went to hospital', report.totals.medical],
  ];
  const gap = 8;
  const bw = (width - gap * (boxes.length - 1)) / boxes.length;
  const bh = 66;
  need(bh + 10);
  boxes.forEach(([label, n], i) => {
    const x = M + i * (bw + gap);
    page.drawRectangle({ x, y: y - bh, width: bw, height: bh, borderColor: C.line, borderWidth: 1, color: i === 0 ? rgb(0.99, 0.91, 0.89) : C.white });
    text(String(n), x + 8, y - 30, 24, bold, i === 0 ? C.fall : C.ink);
    wrap(label, regular, 8.5, bw - 14).forEach((ln, li) => text(ln, x + 8, y - 44 - li * 10, 8.5, regular, C.soft));
  });
  y -= bh + 4;
  para(
    `On average ${report.fallsPerWeek} ${report.fallsPerWeek === 1 ? 'fall' : 'falls'} per week over ${report.days} ${report.days === 1 ? 'day' : 'days'}` +
      (report.totals.falls ? `, or about one fall every ${Math.max(1, Math.round(report.days / report.totals.falls))} ${Math.round(report.days / report.totals.falls) === 1 ? 'day' : 'days'}.` : '.'),
    10.5,
  );

  // ---- Chart ----
  heading(report.period === 'week' ? 'Falls and near misses each week' : 'Falls and near misses each month');
  drawChart(report);

  // ---- Breakdowns ----
  const bdCols = (first: string): Col[] => [
    { title: first, width: width - 3 * 80 },
    { title: 'Falls', width: 80, align: 'right' },
    { title: 'Near misses', width: 80, align: 'right' },
    { title: 'Total', width: 80, align: 'right' },
  ];
  const bdRows = (b: Breakdown[]) => b.map((r) => [r.label, String(r.falls), String(r.near), String(r.total)]);
  heading('What happened');
  if (report.byCause.length) table(bdCols('What happened'), bdRows(report.byCause), 9.5, true);
  else para('Nothing recorded.', 10, C.soft);
  heading('Where');
  if (report.byLocation.length) table(bdCols('Where'), bdRows(report.byLocation), 9.5, true);
  else para('Nothing recorded.', 10, C.soft);

  heading('Injuries from falls');
  if (report.totals.falls) {
    table(
      [{ title: 'Injury', width: width - 80 }, { title: 'Falls', width: 80, align: 'right' }],
      report.injuries.filter((i) => i.count > 0 || i.injury !== null).map((i) => [i.label, String(i.count)]),
      9.5,
      true,
    );
    heading('Needed help to get up after a fall', 12);
    table(
      [{ title: 'Needed help to get up', width: width - 80 }, { title: 'Falls', width: 80, align: 'right' }],
      [['Yes', String(report.help.yes)], ['No', String(report.help.no)], ...(report.help.notRecorded ? [['Not recorded', String(report.help.notRecorded)]] : [])],
      9.5,
      true,
    );
  } else {
    para('No falls in this period.', 10, C.soft);
  }

  // ---- Every entry ----
  newPage();
  heading(`All entries (${list.length})`);
  if (list.length) {
    const cols: Col[] = [
      { title: 'Date', width: 56 },
      { title: 'Time', width: 50 },
      { title: 'Type', width: 44 },
      { title: 'Where', width: 62 },
      { title: 'What happened', width: 70 },
      { title: 'Injury', width: 64 },
      { title: 'Help up', width: 40 },
      { title: 'Notes', width: width - 386 },
    ];
    table(
      cols,
      list.map((e) => [
        formatDateShort(e.occurredDate),
        (e.timeApproximate ? 'about ' : '') + formatTime(e.occurredTime),
        KIND_LABEL[e.kind],
        e.location ?? '',
        e.cause ?? '',
        e.kind === 'fall' && e.injury ? INJURY_LABEL[e.injury] : '',
        e.kind === 'fall' ? helpLabel(e.neededHelp) : '',
        e.notes,
      ]),
      8.5,
    );
  } else {
    para('Nothing was recorded in this period.', 10.5, C.soft);
  }

  // ---- Footer on every page ----
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const left = clean(`${title} · ${periodText(report)}`);
    const right = `Page ${i + 1} of ${pages.length}`;
    p.drawLine({ start: { x: M, y: M + 12 }, end: { x: A4.w - M, y: M + 12 }, thickness: 0.5, color: C.line });
    p.drawText(left, { x: M, y: M, size: 8, font: regular, color: C.soft });
    p.drawText(right, { x: A4.w - M - regular.widthOfTextAtSize(right, 8), y: M, size: 8, font: regular, color: C.soft });
  });

  return doc.save();

  function drawChart(r: Report) {
    const h = 180;
    const labelSpace = 34;
    need(h + labelSpace + 30);
    const top = y - 6;
    const axisX = M + 26;
    const plotW = width - 30;
    const plotBottom = top - h;
    const max = Math.max(1, ...r.buckets.map((b) => b.falls + b.near));
    const step = max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : Math.ceil(max / 5 / 5) * 5;
    const yMax = Math.ceil(max / step) * step;
    const scale = h / yMax;

    for (let v = 0; v <= yMax; v += step) {
      const yy = plotBottom + v * scale;
      page.drawLine({ start: { x: axisX, y: yy }, end: { x: axisX + plotW, y: yy }, thickness: v === 0 ? 1 : 0.4, color: v === 0 ? C.ink : C.line });
      const s = String(v);
      text(s, axisX - 6 - regular.widthOfTextAtSize(s, 8), yy - 3, 8, regular, C.soft);
    }

    const n = r.buckets.length;
    const slot = plotW / n;
    const barW = Math.min(36, slot * 0.7);
    const every = Math.ceil(n / Math.max(1, Math.floor(plotW / 48))); // label spacing so labels never overlap
    r.buckets.forEach((b, i) => {
      const x = axisX + i * slot + (slot - barW) / 2;
      const fh = b.falls * scale;
      const nh = b.near * scale;
      if (fh) page.drawRectangle({ x, y: plotBottom, width: barW, height: fh, color: C.fall });
      if (nh) page.drawRectangle({ x, y: plotBottom + fh, width: barW, height: nh, color: C.near, borderColor: C.white, borderWidth: fh ? 0.5 : 0 });
      const total = b.falls + b.near;
      if (total && barW >= 9) {
        const s = String(b.falls) + (b.near ? `+${b.near}` : '');
        const sz = barW >= 18 ? 8 : 6.5;
        const tw = bold.widthOfTextAtSize(s, sz);
        text(s, x + barW / 2 - tw / 2, plotBottom + fh + nh + 3, sz, bold);
      }
      if (i % every === 0) {
        const tw = regular.widthOfTextAtSize(b.label, 7.5);
        text(b.label, axisX + i * slot + slot / 2 - tw / 2, plotBottom - 12, 7.5, regular, C.soft);
      }
    });

    // Legend
    const ly = plotBottom - labelSpace + 4;
    page.drawRectangle({ x: axisX, y: ly, width: 10, height: 10, color: C.fall });
    text('Falls', axisX + 15, ly + 1.5, 9);
    page.drawRectangle({ x: axisX + 60, y: ly, width: 10, height: 10, color: C.near });
    text('Near misses', axisX + 75, ly + 1.5, 9);
    text('Numbers above bars: falls + near misses', axisX + 150, ly + 1.5, 8, regular, C.soft);
    y = ly - 10;
  }
}

/** Loads the bundled fonts (cached for offline use with the rest of the app). */
export async function loadFonts(): Promise<PdfFonts> {
  const [{ default: regularUrl }, { default: boldUrl }] = await Promise.all([
    import('./fonts/AtkinsonHyperlegible-Regular.ttf?url'),
    import('./fonts/AtkinsonHyperlegible-Bold.ttf?url'),
  ]);
  const get = async (u: string) => new Uint8Array(await (await fetch(u)).arrayBuffer());
  const [regular, bold] = await Promise.all([get(regularUrl), get(boldUrl)]);
  return { regular, bold };
}
