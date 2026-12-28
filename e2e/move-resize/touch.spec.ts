import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { EVENING, panel, savedEntries, slotOf, finger } from './helpers';
import { chooseFirstActivityAndSave } from '../create-entry/helpers';

// docs/design/flows/move-resize.md, "Touch": a quick swipe on an Entry scrolls
// the Timeline; holding it about half a second arms it (handles up, selected, no
// panel), and then a drag moves it. A press that starts on a visible handle drags
// that handle. The phone layout has one vertical Timeline (`el-timeline`), 144
// slots of 20px, inside `.timeline-scroller`, and a bottom sheet for the panel.
const SLOT_HEIGHT = 20;
const ARMING_MS = 700; // over the 500 ms the app waits

test.describe('moving and resizing by touch', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => !isMobile, 'a touch gesture; the desktop project has a mouse');

  const zone = (page: Page) => page.locator('el-timeline [data-part="gridline-zone"]').first();
  const handles = (page: Page) =>
    page.locator('el-timeline [data-part="drag-handles"] .resize-handle');
  const scrollTop = (page: Page) =>
    page.locator('.timeline-scroller').evaluate((element) => element.scrollTop);

  /** The middle of `time`'s slot as it is on screen now. */
  async function slotCentre(page: Page, time: string) {
    const box = (await zone(page).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + slotOf(time) * SLOT_HEIGHT + SLOT_HEIGHT / 2 };
  }

  /** The sheet has finished sliding down: what it covered can be pressed. */
  async function sheetSettled(page: Page) {
    const bottom = page.viewportSize()!.height;
    await expect
      .poll(() => panel(page).evaluate((el) => el.getBoundingClientRect().y))
      .toBeGreaterThan(bottom - 160);
  }

  /** A saved Entry at 06:00-06:30, then the page reloaded so no handles are up. */
  test.beforeEach(async ({ diaryPage }) => {
    const { x, y } = await slotCentre(diaryPage, '06:00');
    await diaryPage.touchscreen.tap(x, y);
    await expect(panel(diaryPage)).toHaveClass(/active/);
    await chooseFirstActivityAndSave(diaryPage);
    await sheetSettled(diaryPage);
    await diaryPage.reload();
    await expect(handles(diaryPage)).toHaveCount(0);
  });

  /** Hold on `time` until the Entry is armed, finger still down. */
  async function arm(page: Page, time: string) {
    const from = await slotCentre(page, time);
    const touch = await finger(page);
    await touch.down(from.x, from.y);
    await page.waitForTimeout(ARMING_MS);
    return { touch, from };
  }

  test('a quick swipe on an Entry scrolls the Timeline and changes nothing', async ({
    diaryPage,
  }) => {
    const before = await savedEntries(diaryPage);
    const from = await slotCentre(diaryPage, '06:10');
    const top = await scrollTop(diaryPage);
    const touch = await finger(diaryPage);

    await touch.down(from.x, from.y);
    await touch.moveTo(from.x, from.y, from.y - 160, 8);
    await touch.up();

    await expect.poll(() => scrollTop(diaryPage)).toBeGreaterThan(top + 50);
    expect(await savedEntries(diaryPage)).toEqual(before);
    await expect(handles(diaryPage)).toHaveCount(0);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
  });

  test('holding an Entry arms it: handles up, selected, the panel stays shut', async ({
    diaryPage,
  }) => {
    const { touch } = await arm(diaryPage, '06:10');

    await expect(handles(diaryPage)).toHaveCount(2);
    await expect(diaryPage.locator('el-timeline rect[aria-current="true"]')).toHaveCount(1);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await touch.up();
  });

  test('then dragging moves it, by as many slots as the finger travelled', async ({
    diaryPage,
  }) => {
    const { touch, from } = await arm(diaryPage, '06:10');

    await touch.moveTo(from.x, from.y, from.y + 4 * SLOT_HEIGHT, 6);
    await touch.up();

    const [entry] = await savedEntries(diaryPage);
    expect(entry.startOffsetMins).toBe(2 * 60 + 40); // 06:40
    expect(entry.endOffsetMins).toBe(3 * 60 + 10); // 07:10: still 30 minutes
    await expect(handles(diaryPage)).toHaveCount(2); // the handles stay up
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
  });

  // #465: the click that ends the long press opens the panel
  test.fixme('lifting the finger after arming, without dragging, opens nothing (#465)', async ({
    diaryPage,
  }) => {
    const { touch } = await arm(diaryPage, '06:10');
    await touch.up();

    await expect(handles(diaryPage)).toHaveCount(2);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
  });

  test('a handle of an armed Entry is dragged at once, and resizes only that edge', async ({
    diaryPage,
  }) => {
    const { touch, from } = await arm(diaryPage, '06:10');
    await touch.moveTo(from.x, from.y, from.y + 2 * SLOT_HEIGHT, 3); // 06:20-06:50, handles up
    await touch.up();
    await expect(handles(diaryPage)).toHaveCount(2);

    const box = (await handles(diaryPage).last().boundingBox())!; // the end handle
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await touch.down(x, y);
    await touch.moveTo(x, y, y + 2 * SLOT_HEIGHT, 4);
    await touch.up();

    const [entry] = await savedEntries(diaryPage);
    expect(entry.startOffsetMins).toBe(2 * 60 + 20); // 06:20, unchanged
    expect(entry.endOffsetMins).toBe(3 * 60 + 10); // 07:10: two slots later
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
  });

  test('no drag starts while the sheet is open', async ({ diaryPage }) => {
    // scrolled so the Entry is above the sheet, where a finger lands on it
    await diaryPage.locator('.timeline-scroller').evaluate((element) => (element.scrollTop = 150));
    let top = await slotCentre(diaryPage, '06:10');
    await diaryPage.touchscreen.tap(top.x, top.y); // opens it in the sheet
    await expect(panel(diaryPage)).toHaveClass(/active/);
    await expect
      .poll(() => panel(diaryPage).evaluate((el) => el.getBoundingClientRect().y))
      .toBeLessThan(300);
    top = await slotCentre(diaryPage, '06:10'); // the Timeline may have moved to keep it in view
    const before = await savedEntries(diaryPage);
    const under = await diaryPage.evaluate(
      ([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('el-timeline')),
      [top.x, top.y]
    );
    expect(under).toBe(true); // not the sheet

    const touch = await finger(diaryPage);
    await touch.down(top.x, top.y);
    await diaryPage.waitForTimeout(ARMING_MS);
    await touch.moveTo(top.x, top.y, top.y + 4 * SLOT_HEIGHT, 6);
    await touch.up();

    expect(await savedEntries(diaryPage)).toEqual(before);
    await expect(panel(diaryPage)).toHaveClass(/active/);
  });
});
