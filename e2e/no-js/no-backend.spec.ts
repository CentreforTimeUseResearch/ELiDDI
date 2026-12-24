import { test, expect } from '@playwright/test';
import { SERVER_B, focusableCount, scrollsSideways } from './helpers';

// Server B: the default dev setup, a study with no backend_url. There is no
// no-JS diary to offer, so the shell is an empty mount point. That is a dead
// end for a Respondent without JavaScript (#389): these specs assert today's
// empty page, so the fix, a message, changes them on purpose.
test.describe('No-JS shell: a study with no backend', () => {
  for (const { name, width, height } of [
    { name: 'desktop', width: 1280, height: 800 },
    { name: 'phone', width: 390, height: 844 },
  ]) {
    test(`the page is empty at ${name} width`, async ({ page, request }) => {
      const html = await (await request.get(`${SERVER_B}/`)).text();
      expect(html).toContain('<el-dynamic-timeline></el-dynamic-timeline>');

      const problems: string[] = [];
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
      await page.setViewportSize({ width, height });
      await page.goto(`${SERVER_B}/`);

      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page).toHaveTitle(/\S/);
      expect((await page.locator('body').innerText()).trim()).toBe('');
      await expect(page.getByRole('link')).toHaveCount(0);
      expect(await focusableCount(page)).toBe(0);
      expect(await scrollsSideways(page)).toBe(false);
      expect(problems).toEqual([]);
    });
  }

  test('Tab has nowhere to go', async ({ page }) => {
    await page.goto(`${SERVER_B}/`);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  });
});
