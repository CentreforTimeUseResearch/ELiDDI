import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  entryButton,
  savedEntries,
  times,
  focusedName,
  focusIsOnStopIn,
  reachSlot,
} from './helpers';

// docs/design/flows/keyboard-interaction.md, acceptance criteria: every action can be done
// with the keyboard alone, and a screen reader user can create, edit, move, resize and
// delete an Entry end to end; focus is never lost.
test.describe('the whole journey with the keyboard alone', () => {
  test.use({ clockAt: EVENING });
  test.skip(
    ({ isMobile }) => isMobile,
    'a physical keyboard; the phone has no keyboard of its own'
  );

  const field = (page: Page) => panel(page).locator('[role="combobox"]');

  /** Tab until `target` has focus: the way a keyboard user reaches a button. */
  async function tabTo(page: Page, target: Locator) {
    for (let presses = 0; presses < 25; presses++) {
      if (await target.evaluate((element) => element === document.activeElement)) {
        return;
      }
      await page.keyboard.press('Tab');
    }
    throw new Error('Tab never reached the control');
  }

  /** Pick the second Activity in the open list, the way the create specs do. */
  async function chooseAnActivity(page: Page, downs: number) {
    for (let press = 0; press < downs; press++) {
      await page.keyboard.press('ArrowDown');
    }
    await page.keyboard.press('Enter');
    await expect(field(page)).not.toHaveValue('');
  }

  test('create, edit, move, resize and delete an Entry', async ({ diaryPage }) => {
    // reach the Primary Timeline by Tab, as a keyboard user does
    for (
      let presses = 0;
      presses < 25 && !(await focusIsOnStopIn(diaryPage, 'Primary activity'));
      presses++
    ) {
      await diaryPage.keyboard.press('Tab');
    }
    expect(await focusIsOnStopIn(diaryPage, 'Primary activity')).toBe(true);

    // create: to 06:00, Enter, an Activity, Save
    await reachSlot(diaryPage, '06:00');
    expect(await focusedName(diaryPage)).toBe('Add entry at 06:00, Primary activity');
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).toHaveClass(/active/);
    await expect(field(diaryPage)).toBeFocused();
    await chooseAnActivity(diaryPage, 2);
    await tabTo(diaryPage, panel(diaryPage).locator('.btn-save-btn'));
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await times(diaryPage)).toEqual(['06:00-06:30']);
    expect(await focusedName(diaryPage)).toMatch(/, 06:00 to 06:30, Primary activity$/);
    const created = (await savedEntries(diaryPage))[0];

    // edit: Enter, another Activity, Save
    await diaryPage.keyboard.press('Enter');
    await expect(field(diaryPage)).toBeFocused();
    await chooseAnActivity(diaryPage, 3);
    await tabTo(diaryPage, panel(diaryPage).locator('.btn-save-btn'));
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    const edited = (await savedEntries(diaryPage))[0];
    expect(edited.activity).not.toBe(created.activity);
    expect(await times(diaryPage)).toEqual(['06:00-06:30']);
    expect(await focusedName(diaryPage)).toMatch(/, 06:00 to 06:30, Primary activity$/);

    // move: Space, three steps later, Enter
    await diaryPage.keyboard.press('Space');
    for (let step = 0; step < 3; step++) {
      await diaryPage.keyboard.press('ArrowRight');
    }
    await diaryPage.keyboard.press('Enter');
    expect(await times(diaryPage)).toEqual(['06:30-07:00']);
    expect(await focusedName(diaryPage)).toMatch(/, 06:30 to 07:00, Primary activity$/);

    // resize: Space, the end edge two steps later, Enter
    await diaryPage.keyboard.press('Space');
    await diaryPage.keyboard.press('Shift+ArrowRight');
    await diaryPage.keyboard.press('Shift+ArrowRight');
    await diaryPage.keyboard.press('Enter');
    expect(await times(diaryPage)).toEqual(['06:30-07:20']);
    expect(await focusedName(diaryPage)).toMatch(/, 06:30 to 07:20, Primary activity$/);

    // delete: Enter, the panel's Delete, then the confirmation ("Keep it" has focus first, so the safe answer is the default)
    await diaryPage.keyboard.press('Enter');
    await diaryPage.keyboard.press('Escape'); // the Activity list, not the panel
    await tabTo(diaryPage, panel(diaryPage).locator('.btn-delete-btn'));
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage).locator('.btn-keep-btn')).toBeFocused();
    await diaryPage.keyboard.press('Shift+Tab'); // "Delete it" comes just before "Keep it"
    await expect(panel(diaryPage).locator('.btn-confirm-delete-btn')).toBeFocused();
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual([]);
    expect(await focusedName(diaryPage)).toBe('Add entry at 06:30, Primary activity'); // the gap it left
    await expect(entryButton(diaryPage, '06:30', '07:20')).toHaveCount(0);
  });

  test('a session of grabs, cancels and shortcuts raises no console errors', async ({
    diaryPage,
  }) => {
    const errors: string[] = [];
    diaryPage.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    diaryPage.on('pageerror', (error) => errors.push(error.message));
    await reachSlot(diaryPage, '06:00');
    await diaryPage.keyboard.press('Enter');
    await chooseAnActivity(diaryPage, 2);
    await tabTo(diaryPage, panel(diaryPage).locator('.btn-save-btn'));
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).not.toHaveClass(/active/);

    await diaryPage.keyboard.press('Space'); // grab, move, cancel
    await diaryPage.keyboard.press('ArrowRight');
    await diaryPage.keyboard.press('Escape');
    await diaryPage.keyboard.press('Space'); // grab, move, Tab away
    await diaryPage.keyboard.press('End');
    await diaryPage.keyboard.press('Tab');
    await entryButton(diaryPage, '06:00', '06:30').focus();
    for (const key of [']', '[', ',', '.', 't', 'Home', 'End', 'PageDown', 'PageUp']) {
      await diaryPage.keyboard.press(key);
    }

    expect(errors).toEqual([]);
  });
});
