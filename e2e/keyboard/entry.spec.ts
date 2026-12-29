import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { EVENING, saveEntryAt, entryButton, panel, savedEntries, focusedName } from './helpers';

// docs/design/flows/keyboard-interaction.md, key map and state 7: Enter on an Entry opens
// the details panel and Escape returns focus to the Entry; Delete or Backspace on an
// Entry asks to delete it.
test.describe('acting on an Entry from the keyboard', () => {
  test.use({ clockAt: EVENING });
  test.skip(
    ({ isMobile }) => isMobile,
    'a physical keyboard; the phone has no keyboard of its own'
  );

  const SLEEPING = 'sleeping, 06:00 to 06:30, Primary activity';
  const activityList = (page: Page) => panel(page).locator('#activity-picker-popover');

  test.beforeEach(async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await diaryPage.keyboard.press('Escape'); // nothing selected
    await entryButton(diaryPage, '06:00', '06:30').focus();
  });

  test('Enter opens it in the panel, with focus in the Activity field', async ({ diaryPage }) => {
    await diaryPage.keyboard.press('Enter');

    await expect(panel(diaryPage)).toHaveClass(/active/);
    await expect(panel(diaryPage).locator('[role="combobox"]')).toBeFocused();
    await expect(panel(diaryPage).locator('#startTime')).toHaveValue('06:00');
    await expect(panel(diaryPage).locator('#endTime')).toHaveValue('06:30');
  });

  test('Escape closes the Activity list first, and the panel next, and focus is back on the Entry', async ({
    diaryPage,
  }) => {
    await diaryPage.keyboard.press('Enter');
    await expect(
      activityList(diaryPage).evaluate((el) => el.matches(':popover-open'))
    ).resolves.toBe(true);

    await diaryPage.keyboard.press('Escape');
    expect(await activityList(diaryPage).evaluate((el) => el.matches(':popover-open'))).toBe(false);
    await expect(panel(diaryPage)).toHaveClass(/active/); // the list went, not the panel

    await diaryPage.keyboard.press('Escape');
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await focusedName(diaryPage)).toBe(SLEEPING);
  });

  // #475: nothing handles these keys
  for (const key of ['Delete', 'Backspace']) {
    test.fixme(`${key} asks to delete it (#475)`, async ({ diaryPage }) => {
      const before = await savedEntries(diaryPage);

      await diaryPage.keyboard.press(key);

      await expect(panel(diaryPage).locator('.btn-confirm-delete-btn')).toBeVisible();
      expect(await savedEntries(diaryPage)).toEqual(before); // asked, not yet deleted
    });
  }
});
