import { test, expect } from '@playwright/test';
import { SERVER_B, words } from './helpers';

test.describe('No-JS shell: a study with no backend, JavaScript on', () => {
  test.use({ javaScriptEnabled: true });

  test('the diary renders and the shell never shows', async ({ page }) => {
    await page.goto(`${SERVER_B}/`);
    await expect(page.locator('el-nav-bar')).toBeVisible();
    await expect(page.locator('body')).not.toHaveClass(/\bno-js\b/);
    // the shell's own header is gone (the diary's hidden h1 has the same words, #543)
    await expect(page.locator('el-dynamic-timeline > header')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // the needs-JavaScript message is <noscript>: never shown to someone who has it
    await expect(page.locator('el-dynamic-timeline noscript')).toHaveCount(0);
    await expect(page.getByRole('link', { name: words.link })).toHaveCount(0);
  });
});
