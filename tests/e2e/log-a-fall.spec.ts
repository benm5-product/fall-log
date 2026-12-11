import { expect, test } from '@playwright/test';

// Friday 11 December 2026, 9:05 am in Sydney (which is still Thursday in Los Angeles).
const SYDNEY_9AM = new Date('2026-12-10T22:05:00Z');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(SYDNEY_9AM);
  await page.goto('./');
});

test('log a fall from start to finish, and it is still there after reopening', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Hello' })).toBeVisible();
  await expect(page.getByText('Friday 11 December')).toBeVisible();
  await expect(page.locator('.stat').first()).toContainText('0');

  await page.getByRole('button', { name: /I had a fall/ }).click();
  await expect(page.getByRole('heading', { name: 'When did it happen?' })).toBeFocused();
  await page.getByRole('button', { name: 'Just now' }).click();

  await expect(page.getByRole('heading', { name: 'Where were you?' })).toBeVisible();
  // A quick double tap must not skip the next question.
  await page.getByRole('button', { name: 'Bathroom' }).dblclick();
  await expect(page.getByRole('heading', { name: 'What happened?' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Question 3 of 6' })).toBeVisible();
  await page.getByRole('button', { name: 'Slipped' }).click();

  await expect(page.getByRole('heading', { name: 'Were you hurt?' })).toBeVisible();
  await page.getByRole('button', { name: 'Bruise or sore' }).click();
  await expect(page.getByRole('heading', { name: 'Did you need help to get up?' })).toBeVisible();
  await page.getByRole('button', { name: 'Yes' }).click();

  await expect(page.getByRole('heading', { name: 'Anything else?' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Notes' }).fill('Wet floor after shower');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { name: 'Saved' })).toBeVisible();
  const summary = page.locator('.summary');
  await expect(summary).toContainText('Fall · Fri 11 Dec 2026, 9:05 am');
  await expect(summary).toContainText('Bathroom');
  await expect(summary).toContainText('Slipped');
  await expect(summary).toContainText('Bruise or sore');
  await expect(summary).toContainText('Needed help to get up');
  await expect(summary).toContainText('Wet floor after shower');
  await expect(page.getByText(/call 000/)).toBeVisible();

  await page.getByRole('button', { name: 'Back to start' }).click();
  await expect(page.locator('.stat').first()).toContainText('1');
  await expect(page.locator('.stat').first()).toContainText('1 fall in the last 30 days');

  await page.reload();
  await expect(page.locator('.stat').first()).toContainText('1 fall in the last 30 days');
});

test('near miss yesterday: skips questions, has no injury questions, no 000 reminder', async ({ page }) => {
  await page.getByRole('button', { name: /Nearly fell/ }).click();
  await page.getByRole('button', { name: 'Yesterday' }).click();
  await page.getByLabel('About what time?').fill('15:40');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Skip this question' }).click();
  await expect(page.getByRole('heading', { name: 'What happened?' })).toBeVisible();
  await page.getByRole('button', { name: 'Felt dizzy' }).click();
  await expect(page.getByRole('heading', { name: 'Anything else?' })).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.locator('.summary')).toContainText('Near miss · Thu 10 Dec 2026, 3:40 pm');
  await expect(page.getByText(/call 000/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to start' }).click();
  await expect(page.locator('.stat').nth(1)).toContainText('1 near miss');
});

test('cannot choose a time later today that has not happened yet', async ({ page }) => {
  await page.getByRole('button', { name: /I had a fall/ }).click();
  await page.getByRole('button', { name: 'Earlier today' }).click();
  await page.getByLabel('About what time?').fill('10:30');
  await expect(page.getByRole('alert')).toContainText("hasn't happened yet");
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
  await page.getByLabel('About what time?').fill('08:00');
  await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
});

test('Back steps through the questions, then returns home', async ({ page }) => {
  await page.getByRole('button', { name: /I had a fall/ }).click();
  await page.getByRole('button', { name: 'Just now' }).click();
  await page.getByRole('button', { name: 'Kitchen' }).click();
  await expect(page.getByRole('heading', { name: 'What happened?' })).toBeVisible();
  await page.goBack(); // phone back gesture / Android back button
  await expect(page.getByRole('heading', { name: 'Where were you?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kitchen' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '‹ Back' }).click();
  await page.getByRole('button', { name: '‹ Back' }).click();
  await expect(page.getByRole('heading', { name: 'Hello' })).toBeVisible();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`every button is at least 72px tall, nothing overflows (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    const check = async () => {
      const r = await page.evaluate(() => ({
        small: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 72).map((b) => b.textContent),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        font: parseFloat(getComputedStyle(document.body).fontSize),
      }));
      expect(r.small).toEqual([]);
      expect(r.overflow).toBe(false);
      expect(r.font).toBeGreaterThanOrEqual(20);
    };
    await check();
    await page.screenshot({ path: `test-results/home-${scheme}.png`, fullPage: true });
    await page.getByRole('button', { name: /I had a fall/ }).click();
    await page.getByRole('button', { name: 'Another day' }).click();
    await check();
    await page.screenshot({ path: `test-results/when-${scheme}.png`, fullPage: true });
  });
}
