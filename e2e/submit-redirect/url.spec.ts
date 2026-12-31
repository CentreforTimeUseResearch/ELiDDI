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

  /** Submit a valid day in a study that redirects to `primaryRedirectUrl`; resolves to where the page ended up. */
  async function submitDay(page: Page, primaryRedirectUrl: string) {
    await openStudy(
      page,
      { redirect_after_day: 'url', primary_redirect_url: primaryRedirectUrl },
      NOW
    );
    await seedDiaries(page, { [DAY]: VALID_DAY }, DAY);
    await stubSubmission(page);
    await page.route('https://survey.example.test/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<p>survey</p>' })
    );
    await pressComplete(page);
    await page.waitForURL('https://survey.example.test/**');
    return new URL(page.url());
  }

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
