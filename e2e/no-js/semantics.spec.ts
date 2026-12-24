import { test, expect } from '@playwright/test';
import { focusableCount, words } from './helpers';

test.describe('No-JS shell: page semantics', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
  });

  test('declares its language, a title and a viewport, and is in the no-js state', async ({
    page,
  }) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle(/\S/);
    await expect(page.locator('body')).toHaveClass(/\bno-js\b/);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
      'content',
      /width=device-width/
    );
  });

  test('has one main landmark, one level-1 heading, then the explanation and the link', async ({
    page,
  }) => {
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading')).toHaveCount(1);
    await expect(page.locator('body')).toMatchAriaSnapshot(`
      - main:
        - heading "${words.heading}" [level=1]
        - paragraph: ${words.explanation}
        - paragraph:
          - link "${words.link}"
    `);
    expect(await focusableCount(page)).toBe(1);
  });

  test('every word is in the HTML the server sends, not made by a script', async ({ request }) => {
    const html = await (await request.get('/')).text();
    for (const text of [words.heading, words.explanation, words.link]) {
      expect(html).toContain(text);
    }
  });
});
