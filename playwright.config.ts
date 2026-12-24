import { readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Ports of our own, so the suite never collides with a `npm run dev` left running.
const PORT = 5199;
// A second copy of the app for the no-JS shell: a study WITH a backend_url, so
// the shell has a link to the backend's plain diary. `dev:local` always removes
// backend_url, so this one runs vite itself, with the config and the site
// address handed over the way the deploy workflow does (ACTIONS_ENV, SITE_URL).
// The backend is never started: specs stub its address.
const NO_JS_PORT = 5198;
export const BACKEND_URL = 'http://localhost:5000';
const studyWithBackend = JSON.parse(readFileSync('config/config.json', 'utf8'));
studyWithBackend.general.backend_url = BACKEND_URL;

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
  webServer: [
    {
      command: `node scripts/dev-local.js -- --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `node node_modules/vite/bin/vite.js --port ${NO_JS_PORT} --strictPort`,
      url: `http://localhost:${NO_JS_PORT}`,
      env: {
        ACTIONS_ENV: JSON.stringify(studyWithBackend),
        SITE_URL: `http://localhost:${NO_JS_PORT}/`,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /no-js[\/]/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /no-js[\/]/ },
    // The progressive-enhancement baseline: the page must work without JavaScript.
    {
      name: 'no-js',
      use: {
        ...devices['Desktop Chrome'],
        javaScriptEnabled: false,
        baseURL: `http://localhost:${NO_JS_PORT}`,
      },
      testMatch: /no-js[\/].*\.spec\.ts$/,
    },
  ],
});
