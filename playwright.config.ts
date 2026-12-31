import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // Three browsers at once at most, to keep memory use under about 3 GB.
  workers: 3,
  timeout: 20_000,
  use: { baseURL: 'http://127.0.0.1:8788', reducedMotion: 'reduce' },
  projects: [
    { name: 'desktop', use: { channel: 'chrome', viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
  ],
  webServer: { command: 'npm run preview', url: 'http://127.0.0.1:8788', reuseExistingServer: true },
});
