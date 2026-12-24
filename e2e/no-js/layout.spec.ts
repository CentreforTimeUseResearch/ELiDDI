import { test, expect, type Page } from '@playwright/test';
import { scrollsSideways, words } from './helpers';

const sizes = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 390, height: 844 },
];

/** WCAG contrast ratio of an element's text against the colour behind it. */
async function contrastOf(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      // the browser turns any CSS colour into pixels, so oklch() and friends need no parsing
      const toRgb = (css: string) => {
        const ctx = document.createElement('canvas').getContext('2d')!;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return { r, g, b, a: a / 255 };
      };
      const luminance = ({ r, g, b }: { r: number; g: number; b: number }) => {
        const [R, G, B] = [r, g, b].map((v) => {
          const c = v / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * R + 0.7152 * G + 0.0722 * B;
      };
      let background = { r: 255, g: 255, b: 255, a: 1 };
      for (let node: Element | null = el; node; node = node.parentElement) {
        const colour = toRgb(getComputedStyle(node).backgroundColor);
        if (colour.a > 0.99) {
          background = colour;
          break;
        }
      }
      const text = toRgb(getComputedStyle(el).color);
      const [light, dark] = [luminance(text), luminance(background)].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    });
}

test.describe('No-JS shell: layout', () => {
  for (const { name, width, height } of sizes) {
    test.describe(`at ${name} width (${width}px)`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto('/');
      });

      test('everything fits on screen without scrolling sideways', async ({ page }) => {
        expect(await scrollsSideways(page)).toBe(false);
        for (const target of [
          page.getByRole('heading', { level: 1 }),
          page.getByText(words.explanation),
          page.getByRole('link', { name: words.link }),
        ]) {
          const box = (await target.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
        }
      });

      test('text is at least 16px', async ({ page }) => {
        for (const selector of ['p', 'a']) {
          const size = await page
            .locator(selector)
            .first()
            .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
          expect(size, `${selector} font size`).toBeGreaterThanOrEqual(16);
        }
      });

      test('text and link have AA contrast (4.5:1)', async ({ page }) => {
        for (const selector of ['p', 'a']) {
          expect(await contrastOf(page, selector), `${selector} contrast`).toBeGreaterThanOrEqual(
            4.5
          );
        }
      });
    });
  }

  test('keeps its text off the edge of a phone screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    for (const target of [
      page.getByRole('heading', { level: 1 }),
      page.getByRole('link', { name: words.link }),
    ]) {
      expect((await target.boundingBox())!.x).toBeGreaterThanOrEqual(16);
    }
  });

  test('the link is big enough to press (44px)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const box = (await page.getByRole('link', { name: words.link }).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  });
});
