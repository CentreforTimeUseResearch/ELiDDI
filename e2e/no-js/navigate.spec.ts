import { test, expect } from '@playwright/test';
import { DIARY_HREF, stubBackend, words } from './helpers';

test.describe('No-JS shell: following the link', () => {
  test('clicking it asks the backend for the diary, and back returns to the shell', async ({
    page,
  }) => {
    const requested = await stubBackend(page);
    await page.goto('/');
    await page.getByRole('link', { name: words.link }).click();

    await expect(page).toHaveURL(DIARY_HREF);
    expect(requested).toEqual([DIARY_HREF]);

    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(words.heading);
    await expect(page.getByRole('link', { name: words.link })).toBeVisible();
  });
});
