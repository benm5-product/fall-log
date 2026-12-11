import { expect, test } from '@playwright/test';

// Playwright's WebKit can't run service workers, so this runs in Chromium (the phone's Safari does support them).
test.skip(({ browserName }) => browserName !== 'chromium', 'service workers are tested in Chromium');

test('after one visit, the whole app works with no signal: record a fall and make the PDF', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    // Wait until every file is saved.
    while (reg.active?.state !== 'activated') await new Promise((r) => setTimeout(r, 50));
  });
  await page.reload(); // now controlled by the service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();
  // The bundled font is used, not a fallback.
  await expect.poll(() => page.evaluate(() => document.fonts.check('bold 20px "Atkinson Hyperlegible"'))).toBe(true);

  await page.getByRole('button', { name: /I had a fall/ }).click();
  await page.getByRole('button', { name: 'Just now' }).click();
  await page.getByRole('button', { name: 'Kitchen' }).click();
  await page.getByRole('button', { name: 'Tripped' }).click();
  await page.getByRole('button', { name: 'Not hurt' }).click();
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to start' }).click();

  await page.getByRole('button', { name: /Send my log/ }).click();
  const btn = page.getByRole('button', { name: /Save the report \(PDF\)/ });
  await expect(btn).toBeEnabled({ timeout: 15000 });
  const [download] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
});

test('Home Screen settings: manifest and icons are served', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(new URL(href!, page.url()).href)).json();
  expect(manifest).toMatchObject({ name: 'Fall log', display: 'standalone', start_url: './', scope: './' });
  for (const icon of manifest.icons) {
    const res = await request.get(new URL(icon.src, new URL(href!, page.url())).href);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  }
  const apple = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  expect((await request.get(new URL(apple!, page.url()).href)).status()).toBe(200);
});
