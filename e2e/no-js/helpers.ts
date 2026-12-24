import type { Page, Route } from '@playwright/test';
import en from '../../src/i18n/en.js';

// Server A (the no-js project's baseURL): a study with a backend_url, so the
// shell has its link. Server B: the default dev setup, no backend_url, so the
// shell is an empty mount point. See playwright.config.ts.
export const SERVER_A = 'http://localhost:5198';
export const SERVER_B = 'http://localhost:5199';
export const BACKEND = 'http://localhost:5000';

/** Where the shell's link must go: the backend's diary, told this site's address. */
export const DIARY_HREF = `${BACKEND}/diary?site=${encodeURIComponent(`${SERVER_A}/`)}`;

const catalogue = en as Record<string, string>;
export const words = {
  heading: catalogue['noJs.heading'],
  explanation: catalogue['noJs.fallback.text'],
  link: catalogue['noJs.fallback.link'],
  needsJavascript: catalogue['noJs.needsJavascript.text'],
};

/**
 * The backend is never running in these specs. Answers anything sent to its
 * address with a stub page and records the URLs, so a spec can say what was
 * asked for without anything real being contacted.
 */
export async function stubBackend(page: Page) {
  const requested: string[] = [];
  await page.route(`${BACKEND}/**`, (route: Route) => {
    requested.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<title>backend stub</title>' });
  });
  return requested;
}

/** Counts the elements a keyboard can land on. */
export const focusableCount = (page: Page) =>
  page.evaluate(
    () =>
      document.querySelectorAll(
        'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'
      ).length
  );

/** Whether the page scrolls sideways. */
export const scrollsSideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
