import { test, expect } from '@playwright/test';
import { scrollsSideways, words } from './helpers';

test.describe('No-JS shell: zoom', () => {
  test('at double text size on a phone the content still fits and the link works', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    // addStyleTag waits on a script-driven load, which never comes with JS off
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));

    expect(await scrollsSideways(page)).toBe(false);
    for (const target of [
      page.getByRole('heading', { level: 1 }),
      page.getByText(words.explanation),
      page.getByRole('link', { name: words.link }),
    ]) {
      await expect(target).toBeVisible();
      const box = (await target.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
  });

  test('reflows at a 320px-wide window, the width WCAG asks for at 400% zoom', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    expect(await scrollsSideways(page)).toBe(false);
    await expect(page.getByRole('link', { name: words.link })).toBeVisible();
  });
});
