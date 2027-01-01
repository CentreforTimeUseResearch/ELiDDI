import { test, expect } from '@playwright/test';
import { BACKEND, words } from './helpers';

// The no-js project turns JavaScript off; these specs are about what happens
// when it is on.
test.describe('No-JS shell: when JavaScript is available', () => {
  test.use({ javaScriptEnabled: true });

  test('the diary replaces the shell', async ({ page }) => {
    const toBackend: string[] = [];
    page.on('request', (request) => {
      if (request.url().startsWith(BACKEND)) toBackend.push(request.url());
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page.locator('el-nav-bar')).toBeVisible();
    await expect(page.locator('body')).not.toHaveClass(/\bno-js\b/);
    // the shell's own header is gone (the diary's hidden h1 has the same words, #543)
    await expect(page.locator('el-dynamic-timeline > header')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('link', { name: words.link })).toHaveCount(0);
    expect(toBackend).toEqual([]);
  });
});
