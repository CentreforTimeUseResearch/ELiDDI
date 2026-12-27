import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { EVENING, slotOf, panel, expectPanelTimes } from './helpers';

// docs/design/flows/create-entry.md, "Enhanced behaviour": on touch, a short
// press-and-drag on empty time creates, while a drag that starts as a scroll
// scrolls the Timeline; create needs the slot pressed for ~150 ms without
// moving, so scrolling is never hijacked. The phone layout has one vertical
// Timeline (`el-timeline`) at a time, 144 slots of 20px, inside `.timeline-scroller`.
const HOLD_MS = 250; // comfortably over the 150 ms the app waits (TOUCH_HOLD_MS)
const SLOT_HEIGHT = 20;

const zone = (page: Page) => page.locator('el-timeline [data-part="gridline-zone"]').first();
const scroller = (page: Page) => page.locator('.timeline-scroller');
const scrollTop = (page: Page) => scroller(page).evaluate((element) => element.scrollTop);

/** The middle of `time`'s slot as it is on screen now. */
async function slotCentre(page: Page, time: string) {
  const box = (await zone(page).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + slotOf(time) * SLOT_HEIGHT + SLOT_HEIGHT / 2 };
}

/** Touch events as a finger would send them: Playwright's touchscreen can only tap. */
async function finger(page: Page) {
  const session = await page.context().newCDPSession(page);
  const send = (type: string, x = 0, y = 0) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    });
  return {
    down: (x: number, y: number) => send('touchStart', x, y),
    moveTo: async (x: number, from: number, to: number, steps: number) => {
      for (let step = 1; step <= steps; step++) {
        await send('touchMove', x, from + ((to - from) * step) / steps);
        await page.waitForTimeout(20);
      }
    },
    up: () => send('touchEnd'),
  };
}

test.describe('creating an Entry by touch', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => !isMobile, 'a touch gesture; the desktop project has a mouse');

  test('a tap makes a 30-minute block and opens the panel', async ({ diaryPage }) => {
    const { x, y } = await slotCentre(diaryPage, '06:00');

    await diaryPage.touchscreen.tap(x, y);

    await expectPanelTimes(diaryPage, '06:00', '06:30');
    // focus stays out of the Activity field: it would raise the on-screen keyboard
    await expect(panel(diaryPage).locator('[role="combobox"]')).not.toBeFocused();
  });

  test('pressing, holding and dragging paints a block, and the Timeline stays put', async ({
    diaryPage,
  }) => {
    const from = await slotCentre(diaryPage, '06:00');
    const to = await slotCentre(diaryPage, '07:00');
    const before = await scrollTop(diaryPage);
    const touch = await finger(diaryPage);

    await touch.down(from.x, from.y);
    await diaryPage.waitForTimeout(HOLD_MS);
    await touch.moveTo(from.x, from.y, to.y, 6);
    await touch.up();

    await expectPanelTimes(diaryPage, '06:00', '07:10');
    expect(await scrollTop(diaryPage)).toBe(before);
  });

  test('a drag that starts moving at once scrolls the Timeline and makes no block', async ({
    diaryPage,
  }) => {
    const touch = await finger(diaryPage);
    const before = await scrollTop(diaryPage);

    await touch.down(200, 600);
    await touch.moveTo(200, 600, 280, 8);
    await touch.up();

    await expect.poll(() => scrollTop(diaryPage)).toBeGreaterThan(before + 100);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(diaryPage.locator('el-timeline .resize-handle')).toHaveCount(0);
  });
});
