import { test, expect } from '../fixtures';
import {
  EVENING,
  saveEntryAt,
  savedEntries,
  handles,
  handleCentre,
  pointAt,
  pressAndMove,
  scrollLeft,
  maxScrollLeft,
  offsetOf,
  times,
} from './helpers';

// docs/design/flows/move-resize.md, "Auto-scroll": a dragging pointer held in the
// outer 56px of the Timelines scrolls them after a 200 ms dwell (about 770 px a
// second at the very edge), the dragged time keeps updating, and scrolling stops
// when the pointer leaves the zone or the drag ends or is cancelled. Yesterday is
// used: today ends at "now", so there is room to scroll only on a past day.
const PAST_THE_RIGHT_EDGE = 1275;
const BEYOND_THE_WINDOW = 1290;

test.describe('scrolling during a move or resize', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch has its own specs');

  const readout = (page: import('@playwright/test').Page) => page.locator('.resize-handle-readout');

  test.beforeEach(async ({ diaryPage }) => {
    await diaryPage.getByRole('button', { name: /^Previous day/ }).click();
    await saveEntryAt(diaryPage, '06:00'); // its handles are up
    await expect(handles(diaryPage)).toHaveCount(2);
  });

  test('holding an edge near the right of the Timelines scrolls them, and the end follows', async ({
    diaryPage,
  }) => {
    const from = await handleCentre(diaryPage, 'end');
    expect(await scrollLeft(diaryPage)).toBe(0);

    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect.poll(() => scrollLeft(diaryPage)).toBeGreaterThan(400);
    // the readout is the dragged edge's time, which keeps moving as it scrolls
    const first = await readout(diaryPage).textContent();
    await expect.poll(() => readout(diaryPage).textContent()).not.toBe(first);
    await diaryPage.mouse.up();

    const [entry] = await times(diaryPage);
    expect(offsetOf(entry.split('-')[1])).toBeGreaterThan(offsetOf('12:00'));
  });

  test('holding a moved Entry near the edge scrolls, and it follows', async ({ diaryPage }) => {
    const from = await pointAt(diaryPage, '06:10');

    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect.poll(() => scrollLeft(diaryPage)).toBeGreaterThan(400);
    await diaryPage.mouse.up();

    const [entry] = await savedEntries(diaryPage);
    expect(entry.endOffsetMins - entry.startOffsetMins).toBe(30); // moved, not stretched
    expect(entry.startOffsetMins).toBeGreaterThan(offsetOf('12:00'));
  });

  test('moving back out of the zone stops the scrolling', async ({ diaryPage }) => {
    const from = await handleCentre(diaryPage, 'end');
    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect.poll(() => scrollLeft(diaryPage)).toBeGreaterThan(100);

    await diaryPage.mouse.move(700, from.y, { steps: 4 });
    const stopped = await scrollLeft(diaryPage);
    await diaryPage.waitForTimeout(600);

    expect(await scrollLeft(diaryPage)).toBe(stopped);
    await diaryPage.mouse.up();
  });

  test('releasing stops it, and Escape stops it and puts the Entry back', async ({ diaryPage }) => {
    const before = await savedEntries(diaryPage);
    const from = await handleCentre(diaryPage, 'end');
    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect.poll(() => scrollLeft(diaryPage)).toBeGreaterThan(100);

    await diaryPage.keyboard.press('Escape');
    await diaryPage.mouse.up();
    const stopped = await scrollLeft(diaryPage);
    await diaryPage.waitForTimeout(600);

    expect(await scrollLeft(diaryPage)).toBe(stopped);
    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  test('scrolling by wheel with the pointer still keeps the dragged time current', async ({
    diaryPage,
  }) => {
    const from = await handleCentre(diaryPage, 'end');
    await pressAndMove(diaryPage, from, { x: from.x + 40 }); // two slots, nowhere near an edge
    const before = await readout(diaryPage).textContent();

    await diaryPage.mouse.wheel(300, 0); // the pointer does not move

    await expect.poll(() => readout(diaryPage).textContent()).not.toBe(before);
    await diaryPage.mouse.up();
    expect((await times(diaryPage))[0]).not.toBe('06:00-06:50');
  });

  // the last line of the day (04:00): with the Timelines scrolled as far as they go it
  // is a little in from the right edge of the window, so a pointer can pass it
  test('an edge held to the end of the day stops there', async ({ diaryPage }) => {
    const from = await handleCentre(diaryPage, 'end');

    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect
      .poll(() => scrollLeft(diaryPage), { timeout: 15_000 })
      .toBe(await maxScrollLeft(diaryPage));
    await diaryPage.mouse.move(BEYOND_THE_WINDOW, from.y, { steps: 2 });
    await expect(readout(diaryPage)).toHaveText('04:00 · limit'); // asked to go past it
    await diaryPage.mouse.up();

    expect(await times(diaryPage)).toEqual(['06:00-04:00']); // 04:00 the next morning
  });

  // #462: the end of the day used to need a pointer beyond the window
  test('an edge held at the right edge of the window reaches the end of the day (#462)', async ({
    diaryPage,
  }) => {
    const from = await handleCentre(diaryPage, 'end');

    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect
      .poll(() => scrollLeft(diaryPage), { timeout: 15_000 })
      .toBe(await maxScrollLeft(diaryPage));
    await expect(readout(diaryPage)).toHaveText('04:00'); // there, not asked to go past it
    await diaryPage.mouse.up();

    expect(await times(diaryPage)).toEqual(['06:00-04:00']);
  });
});
