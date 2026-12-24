import { test, expect } from '@playwright/test';
import { DIARY_HREF, scrollsSideways, stubBackend, words } from './helpers';

// ADR 0010: the link is in the page, not in a <noscript> block, so it also
// shows where JavaScript is on but the app's scripts do not load (an old
// browser, a blocked or failed request).
test.describe('No-JS shell: when the scripts fail to load', () => {
  test.use({ javaScriptEnabled: true });

  test.beforeEach(async ({ page }) => {
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'script' ? route.abort() : route.fallback()
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
  });

  test('the shell stays, with its one link', async ({ page }) => {
    await expect(page.locator('body')).toHaveClass(/\bno-js\b/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(words.heading);
    await expect(page.getByRole('link')).toHaveCount(1);
    expect(await scrollsSideways(page)).toBe(false);
  });

  test('and the link still takes the Respondent to the backend diary', async ({ page }) => {
    const requested = await stubBackend(page);
    await page.getByRole('link', { name: words.link }).click();
    await expect(page).toHaveURL(DIARY_HREF);
    expect(requested).toEqual([DIARY_HREF]);
  });
});
