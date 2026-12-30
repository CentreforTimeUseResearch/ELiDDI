import { expect, type Page } from '@playwright/test';

// Fixed "now" for the create-entry specs: late enough that every slot a spec
// reaches (04:00-09:50 are the ones on screen without scrolling) is in the past.
export const EVENING = '2026-06-15T18:00:00';

// The day starts at 04:00 and is cut into 144 ten-minute slots (CLAUDE.md).
const DAY_START_MINS = 4 * 60;
const SLOT_MINS = 10;
const SLOTS_IN_DAY = 144;

/** "06:30" -> its slot number, 0 = 04:00. */
export function slotOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * 60 + minutes - DAY_START_MINS) / SLOT_MINS;
}

/** "06:30" -> minutes after 04:00, the offsets the store keeps. */
export const offsetOf = (time: string) => slotOf(time) * SLOT_MINS;

export const timelineZone = (page: Page, dimension = 0) =>
  page.locator('el-horizontal-timeline').nth(dimension).locator('[data-part="gridline-zone"]');

export const panel = (page: Page) => page.locator('el-details-panel');
export const saveButton = (page: Page) => panel(page).locator('.btn-save-btn');
/** The chevron at the top of the panel: its only close control (named "Close details" while the panel is open, #508). */
export const closeButton = (page: Page) => panel(page).locator('[data-openCloseButton]');

// The details panel slides over the right of the page and covers whatever is
// under it, so a press there lands on the panel, not the timeline.
const PANEL_LEFT_EDGE = 880;

/** Where on the page a pointer at the middle of `time`'s slot is. */
export async function pointAt(page: Page, time: string, dimension = 0) {
  const zone = timelineZone(page, dimension);
  const box = (await zone.boundingBox())!;
  const slotWidth = box.width / SLOTS_IN_DAY;
  const x = box.x + slotOf(time) * slotWidth + slotWidth / 2;
  if (x > PANEL_LEFT_EDGE) {
    throw new Error(
      `${time} is under the details panel (x=${Math.round(x)}); scroll or pick an earlier time`
    );
  }
  return { x, y: box.y + box.height / 2 };
}

/** Click empty time at `time`. */
export async function clickAt(page: Page, time: string, dimension = 0) {
  const { x, y } = await pointAt(page, time, dimension);
  await page.mouse.click(x, y);
}

/** Press at `from`, move in steps, release on `to`: paints a block, either direction. */
export async function paint(page: Page, from: string, to: string, dimension = 0) {
  const start = await pointAt(page, from, dimension);
  const end = await pointAt(page, to, dimension);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move((start.x + end.x) / 2, start.y, { steps: 4 });
  await page.mouse.move(end.x, end.y, { steps: 4 });
  await page.mouse.up();
}

export async function expectPanelTimes(page: Page, start: string, end: string) {
  await expect(panel(page)).toHaveClass(/active/);
  await expect(panel(page).locator('#startTime')).toHaveValue(start);
  await expect(panel(page).locator('#endTime')).toHaveValue(end);
}

/** The first activity in the list, and Save: turns the open block into an Entry. */
export async function chooseFirstActivityAndSave(page: Page) {
  // the list opens by itself when focus lands in the field (after a click that
  // made a block, or Enter on a slot); clicking the field then would close it
  const list = panel(page).locator('.activity-picker-popover');
  if (!(await list.evaluate((element) => element.matches(':popover-open')))) {
    await panel(page).locator('[role="combobox"]').click();
  }
  await panel(page).locator('.activity-button').first().click();
  // a multiple-choice Dimension keeps its list open, over Save, until "Done"
  const done = panel(page).getByRole('button', { name: 'Done' });
  if (await done.isVisible()) {
    await done.click();
  }
  await saveButton(page).click();
  await expect(panel(page)).not.toHaveClass(/active/);
}

type SavedEntry = { startOffsetMins: number; endOffsetMins: number; id: number; activity: string };

/** What the store has persisted for today's Timeline of one Dimension (src/store/persistence.js). */
export async function savedEntries(page: Page, dimension = 0): Promise<SavedEntry[]> {
  return page.evaluate((index) => {
    const state = JSON.parse(localStorage.getItem('state') ?? 'null')?.state;
    return state?.diaries?.[state.currentDate]?.timelines?.[index] ?? [];
  }, dimension);
}

/** No Entry on a Timeline starts before the previous one ends. */
export function expectNoOverlap(entries: SavedEntry[]) {
  const sorted = [...entries].sort((a, b) => a.startOffsetMins - b.startOffsetMins);
  sorted.forEach((entry, i) => {
    if (i > 0) {
      expect(entry.startOffsetMins).toBeGreaterThanOrEqual(sorted[i - 1].endOffsetMins);
    }
  });
}

/** The two resize handles of the block being drafted (there is only ever one). */
export const draftHandles = (page: Page, dimension = 0) =>
  page
    .locator('el-horizontal-timeline')
    .nth(dimension)
    .locator('[data-part="drag-handles"] .resize-handle');

/** Where the line between two slots is: the left edge of `time`'s slot. A handle snaps to the nearest such line. */
export async function edgeAt(page: Page, time: string, dimension = 0) {
  const { x, y } = await pointAt(page, time, dimension);
  const box = (await timelineZone(page, dimension).boundingBox())!;
  return { x: x - box.width / SLOTS_IN_DAY / 2, y };
}

/** The middle of the draft's start or end handle. */
export async function handleCentre(page: Page, which: 'start' | 'end', dimension = 0) {
  const centres = await draftHandles(page, dimension).evaluateAll((handles) =>
    handles.map((handle) => {
      const box = handle.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    })
  );
  expect(centres).toHaveLength(2);
  const [first, second] = centres.sort((a, b) => a.x - b.x);
  return which === 'start' ? first : second;
}

/** Press at `from`, move in steps to `to`. Release with `releasePointer`, or hold it to do something mid-drag. */
export async function pressAndMove(page: Page, from: { x: number; y: number }, to: { x: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, from.y, { steps: 3 });
  await page.mouse.move(to.x, from.y, { steps: 3 });
}

/** Drag the draft's start or end handle to the line at `time`, and release. */
export async function dragHandle(page: Page, which: 'start' | 'end', time: string) {
  const from = await handleCentre(page, which);
  const to = await edgeAt(page, time);
  await pressAndMove(page, from, to);
  await page.mouse.up();
}

/** Press the draft's body at `from` and drag it to `to`, and release. */
export async function dragBlock(page: Page, from: string, to: string) {
  const start = await pointAt(page, from);
  const end = await pointAt(page, to);
  await pressAndMove(page, start, end);
  await page.mouse.up();
}

/** The element that scrolls the Timelines sideways. */
export const scroller = (page: Page) => page.locator('el-horizontal-timeline-stack');
export const scrollLeft = (page: Page) => scroller(page).evaluate((element) => element.scrollLeft);
export const maxScrollLeft = (page: Page) =>
  scroller(page).evaluate((element) => element.scrollWidth - element.clientWidth);

/** The panel's start and end, as text. */
export async function panelTimes(page: Page) {
  return [
    await panel(page).locator('#startTime').inputValue(),
    await panel(page).locator('#endTime').inputValue(),
  ];
}

/**
 * Touch events as a finger would send them: Playwright's touchscreen can only
 * tap. `moveTo` moves along y (the vertical Timeline's time axis) in steps.
 */
export async function finger(page: Page) {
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
