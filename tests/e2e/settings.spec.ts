import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

const SYDNEY_9AM = new Date('2026-12-10T22:05:00Z'); // Fri 11 Dec 2026, 9:05 am Sydney

async function record(page: Page, tile: RegExp, answers: string[]) {
  await page.getByRole('button', { name: tile }).click();
  await page.getByRole('button', { name: 'Just now' }).click();
  for (const a of answers) await page.getByRole('button', { name: a, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Anything else?' })).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Back to start' }).click();
}

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(SYDNEY_9AM);
  await page.goto('./');
});

test('name and text size are saved and used', async ({ page }) => {
  await openSettings(page);
  await page.getByLabel('Your name (shown on the report and the start screen)').fill('Margaret');
  await page.getByRole('button', { name: 'Extra large' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'xlarge');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hello, Margaret' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'xlarge');
  await openSettings(page);
  await expect(page.getByRole('button', { name: 'Extra large' })).toHaveAttribute('aria-pressed', 'true');
});

test('edit the places list and see it in the questions', async ({ page }) => {
  await openSettings(page);
  const places = page.locator('section[aria-labelledby="where-h"]');
  await places.getByLabel('Add a place').fill('Garden shed');
  await places.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(places.getByText('Added “Garden shed”.')).toBeVisible();
  // Duplicates are refused kindly.
  await places.getByLabel('Add a place').fill('garden shed');
  await places.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(places.getByRole('alert')).toBeVisible();
  await places.getByLabel('Add a place').fill('');

  await places.getByRole('button', { name: 'Remove Kitchen' }).click();
  await expect(places.getByRole('button', { name: 'Undo' })).toBeVisible();
  await places.getByRole('button', { name: 'Move Garden shed up' }).click();
  await expect(places.locator('.item').last()).not.toHaveText('Garden shed');

  await page.getByRole('button', { name: '‹ Back' }).click();
  await page.getByRole('button', { name: /I had a fall/ }).click();
  await page.getByRole('button', { name: 'Just now' }).click();
  await expect(page.getByRole('heading', { name: 'Where were you?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Garden shed', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kitchen', exact: true })).toHaveCount(0);

  // Undo and "Use the usual list" put things back.
  await page.goBack(); // to “When did it happen?”
  await page.goBack(); // to the start
  await openSettings(page);
  await places.getByRole('button', { name: 'Use the usual list' }).click();
  await expect(places.getByRole('button', { name: 'Remove Kitchen' })).toBeVisible();
  await expect(places.getByText('Garden shed')).toHaveCount(0);
});

test('save a backup, delete everything, restore it', async ({ page }, info) => {
  await record(page, /I had a fall/, ['Bathroom', 'Slipped', 'Bruise or sore', 'Yes']);
  await record(page, /Nearly fell/, ['Kitchen', 'Felt dizzy']);
  await openSettings(page);
  await page.getByLabel('Your name (shown on the report and the start screen)').fill('Margaret');

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Save a backup/ }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('fall-log-backup-2026-12-11.json');
  const path = info.outputPath('backup.json');
  await file.saveAs(path);
  const backup = JSON.parse(await readFile(path, 'utf8'));
  expect(backup.app).toBe('fall-log');
  expect(backup.version).toBe(1);
  expect(backup.entries).toHaveLength(2);
  expect(backup.settings.find((s: { key: string }) => s.key === 'name').value).toBe('Margaret');

  // Delete all (two taps, with Undo), then delete again for real.
  await page.getByRole('button', { name: 'Delete all entries…' }).click();
  await expect(page.getByText('Delete all 2 entries?')).toBeVisible();
  await page.getByRole('button', { name: 'Tap again to delete all 2' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Delete all entries…' }).click();
  await page.getByRole('button', { name: 'Tap again to delete all 2' }).click();
  await expect(page.getByRole('button', { name: 'Delete all entries…' })).toBeDisabled();

  // Restoring brings back the deleted entries only if the backup is newer: here the deletes are
  // newer, so a plain restore keeps them deleted. Use a fresh phone instead.
  await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('fall-log'); q.onsuccess = q.onerror = q.onblocked = () => r(null); }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hello' })).toBeVisible();
  await openSettings(page);
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByRole('heading', { name: 'Restore this backup?' })).toBeVisible();
  await expect(page.getByText('It has 2 entries, saved on 11/12/2026.')).toBeVisible();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByText('Restored. 2 added, 0 updated.')).toBeVisible();
  await expect(page.getByLabel('Your name (shown on the report and the start screen)')).toHaveValue('Margaret');

  // Restoring the same file again changes nothing.
  await page.locator('input[type=file]').setInputFiles(path);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByText('Everything in the backup was already on this phone.')).toBeVisible();

  await page.getByRole('button', { name: '‹ Back' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Margaret' })).toBeVisible();
  await expect(page.locator('.stat').first()).toContainText('1 fall');
});

test('a file that is not a backup is refused kindly', async ({ page }, info) => {
  const path = info.outputPath('notes.json');
  await writeFile(path, '{"hello":"world"}');
  await openSettings(page);
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.locator('.msg.bad')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Restore this backup?' })).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  for (const size of ['Large', 'Extra large'] as const) {
    test(`settings: buttons 72px+, no sideways scrolling (${scheme}, ${size})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await record(page, /Nearly fell/, ['Kitchen', 'Felt dizzy']);
      await openSettings(page);
      await page.getByRole('button', { name: size, exact: true }).click();
      await page.getByRole('button', { name: 'Delete all entries…' }).click();
      const r = await page.evaluate(() => ({
        small: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 72).map((b) => b.textContent),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      expect(r.small).toEqual([]);
      expect(r.overflow).toBe(false);
      await page.screenshot({ path: `test-results/settings-${scheme}-${size.replace(' ', '')}.png`, fullPage: true });
    });
  }
}
