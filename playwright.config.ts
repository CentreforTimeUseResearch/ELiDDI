import { defineConfig, devices } from '@playwright/test';

// A port of our own, so the suite never collides with a `npm run dev` left running.
const PORT = 5199;

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  // Accounts off (no backend): `dev:local` forces server_accounts off through
  // ACTIONS_ENV and leaves config/config.json alone. It runs vite through node,
  // so Playwright stopping it stops vite too.
  webServer: {
    command: `node scripts/dev-local.js -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /no-js/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /no-js/ },
    // The progressive-enhancement baseline: the page must work without JavaScript.
    {
      name: 'no-js',
      use: { ...devices['Desktop Chrome'], javaScriptEnabled: false },
      testMatch: /no-js/,
    },
  ],
});
