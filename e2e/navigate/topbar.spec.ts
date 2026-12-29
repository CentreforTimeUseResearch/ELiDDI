import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { EVENING, previousDay, nextDay, dateButton } from './helpers';

// docs/design/flows/navigate.md, state 4 and the criteria on the top bar: below 630px a
// burger, the date with "change" and the Dimension dropdown; from 630px the Previous and
// Next arrows; the burger is back from 1024 to 1199px (the wide timeline view needs the
// room) and gone from 1200px, where the menu links are in the bar. Text at least 16px
// (dropdown, menu links) or 11px (date, "change"), one row from 360px, no sideways scroll.
// Every width is a fresh load: the layout is chosen as the page loads.
test.describe('the top bar at each width', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'sets its own widths; the desktop project does that');

  const burger = (page: Page) => page.locator('.ham-menu');
  const select = (page: Page) => page.locator('el-timeline-picker select');
  const barLink = (page: Page) => page.locator('el-nav-bar .instructions-button:visible').first();

  async function loadAt(page: Page, width: number) {
    await page.setViewportSize({ width, height: 800 });
    await page.reload();
    await expect(dateButton(page)).toBeVisible();
  }

  const fontSize = (locator: ReturnType<Page['locator']>) =>
    locator.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));

  /** The vertical middle of what is on screen, to tell one row from two. */
  const middle = async (locator: ReturnType<Page['locator']>) => {
    const box = (await locator.boundingBox())!;
    return box.y + box.height / 2;
  };

  for (const [width, withBurger, withArrows] of [
    [360, true, false],
    [629, true, false],
    [630, false, true],
    [1023, false, true],
    [1024, true, true],
    [1199, true, true],
    [1200, false, true],
  ] as const) {
    test(`at ${width}px the burger is ${withBurger ? 'there' : 'gone'} and the arrows are ${
      withArrows ? 'there' : 'gone'
    }`, async ({ diaryPage }) => {
      await loadAt(diaryPage, width);

      await expect(burger(diaryPage)).toBeVisible({ visible: withBurger });
      await expect(previousDay(diaryPage)).toBeVisible({ visible: withArrows });
      await expect(nextDay(diaryPage)).toBeVisible({ visible: withArrows });
      await expect(dateButton(diaryPage)).toBeVisible();
      await expect(select(diaryPage)).toBeVisible();
      expect(
        await diaryPage.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        )
      ).toBe(false);
    });
  }

  for (const width of [360, 800, 1100, 1280]) {
    test(`at ${width}px the text is large enough and the bar is one row`, async ({ diaryPage }) => {
      await loadAt(diaryPage, width);

      expect(await fontSize(dateButton(diaryPage))).toBeGreaterThanOrEqual(11);
      expect(await fontSize(select(diaryPage))).toBeGreaterThanOrEqual(16);
      const rows = [await middle(dateButton(diaryPage)), await middle(select(diaryPage))];
      if (width < 630 || (width >= 1024 && width < 1200)) {
        rows.push(await middle(burger(diaryPage)));
      }
      if (width >= 630) {
        rows.push(await middle(previousDay(diaryPage)));
      }
      expect(Math.max(...rows) - Math.min(...rows)).toBeLessThan(20); // one row
    });
  }

  test('from 1200px the menu links are in the bar, at 16px, on the same row as the date', async ({
    diaryPage,
  }) => {
    await loadAt(diaryPage, 1200);

    expect(await fontSize(barLink(diaryPage))).toBeGreaterThanOrEqual(16);
    const gap = Math.abs(
      (await middle(barLink(diaryPage))) - (await middle(dateButton(diaryPage)))
    );
    expect(gap).toBeLessThan(20);
  });

  for (const width of [360, 1100]) {
    test(`at ${width}px the burger opens the menu with its links in reach`, async ({
      diaryPage,
    }) => {
      await loadAt(diaryPage, width);

      await burger(diaryPage).click();

      const shortcuts = diaryPage.locator('.shortcuts-button:visible').first();
      await expect(shortcuts).toBeInViewport();
      expect(await fontSize(shortcuts)).toBeGreaterThanOrEqual(16);
    });
  }
});
