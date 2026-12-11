import { expect, test, type Page } from '@playwright/test';

async function recordFall(page: Page) {
  await page.getByRole('button', { name: /I had a fall/ }).click();
  await page.getByRole('button', { name: 'Just now' }).click();
  await page.getByRole('button', { name: 'Bedroom' }).click();
  await page.getByRole('button', { name: 'Tripped' }).click();
  await page.getByRole('button', { name: 'Not hurt' }).click();
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Anything else?' })).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to start' }).click();
  await expect(page.getByRole('heading', { name: 'Hello' })).toBeVisible();
}

async function recordNearMissNoInjuryQuestions(page: Page) {
  await page.getByRole('button', { name: /Nearly fell/ }).click();
  await expect(page.getByText('Recording a near miss')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Question 1 of 4' })).toBeVisible();
  await page.getByRole('button', { name: 'Just now' }).click();
  await page.getByRole('button', { name: 'Kitchen' }).click();
  await page.getByRole('button', { name: 'Felt dizzy' }).click();
  await expect(page.getByRole('heading', { name: 'Anything else?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Were you hurt?' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.summary')).toContainText('Near miss');
  await page.getByRole('button', { name: 'Back to start' }).click();
  await expect(page.getByRole('heading', { name: 'Hello' })).toBeVisible();
}

test('a near miss straight after a fall asks no injury questions', async ({ page }) => {
  await page.goto('./');
  await recordFall(page);
  await recordNearMissNoInjuryQuestions(page);
  await expect(page.locator('.stat').first()).toContainText('1 fall');
  await expect(page.locator('.stat').nth(1)).toContainText('1 near miss');
});

test('counts are still there after closing and reopening the app', async ({ context }) => {
  const page = await context.newPage();
  await page.goto('./');
  await recordFall(page);
  await recordNearMissNoInjuryQuestions(page);
  await page.close();

  const again = await context.newPage();
  await again.goto('./');
  await expect(again.locator('.stat').first()).toContainText('1 fall in the last 30 days');
  await expect(again.locator('.stat').nth(1)).toContainText('1 near miss in the last 30 days');
});
