import { expect, test, type Page } from '@playwright/test';

const SYDNEY_9AM = new Date('2026-12-10T22:05:00Z'); // Fri 11 Dec 2026, 9:05 am Sydney

async function record(page: Page, tile: RegExp, answers: string[]) {
  await page.getByRole('button', { name: tile }).click();
  await page.getByRole('button', { name: 'Just now' }).click();
  for (const a of answers) await page.getByRole('button', { name: a, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Anything else?' })).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Back to start' }).click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(SYDNEY_9AM);
  await page.goto('./');
  await record(page, /I had a fall/, ['Bathroom', 'Slipped', 'Bruise or sore', 'Yes']);
  await record(page, /Nearly fell/, ['Kitchen', 'Felt dizzy']);
  await page.getByRole('button', { name: /My log/ }).click();
  await expect(page.getByRole('heading', { name: 'My log' })).toBeFocused();
});

test('shows entries with counts and filters', async ({ page }) => {
  await expect(page.getByText('1 fall and 1 near miss recorded.')).toBeVisible();
  const items = page.locator('.entry');
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText('Fri 11 Dec 2026 · 9:05 am');
  await expect(page.locator('.entry', { hasText: 'Bathroom' })).toContainText('Bruise or sore · needed help to get up');

  await page.getByRole('button', { name: 'Falls', exact: true }).click();
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Bathroom');
  await page.getByRole('button', { name: 'Near misses' }).click();
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Kitchen');
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(items).toHaveCount(2);
});

test('change an entry, including from fall to near miss', async ({ page }) => {
  await page.locator('.entry', { hasText: 'Bathroom' }).getByRole('button', { name: 'Change' }).click();
  await expect(page.getByRole('heading', { name: 'Was it a fall or a near miss?' })).toBeFocused();
  await expect(page.getByText('Changing a fall')).toBeVisible();
  await expect(page.getByRole('button', { name: 'A fall' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Next' }).click();

  // When: the saved date and time are filled in.
  await expect(page.getByLabel('Day')).toHaveValue('2026-12-11');
  await expect(page.getByLabel('About what time?')).toHaveValue('09:05');
  await page.getByLabel('About what time?').fill('07:30');
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByRole('button', { name: 'Bathroom' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Toilet' }).click();
  await expect(page.getByRole('heading', { name: 'What happened?' })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click(); // keep "Slipped"
  await page.getByRole('button', { name: 'Next' }).click(); // keep injury
  await page.getByRole('button', { name: 'Next' }).click(); // keep help
  await page.getByRole('textbox', { name: 'Notes' }).fill('Bath mat moved');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByText('Changes saved.')).toBeVisible();
  const changed = page.locator('.entry', { hasText: 'Toilet' });
  await expect(changed).toContainText('Fri 11 Dec 2026 · 7:30 am');
  await expect(changed).toContainText('Bath mat moved');
  await expect(page.locator('.entry')).toHaveCount(2);

  // Now make the near miss a fall... and the fall a near miss: injury answers drop off.
  await changed.getByRole('button', { name: 'Change' }).click();
  await page.getByRole('button', { name: 'A near miss' }).click();
  await expect(page.getByText('Changing a near miss')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Question 2 of 5' })).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('0 falls and 2 near misses recorded.')).toBeVisible();
  await expect(page.locator('.entry', { hasText: 'Toilet' })).not.toContainText('Bruise');
});

test('Back while changing returns to the log without saving', async ({ page }) => {
  await page.locator('.entry', { hasText: 'Kitchen' }).getByRole('button', { name: 'Change' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Was it a fall or a near miss?' })).toBeVisible();
  await page.getByRole('button', { name: '‹ Back' }).click();
  await expect(page.getByRole('heading', { name: 'My log' })).toBeVisible();
  await expect(page.locator('.entry')).toHaveCount(2);
});

test('two-tap delete: Cancel keeps it, no time limit, Undo brings it back', async ({ page }) => {
  const kitchen = page.locator('.entry', { hasText: 'Kitchen' });
  await kitchen.getByRole('button', { name: 'Delete' }).click();
  await kitchen.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.entry')).toHaveCount(2);

  await kitchen.getByRole('button', { name: 'Delete' }).click();
  await page.waitForTimeout(5000); // the prototype reset after 4 seconds; this must not
  await kitchen.getByRole('button', { name: 'Tap again to delete' }).click();
  await expect(page.locator('.entry')).toHaveCount(1);
  await expect(page.getByText('Near miss on Fri 11 Dec 2026 deleted.')).toBeVisible();
  await expect(page.getByText('1 fall and 0 near misses recorded.')).toBeVisible();

  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.entry')).toHaveCount(2);
  await expect(page.getByText('The entry is back.')).toBeVisible();
});

test('a deleted entry stays deleted after reopening, and Home counts drop', async ({ page }) => {
  const kitchen = page.locator('.entry', { hasText: 'Kitchen' });
  await kitchen.getByRole('button', { name: 'Delete' }).click();
  await kitchen.getByRole('button', { name: 'Tap again to delete' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.stat').nth(1)).toContainText('0 near misses');
  await expect(page.locator('.stat').first()).toContainText('1 fall');
});

test('delete all entries, then undo', async ({ page }) => {
  await page.getByRole('button', { name: 'Delete all entries…' }).click();
  await expect(page.getByText('Delete all 2 entries?')).toBeVisible();
  await page.getByRole('button', { name: 'Tap again to delete all 2' }).click();
  await expect(page.getByText('Nothing here yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.entry')).toHaveCount(2);

  await page.getByRole('button', { name: 'Delete all entries…' }).click();
  await page.getByRole('button', { name: 'Tap again to delete all 2' }).click();
  await page.getByRole('button', { name: '‹ Back' }).click();
  await expect(page.locator('.stat').first()).toContainText('0 falls');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`log: buttons 72px+, no sideways scrolling (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.locator('.entry').first().getByRole('button', { name: 'Delete' }).click();
    const r = await page.evaluate(() => ({
      small: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 72).map((b) => b.textContent),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
    expect(r.small).toEqual([]);
    expect(r.overflow).toBe(false);
    await page.screenshot({ path: `test-results/log-${scheme}.png`, fullPage: true });
  });
}
