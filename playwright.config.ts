import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { defineConfig, devices } from '@playwright/test';

// Ports of our own, so the suite never collides with a `npm run dev` left running.
const PORT = 5199;
// A second copy of the app for the no-JS shell: a study WITH a backend_url, so
// the shell has a link to the backend's plain diary. `dev:local` always removes
// backend_url, so this one runs vite itself, with the config and the site
// address handed over the way the deploy workflow does (ACTIONS_ENV, SITE_URL).
// The backend is never started: specs stub its address.
const NO_JS_PORT = 5198;
const RESTRICTED_PORT = 5197;
// A third copy: a study with a weekday/weekend day restriction (navigate.md, "Day
// restriction"), for e2e/navigate/restricted/. `dev:local` takes the restriction as
// an option; the port goes to vite after the lone `--`.
export const RESTRICTED_URL = `http://localhost:${RESTRICTED_PORT}`;
// A fourth copy: a study with two fixed days (16 and 18 June 2026), for the day
// dialog that opens by itself (#554). `dev:local` has no option for fixed days,
// so this one runs vite itself with the config handed over as ACTIONS_ENV, like
// the no-JS copy. With the clock on Wednesday 17 June the 16th is open and the
// 18th has not arrived.
const FIXED_PORT = 5196;
export const FIXED_URL = `http://localhost:${FIXED_PORT}`;
const fixedStudy = JSON.parse(readFileSync('config/config.json', 'utf8'));
fixedStudy.general.day_restriction = { mode: 'fixed', fixed_days: ['2026-06-16', '2026-06-18'] };
export const BACKEND_URL = 'http://localhost:5000';
const studyWithBackend = JSON.parse(readFileSync('config/config.json', 'utf8'));
studyWithBackend.general.backend_url = BACKEND_URL;

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  // Every page loads the app's ~90 modules one request each from one unbundled
  // dev server, and a reload does it again. By default Playwright runs half
  // the cores at once (7 on a 14-core machine) and the server cannot keep up:
  // page.reload() specs time out at 30s. Capped like vitest's maxWorkers in
  // vite.config.js. CI keeps Playwright's default, which suits its 4 cores.
  workers: process.env.CI ? undefined : Math.min(4, availableParallelism()),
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
    {
      command: `node scripts/dev-local.js --day-restriction weekday_weekend -- --port ${RESTRICTED_PORT} --strictPort`,
      url: RESTRICTED_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `node node_modules/vite/bin/vite.js --port ${FIXED_PORT} --strictPort`,
      url: FIXED_URL,
      env: { ACTIONS_ENV: JSON.stringify(fixedStudy) },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /no-js[\/]/ },
    // the restricted study's specs are written for the desktop layout
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testIgnore: [/no-js[/]/, /navigate[/]restricted[/]/],
    },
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
