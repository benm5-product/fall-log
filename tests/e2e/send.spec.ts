import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const SYDNEY_9AM = new Date('2026-12-10T22:05:00Z'); // Fri 11 Dec 2026, 9:05 am Sydney

async function record(page: Page, tile: RegExp, answers: string[], notes = '', when?: { day: string; time: string }) {
  await page.getByRole('button', { name: tile }).click();
  if (when) {
    await page.getByRole('button', { name: 'Another day' }).click();
    await page.getByLabel('Day').fill(when.day);
    await page.getByLabel('About what time?').fill(when.time);
    await page.getByRole('button', { name: 'Next' }).click();
  } else {
    await page.getByRole('button', { name: 'Just now' }).click();
  }
  for (const a of answers) await page.getByRole('button', { name: a, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Anything else?' })).toBeVisible();
  if (notes) await page.getByRole('textbox', { name: 'Notes' }).fill(notes);
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Back to start' }).click();
}

async function setUp(page: Page, opts: { share: boolean }) {
  // Capture what the app shares and copies instead of opening the real phone sheets.
  await page.addInitScript((share) => {
    const w = window as unknown as { __shared: unknown[]; __copied: string[] };
    w.__shared = [];
    w.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { w.__copied.push(t); } }, configurable: true });
    if (share) {
      Object.defineProperty(navigator, 'canShare', { value: (d: { files?: File[] }) => !!d.files, configurable: true });
      Object.defineProperty(navigator, 'share', {
        value: async (d: { files: File[]; title: string; text: string }) => {
          w.__shared.push({ title: d.title, text: d.text, files: await Promise.all(d.files.map(async (f) => ({ name: f.name, type: f.type, body: await f.text() }))) });
        },
        configurable: true,
      });
    } else {
      Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    }
  }, opts.share);
  await page.clock.setFixedTime(SYDNEY_9AM);
  await page.goto('./');
  await record(page, /I had a fall/, ['Bathroom', 'Slipped', 'Bruise or sore', 'Yes'], 'Wet floor, after shower');
  await record(page, /Nearly fell/, ['Kitchen', 'Felt dizzy'], '', { day: '2026-12-02', time: '15:40' });
  await record(page, /I had a fall/, ['Bedroom', 'Getting up', 'Not hurt', 'No'], '', { day: '2026-07-01', time: '22:05' });
  await page.getByRole('button', { name: /Send my log/ }).click();
  await expect(page.getByRole('heading', { name: 'Send my log' })).toBeFocused();
}

test('log a fall, then export the spreadsheet for the last 3 months', async ({ page }) => {
  await setUp(page, { share: true });
  await expect(page.getByRole('button', { name: 'Last 3 months' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('1 fall and 1 near miss from 12/09/2026 to 11/12/2026.')).toBeVisible();
  await expect(page.locator('.preview tbody tr')).toHaveCount(2);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Save as spreadsheet/ }).click()]);
  expect(download.suggestedFilename()).toBe('falls-log-2026-09-12-to-2026-12-11.csv');
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toBe(
    '﻿Date,Time,Type,Where,What happened,Injury,Needed help to get up,Notes\r\n' +
    '02/12/2026,3:40 pm,Near miss,Kitchen,Felt dizzy,,,\r\n' +
    '11/12/2026,9:05 am,Fall,Bathroom,Slipped,Bruise or sore,Yes,"Wet floor, after shower"\r\n',
  );
  await expect(page.getByRole('status')).toContainText('Saved falls-log-2026-09-12-to-2026-12-11.csv');
});

test('Everything includes older entries; Share attaches the spreadsheet', async ({ page }) => {
  await setUp(page, { share: true });
  await page.getByRole('button', { name: 'Everything' }).click();
  await expect(page.getByText('2 falls and 1 near miss from 01/07/2026 to 11/12/2026.')).toBeVisible();
  await page.getByRole('button', { name: /Share it/ }).click();
  await expect(page.getByRole('status')).toContainText('Sent');
  const shared = await page.evaluate(() => (window as unknown as { __shared: { title: string; text: string; files: { name: string; type: string; body: string }[] }[] }).__shared);
  expect(shared).toHaveLength(1);
  expect(shared[0].title).toBe('Falls and near misses log, 01/07/2026 to 11/12/2026');
  expect(shared[0].text).toContain('2 falls and 1 near miss');
  expect(shared[0].files.map((f) => [f.name, f.type])).toEqual([
    ['falls-log-2026-07-01-to-2026-12-11.pdf', 'application/pdf'],
    ['falls-log-2026-07-01-to-2026-12-11.csv', 'text/csv'],
  ]);
  expect(shared[0].files[0].body.startsWith('%PDF-')).toBe(true);
  expect(shared[0].files[1].body.split('\r\n')).toHaveLength(5);
});

