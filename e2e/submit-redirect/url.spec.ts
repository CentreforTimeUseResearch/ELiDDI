import { test, expect, type Page } from '@playwright/test';
import { stubSubmission } from '../dialogs/helpers';
import { seedDiaries } from '../navigate/helpers';
import { VALID_DAY, openStudy, pressComplete, thankYou } from './helpers';

// docs/design/flows/submit-redirect.md, "url": the browser goes to primary_redirect_url with
// the diary's own address added as return=, and never with a login token. The survey is
// stubbed: nothing leaves the machine and the page really does leave the diary.

const SURVEY = 'https://survey.example.test/after';
const NOW = '2026-06-16T12:00:00';
const DAY = '2026-06-15';

test.describe('the url destination', () => {
  test.skip(({ isMobile }) => isMobile, 'the redirect is the same on the phone');

  /** Submit a valid day in a study with these settings; resolves to where the page ended up. */
  async function submitWith(page: Page, general: Record<string, unknown>) {
    await openStudy(page, general, NOW);
    await seedDiaries(page, { [DAY]: VALID_DAY }, DAY);
    await stubSubmission(page);
    await page.route('https://survey.example.test/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<p>survey</p>' })
    );
    await pressComplete(page);
    await page.waitForURL('https://survey.example.test/**');
    return new URL(page.url());
  }

  const submitDay = (page: Page, primaryRedirectUrl: string) =>
    submitWith(page, { redirect_after_day: 'url', primary_redirect_url: primaryRedirectUrl });

  // a study that predates redirect_after_day (1.1 in specs/submit-redirect.md): the address as it is
  test('with no setting, goes to primary_redirect_url as it is', async ({ page }) => {
    const url = await submitWith(page, { redirect_after_day: null, primary_redirect_url: SURVEY });

    expect(url.href).toBe(SURVEY);
  });

  test('adds the diary address as return', async ({ page, baseURL }) => {
    const url = await submitDay(page, SURVEY);

    expect(url.origin + url.pathname).toBe(SURVEY);
    expect(url.searchParams.get('return')).toBe(`${baseURL}/`);
  });

  test('keeps the query string it had, and sends no token', async ({ page }) => {
    const url = await submitDay(page, `${SURVEY}?id=7`);

    expect(url.searchParams.get('id')).toBe('7');
    expect(url.searchParams.has('return')).toBe(true);
    expect(url.search).not.toMatch(/token/i);
    expect(url.hash).toBe('');
  });

  test('leaves for the survey without a thank-you view first', async ({ page }) => {
    await submitDay(page, SURVEY);

    await expect(thankYou(page)).toHaveCount(0);
  });
});
