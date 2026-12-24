import { test, expect } from '@playwright/test';
import { DIARY_HREF, focusableCount, stubBackend, words } from './helpers';

test.describe('No-JS shell: keyboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
  });

  test('the link is the first and only tab stop, and shows where focus is', async ({ page }) => {
    expect(await focusableCount(page)).toBe(1);
    await page.keyboard.press('Tab');
    const link = page.getByRole('link', { name: words.link });
    await expect(link).toBeFocused();
    expect(await link.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
  });

  test('Enter on the link follows it', async ({ page }) => {
    const requested = await stubBackend(page);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(DIARY_HREF);
    expect(requested).toEqual([DIARY_HREF]);
  });
});
