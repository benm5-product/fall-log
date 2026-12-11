import { expect, test } from '@playwright/test';

// Pretend to be inside the Android app: Capacitor's bridge is simulated and every
// plugin call is recorded instead of going to Android.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown> & { __calls: unknown[] };
    w.__calls = [];
    w.androidBridge = { postMessage() {} };
    const methods = (names: string[]) => names.map((name) => ({ name, rtype: 'promise' }));
    w.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      PluginHeaders: [
        { name: 'Share', methods: methods(['share', 'canShare']) },
        { name: 'Filesystem', methods: methods(['writeFile', 'getUri', 'readFile', 'deleteFile', 'mkdir', 'stat']) },
      ],
      nativePromise: async (plugin: string, method: string, options: Record<string, unknown>) => {
        w.__calls.push({ plugin, method, options: { ...options, data: options?.data ? `${String(options.data).length} chars` : undefined } });
        if (plugin === 'Filesystem' && method === 'writeFile') return { uri: `file:///data/cache/${options.path}` };
        return {};
      },
    };
  });
  await page.clock.setFixedTime(new Date('2026-12-10T22:05:00Z'));
  await page.goto('./');
});

test('Android app: no service worker, logging works, Share uses the Android share sheet with both files', async ({ page }) => {
  expect(await page.evaluate(() => (window as unknown as { Capacitor: { isNativePlatform(): boolean } }).Capacitor.isNativePlatform())).toBe(true);
  await page.getByRole('button', { name: /I had a fall/ }).click();
  await page.getByRole('button', { name: 'Just now' }).click();
  for (const a of ['Bathroom', 'Slipped', 'Bruise or sore', 'Yes']) await page.getByRole('button', { name: a, exact: true }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to start' }).click();
  await expect(page.locator('.stat').first()).toContainText('1 fall');

  await page.getByRole('button', { name: /Send my log/ }).click();
  const share = page.getByRole('button', { name: /^Share it/ });
  await expect(share).toBeEnabled({ timeout: 15000 });
  await share.click();
  await expect(page.getByRole('status')).toContainText('Sent');

  const calls = await page.evaluate(() => (window as unknown as { __calls: { plugin: string; method: string; options: Record<string, unknown> }[] }).__calls);
  const writes = calls.filter((c) => c.plugin === 'Filesystem' && c.method === 'writeFile').map((c) => c.options.path);
  expect(writes).toEqual(['falls-log-2026-09-12-to-2026-12-11.pdf', 'falls-log-2026-09-12-to-2026-12-11.csv']);
  const shareCall = calls.find((c) => c.plugin === 'Share' && c.method === 'share')!;
  expect(shareCall.options.files).toEqual(['file:///data/cache/falls-log-2026-09-12-to-2026-12-11.pdf', 'file:///data/cache/falls-log-2026-09-12-to-2026-12-11.csv']);

  // "Save as spreadsheet" also goes through the share sheet (Android has no downloads).
  await page.getByRole('button', { name: /Save as spreadsheet/ }).click();
  await expect(page.getByRole('status')).toContainText('Done.');

  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length))).toBe(0);
});

test('Android back button: returns through questions, then home', async ({ page }) => {
  await page.getByRole('button', { name: /I had a fall/ }).click();
  await page.getByRole('button', { name: 'Just now' }).click();
  await expect(page.getByRole('heading', { name: 'Where were you?' })).toBeVisible();
  await page.goBack(); // Capacitor's default back button goes back in the web history
  await expect(page.getByRole('heading', { name: 'When did it happen?' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();
});