test('without a share sheet: email link has the address and log written in; copy works', async ({ page }) => {
  await setUp(page, { share: false });
  await expect(page.getByRole('button', { name: /Share it/ })).toHaveCount(0);
  await page.getByLabel('Send to (email)').fill('coordinator@example.com');
  const href = await page.getByRole('link', { name: /Write an email/ }).getAttribute('href');
  expect(href).toMatch(/^mailto:coordinator%40example\.com\?subject=/);
  const body = decodeURIComponent(href!.split('&body=')[1]);
  expect(body).toContain('1 fall and 1 near miss');
  expect(body).toContain('Fri 11 Dec 2026, 9:05 am – Fall: Bathroom, Slipped, Bruise or sore, needed help to get up (Wet floor, after shower)');

  await page.getByRole('button', { name: /Copy the log/ }).click();
  await expect(page.getByRole('status')).toContainText('Copied');
  const copied = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied[0]);
  expect(copied.startsWith('Falls and near misses log\n12/09/2026 to 11/12/2026\n1 fall and 1 near miss')).toBe(true);

  // The email address is remembered.
  await page.getByRole('button', { name: '‹ Back' }).click();
  await page.getByRole('button', { name: /Send my log/ }).click();
  await expect(page.getByLabel('Send to (email)')).toHaveValue('coordinator@example.com');
});

test('save the PDF report with her name on it', async ({ page }) => {
  await setUp(page, { share: true });
  await page.getByLabel('Your name (shown on the report)').fill('Margaret');
  const btn = page.getByRole('button', { name: /Save the report \(PDF\)/ });
  await expect(btn).toBeEnabled({ timeout: 15000 });
  const [download] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  expect(download.suggestedFilename()).toBe('falls-log-2026-09-12-to-2026-12-11.pdf');
  const pdf = await readFile((await download.path())!);
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect((await PDFDocument.load(pdf)).getTitle()).toBe('Falls and near misses report for Margaret');
  // Her name is remembered and greets her on Home.
  await page.getByRole('button', { name: '‹ Back' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Margaret' })).toBeVisible();
});

test('choose your own dates', async ({ page }) => {
  await setUp(page, { share: true });
  await page.getByRole('button', { name: 'Choose dates' }).click();
  // Starts with the dates of the range that was chosen before.
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('2026-09-12');
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('2026-12-11');
  await page.getByLabel('From', { exact: true }).fill('');
  await expect(page.getByRole('alert')).toContainText('Please choose both dates.');
  await expect(page.getByRole('button', { name: /Save as spreadsheet/ })).toBeDisabled();
  await page.getByLabel('From', { exact: true }).fill('2026-12-05');
  await page.getByLabel('To', { exact: true }).fill('2026-12-01');
  await expect(page.getByRole('alert')).toContainText('before the second');
  await page.getByLabel('To', { exact: true }).fill('2026-12-11');
  await expect(page.getByText('1 fall and 0 near misses from 05/12/2026 to 11/12/2026.')).toBeVisible();
  await expect(page.locator('.preview tbody tr')).toHaveCount(1);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`send: buttons 72px+, no sideways scrolling (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await setUp(page, { share: true });
    await page.getByRole('button', { name: 'Choose dates' }).click();
    const r = await page.evaluate(() => ({
      small: [...document.querySelectorAll('button, a')].filter((b) => b.getBoundingClientRect().height < 72).map((b) => b.textContent),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
    expect(r.small).toEqual([]);
    expect(r.overflow).toBe(false);
    await page.screenshot({ path: `test-results/send-${scheme}.png`, fullPage: true });
  });
}
