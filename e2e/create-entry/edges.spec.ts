import { test, expect } from '../fixtures';
import {
  EVENING,
  pointAt,
  pressAndMove,
  scrollLeft,
  maxScrollLeft,
  expectPanelTimes,
  panelTimes,
  offsetOf,
} from './helpers';

// A pointer in the outer 56px of the Timelines (a "zone") scrolls them after a
// 200ms dwell; about 770px a second at the very edge (autoScroller.js).
const PAST_THE_RIGHT_EDGE = 1275;
const PAST_THE_LEFT_EDGE = 100;

test.describe('the ends of the day', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch has its own specs');

  test('a drag past the start of the day stops at 04:00', async ({ diaryPage }) => {
    const from = await pointAt(diaryPage, '04:30');

    await pressAndMove(diaryPage, from, { x: PAST_THE_LEFT_EDGE });
    await diaryPage.mouse.up();

    await expectPanelTimes(diaryPage, '04:00', '04:40');
  });

  // today ends at "now"; yesterday has the whole day
  test('a drag held past the end of the day stops at the end of the day', async ({ diaryPage }) => {
    await diaryPage.getByRole('button', { name: /^Previous day/ }).click();
    const from = await pointAt(diaryPage, '06:00');

    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect
      .poll(() => scrollLeft(diaryPage), { timeout: 15_000 })
      .toBe(await maxScrollLeft(diaryPage));
    await diaryPage.mouse.up();

    await expectPanelTimes(diaryPage, '06:00', '04:00'); // 04:00 the next morning
  });
});

test.describe('scrolling while painting', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch has its own specs');

  test.beforeEach(async ({ diaryPage }) => {
    await diaryPage.getByRole('button', { name: /^Previous day/ }).click();
  });

  test('holding near the right edge scrolls, and the end follows', async ({ diaryPage }) => {
    const from = await pointAt(diaryPage, '06:00');
    expect(await scrollLeft(diaryPage)).toBe(0);

    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect.poll(() => scrollLeft(diaryPage)).toBeGreaterThan(400);
    await diaryPage.mouse.up();

    // on screen, the end could not be later than 09:50
    const [start, end] = await panelTimes(diaryPage);
    expect(start).toBe('06:00');
    expect(offsetOf(end)).toBeGreaterThan(offsetOf('12:00'));
  });

  test('moving back out of the zone stops the scrolling', async ({ diaryPage }) => {
    const from = await pointAt(diaryPage, '06:00');
    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect.poll(() => scrollLeft(diaryPage)).toBeGreaterThan(100);

    await diaryPage.mouse.move(700, from.y, { steps: 4 });
    const stopped = await scrollLeft(diaryPage);
    await diaryPage.waitForTimeout(600);

    expect(await scrollLeft(diaryPage)).toBe(stopped);
    await diaryPage.mouse.up();
  });

  test('releasing stops the scrolling', async ({ diaryPage }) => {
    const from = await pointAt(diaryPage, '06:00');
    await pressAndMove(diaryPage, from, { x: PAST_THE_RIGHT_EDGE });
    await expect.poll(() => scrollLeft(diaryPage)).toBeGreaterThan(100);

    await diaryPage.mouse.up();
    const stopped = await scrollLeft(diaryPage);
    await diaryPage.waitForTimeout(600);

    expect(await scrollLeft(diaryPage)).toBe(stopped);
  });
});
