import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:4173/fall-log/',
    // Pretend the phone is in another time zone, to prove "today" follows Sydney.
    timezoneId: 'America/Los_Angeles',
    locale: 'en-AU',
  },
  projects: [{ name: 'iphone-width', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true } }],
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4173/fall-log/', reuseExistingServer: !process.env.CI, timeout: 120_000 },
});
