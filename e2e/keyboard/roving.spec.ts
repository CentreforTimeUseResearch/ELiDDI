import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  saveEntryAt,
  entryButton,
  rovingStop,
  focusedName,
  focusIsOnStopIn,
  reachSlot,
  press,
} from './helpers';

// docs/design/flows/keyboard-interaction.md, states 1-3 and the key map: one Tab
// stop per Timeline, arrow keys between its slots and Entries, Home/End and
// PageUp/PageDown, and a focus ring that shows while the keyboard is used.
test.describe('moving around a Timeline with the keyboard', () => {
  test.use({ clockAt: EVENING });
  test.skip(
    ({ isMobile }) => isMobile,
    'a physical keyboard; the phone has no keyboard of its own'
  );

  const slotName = (time: string) => `Add entry at ${time}, Primary activity`;
  const SLEEPING = 'sleeping, 06:00 to 06:30, Primary activity';

  test.beforeEach(async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await diaryPage.keyboard.press('Escape'); // nothing selected
    await entryButton(diaryPage, '06:00', '06:30').focus();
  });

  // #473: a Timeline's `svg` takes a stop of its own, before the slot or Entry
  test.fixme('each Timeline is a single Tab stop (#473)', async ({ diaryPage }) => {
    await diaryPage.locator('[role="tab"][aria-selected="true"]').focus();

    await diaryPage.keyboard.press('Tab');
    expect(await focusIsOnStopIn(diaryPage, 'Primary activity')).toBe(true);

    await diaryPage.keyboard.press('Tab');
    expect(await focusIsOnStopIn(diaryPage, 'Secondary activity')).toBe(true);
  });

  test('the arrow keys go to the next and previous slot or Entry', async ({ diaryPage }) => {
    await diaryPage.keyboard.press('ArrowLeft');
    expect(await focusedName(diaryPage)).toBe(slotName('05:50'));
    await diaryPage.keyboard.press('ArrowLeft');
    expect(await focusedName(diaryPage)).toBe(slotName('05:40'));

    await press(diaryPage, 'ArrowRight', 'ArrowRight'); // back onto the Entry
    expect(await focusedName(diaryPage)).toBe(SLEEPING);
    await diaryPage.keyboard.press('ArrowRight'); // an Entry is one stop: the slot after it
    expect(await focusedName(diaryPage)).toBe(slotName('06:30'));
  });

  test('the Timeline has one roving stop, wherever focus has moved to', async ({ diaryPage }) => {
    await press(diaryPage, 'ArrowRight', 'ArrowRight');

    await expect(rovingStop(diaryPage)).toHaveCount(1);
    await expect(rovingStop(diaryPage)).toHaveAttribute('aria-label', slotName('06:40'));
  });

  test('Home and End go to the first and last slot of the day, from a slot or an Entry', async ({
    diaryPage,
  }) => {
    await diaryPage.keyboard.press('End');
    expect(await focusedName(diaryPage)).toBe(slotName('03:50'));
    await diaryPage.keyboard.press('Home');
    expect(await focusedName(diaryPage)).toBe(slotName('04:00'));

    await reachSlot(diaryPage, '09:00');
    await diaryPage.keyboard.press('End');
    expect(await focusedName(diaryPage)).toBe(slotName('03:50'));
  });

  test('PageDown and PageUp move an hour, and stop at the end of the day', async ({
    diaryPage,
  }) => {
    await press(diaryPage, 'Home', 'PageDown');
    expect(await focusedName(diaryPage)).toBe(slotName('05:00'));
    await diaryPage.keyboard.press('PageUp');
    expect(await focusedName(diaryPage)).toBe(slotName('04:00'));

    await press(diaryPage, 'End', 'PageDown');
    expect(await focusedName(diaryPage)).toBe(slotName('03:50')); // nowhere further to go
    await diaryPage.keyboard.press('PageUp');
    expect(await focusedName(diaryPage)).toBe(slotName('02:50'));
  });

  test('Up and Down do nothing on a horizontal Timeline', async ({ diaryPage }) => {
    await press(diaryPage, 'ArrowDown', 'ArrowUp');

    expect(await focusedName(diaryPage)).toBe(SLEEPING);
  });

  const focusRing = (page: Page) => page.locator('[data-part="focus-ring"] > *');

  test('a ring shows round what has focus while the keyboard is used', async ({ diaryPage }) => {
    await diaryPage.keyboard.press('ArrowLeft');

    await expect(focusRing(diaryPage).first()).toBeVisible();
  });

  test('and is gone once the mouse takes over', async ({ diaryPage }) => {
    await diaryPage.keyboard.press('ArrowLeft');
    await expect(focusRing(diaryPage).first()).toBeVisible();

    await diaryPage.mouse.click(5, 600);

    await expect(focusRing(diaryPage)).toHaveCount(0);
  });
});
