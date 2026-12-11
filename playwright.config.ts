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
  projects: [
    { name: 'iphone-width', testIgnore: /android\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true } },
    // The Android app's build (dist-native), with the Android plugins simulated.
    { name: 'android-app', testMatch: /android\.spec/, use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4174/', timezoneId: 'America/Los_Angeles', locale: 'en-AU' } },
    // Safari's engine, as on an iPhone. Runs on GitHub (this browser can't be downloaded everywhere).
    ...(process.env.CI || process.env.WEBKIT
      ? [{ name: 'iphone-safari', testIgnore: /android\.spec/, use: { ...devices['iPhone 13'], timezoneId: 'America/Los_Angeles', locale: 'en-AU' } }]
      : []),
  ],
  webServer: [
    { command: 'npm run build && npm run preview', url: 'http://localhost:4173/fall-log/', reuseExistingServer: !process.env.CI, timeout: 120_000 },
    { command: 'npm run build:native && npx vite preview --mode native --outDir dist-native --port 4174 --strictPort', url: 'http://localhost:4174/', reuseExistingServer: !process.env.CI, timeout: 120_000 },
  ],
});
