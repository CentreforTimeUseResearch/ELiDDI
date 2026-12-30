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
  const activityList = (page: Page) => panel(page).locator('.activity-picker-popover');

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

  // #475: Delete and Backspace on a focused Entry ask the question the panel's Delete asks
  const question = (page: Page) => panel(page).getByRole('group', { name: /Delete this entry/ });
  const keepButton = (page: Page) => panel(page).locator('.btn-keep-btn');
  const confirmButton = (page: Page) => panel(page).locator('.btn-confirm-delete-btn');

  for (const key of ['Delete', 'Backspace']) {
    test(
      key + ' asks to delete it, with "Keep it" focused and nothing deleted yet (#475)',
      async ({ diaryPage }) => {
        const before = await savedEntries(diaryPage);

        await diaryPage.keyboard.press(key);

        await expect(panel(diaryPage)).toHaveClass(/active/);
        await expect(question(diaryPage)).toBeVisible();
        await expect(keepButton(diaryPage)).toBeFocused();
        expect(await savedEntries(diaryPage)).toEqual(before);
      }
    );
  }

  test('"Delete it" removes the Entry and leaves focus on the gap it left (#475)', async ({
    diaryPage,
  }) => {
    await diaryPage.keyboard.press('Delete');
    await diaryPage.keyboard.press('Shift+Tab'); // "Delete it" comes just before "Keep it"
    await expect(confirmButton(diaryPage)).toBeFocused();

    await diaryPage.keyboard.press('Enter');

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual([]);
    expect(await focusedName(diaryPage)).toBe('Add entry at 06:00, Primary activity');
  });

  test('Escape from the question keeps the Entry, and a second Escape closes the panel (#475)', async ({
    diaryPage,
  }) => {
    const before = await savedEntries(diaryPage);
    await diaryPage.keyboard.press('Delete');
    await expect(question(diaryPage)).toBeVisible();

    await diaryPage.keyboard.press('Escape');
    await expect(question(diaryPage)).toBeHidden();
    await expect(panel(diaryPage)).toHaveClass(/active/);

    await diaryPage.keyboard.press('Escape');
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual(before);
    expect(await focusedName(diaryPage)).toBe(SLEEPING);
  });
});
