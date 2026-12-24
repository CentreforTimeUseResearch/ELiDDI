import { test, expect } from '@playwright/test';
import { SERVER_B, focusableCount, scrollsSideways, words } from './helpers';

// Server B: the default dev setup, a study with no backend_url. There is no
// no-JS diary to link to, so a Respondent without JavaScript gets a message
// that the diary needs it (#389), not a blank page.
test.describe('No-JS shell: a study with no backend', () => {
  for (const { name, width, height } of [
    { name: 'desktop', width: 1280, height: 800 },
    { name: 'phone', width: 390, height: 844 },
  ]) {
    test(`says the diary needs JavaScript, at ${name} width`, async ({ page, request }) => {
      const html = await (await request.get(`${SERVER_B}/`)).text();
      expect(html).toContain(`<noscript><header><h1>${words.heading}</h1></header>`);

      const problems: string[] = [];
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
      await page.setViewportSize({ width, height });
      await page.goto(`${SERVER_B}/`);

      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page).toHaveTitle(/\S/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(words.heading);
      // text locators skip <noscript>, so read the paragraph itself
      const message = page.locator('noscript p');
      await expect(message).toBeVisible();
      expect(await message.innerText()).toBe(words.needsJavascript);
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
