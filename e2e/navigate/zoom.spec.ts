import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { EVENING, announcement, previousDay } from './helpers';

// docs/design/flows/navigate.md, state 7 and the accessibility notes: the zoom buttons
// change how much of the day the axis shows and announce the new level, say so at each
// limit and hand focus to the other button when the one pressed disables itself; the
// zoom is kept across day changes; and the visible centre of the axis is kept.
test.describe('zooming the axis', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'the zoom buttons are the desktop axis');

  const zoomIn = (page: Page) => page.getByRole('button', { name: 'Zoom in' });
  const zoomOut = (page: Page) => page.getByRole('button', { name: 'Zoom out' });
  const dayWidth = (page: Page) =>
    page.evaluate(
      () => document.querySelector('el-horizontal-timeline svg')!.getBoundingClientRect().width
    );

  /** Press until the button disables itself, or fail. */
  async function pressToLimit(page: Page, button: ReturnType<Page['locator']>) {
    for (let presses = 0; presses < 40 && (await button.isEnabled()); presses++) {
      await button.click();
    }
    await expect(button).toBeDisabled();
  }

  test('each step says the new level', async ({ diaryPage }) => {
    await zoomIn(diaryPage).click();
    expect(await announcement(diaryPage)).toBe('Zoom 125%');
    await zoomIn(diaryPage).click();
    expect(await announcement(diaryPage)).toBe('Zoom 150%');
    await zoomOut(diaryPage).click();
    expect(await announcement(diaryPage)).toBe('Zoom 125%');
  });

  test('at the closest view it says so, and focus goes to Zoom out', async ({ diaryPage }) => {
    await pressToLimit(diaryPage, zoomIn(diaryPage));

    expect(await announcement(diaryPage)).toBe('Zoom 400%, the closest view');
    await expect(zoomOut(diaryPage)).toBeFocused();
  });

  test('at the whole day it says so, and focus goes to Zoom in', async ({ diaryPage }) => {
    await pressToLimit(diaryPage, zoomOut(diaryPage));

    expect(await announcement(diaryPage)).toMatch(/^Zoom \d+%, the whole day is showing$/);
    await expect(zoomIn(diaryPage)).toBeFocused();
  });

  test('the level is kept when the day changes', async ({ diaryPage }) => {
    await zoomIn(diaryPage).click();
    await zoomIn(diaryPage).click();
    const before = await dayWidth(diaryPage);
    expect(before).toBeGreaterThan(4000); // 150%: wider than the 2880 of the start

    await previousDay(diaryPage).click();

    expect(await dayWidth(diaryPage)).toBe(before);
  });

  // #491: the scroll position in pixels used to stay, so the time at the centre drifted

  const stack = (page: Page) => page.locator('el-horizontal-timeline-stack');
  /** The middle of the visible area (after the label gutter), as a fraction of the day. */
  const centre = (page: Page) =>
    stack(page).evaluate((element) => {
      const gutter = parseFloat(getComputedStyle(element).getPropertyValue('--hz-label-width'));
      const day = document.querySelector('el-horizontal-timeline svg')!.getBoundingClientRect();
      return (element.scrollLeft + (element.clientWidth - gutter) / 2) / day.width;
    });
  const SLOT = 10 / 1440; // a ten-minute slot, as a fraction of the day

  test('zooming in keeps the time at the centre of the visible area (#491)', async ({
    diaryPage,
  }) => {
    for (let step = 0; step < 3; step++) {
      await zoomIn(diaryPage).click();
    }
    await stack(diaryPage).evaluate((element) => (element.scrollLeft = 900));
    const before = await centre(diaryPage);

    await zoomIn(diaryPage).click();

    expect(Math.abs((await centre(diaryPage)) - before)).toBeLessThan(SLOT);
  });

  test('and zooming out', async ({ diaryPage }) => {
    for (let step = 0; step < 4; step++) {
      await zoomIn(diaryPage).click();
    }
    await stack(diaryPage).evaluate((element) => (element.scrollLeft = 2500));
    const before = await centre(diaryPage);

    await zoomOut(diaryPage).click();

    expect(Math.abs((await centre(diaryPage)) - before)).toBeLessThan(SLOT);
  });

  test('step after step it does not drift', async ({ diaryPage }) => {
    for (let step = 0; step < 3; step++) {
      await zoomIn(diaryPage).click();
    }
    await stack(diaryPage).evaluate((element) => (element.scrollLeft = 1200));
    const before = await centre(diaryPage);

    for (const button of [zoomIn, zoomIn, zoomIn, zoomOut, zoomOut, zoomOut, zoomOut]) {
      await button(diaryPage).click();
    }

    expect(Math.abs((await centre(diaryPage)) - before)).toBeLessThan(2 * SLOT);
  });

  test('at the start of the day the window stays at the start when the centre cannot move', async ({
    diaryPage,
  }) => {
    for (let step = 0; step < 5; step++) {
      await zoomIn(diaryPage).click();
    }
    await stack(diaryPage).evaluate((element) => (element.scrollLeft = 0));

    await zoomOut(diaryPage).click();

    expect(await stack(diaryPage).evaluate((element) => element.scrollLeft)).toBe(0);
  });
});
