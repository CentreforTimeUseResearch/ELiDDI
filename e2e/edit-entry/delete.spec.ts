import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  savedEntries,
  saveEntryAt,
  entryButton,
  openEntryAt,
  deleteButton,
} from './helpers';

// docs/design/flows/edit-entry.md, "Deleting": the question is asked in the
// panel (never a browser dialog) and the answer to "Delete" is the one that
// needs a second, deliberate press.
test.describe('deleting an Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse and keyboard; the phone layout has its own specs');

  const question = (page: Page) => panel(page).getByRole('group', { name: /Delete this entry/ });
  const confirmButton = (page: Page) => panel(page).locator('.btn-confirm-delete-btn');
  const keepButton = (page: Page) => panel(page).locator('.btn-keep-btn');
  const gapSlot = (page: Page) =>
    page.getByRole('button', { name: 'Add entry at 06:00, Primary activity' });

  test.beforeEach(async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');
  });

  test('Delete asks in the panel, with "Keep it" focused and no browser dialog', async ({
    diaryPage,
  }) => {
    let dialogs = 0;
    diaryPage.on('dialog', () => dialogs++);
    await openEntryAt(diaryPage, '06:10');

    await deleteButton(diaryPage).click();

    await expect(question(diaryPage)).toBeVisible();
    await expect(question(diaryPage)).toContainText("This can't be undone.");
    await expect(confirmButton(diaryPage)).toBeVisible();
    await expect(keepButton(diaryPage)).toBeFocused();
    expect(dialogs).toBe(0);
  });

  test('"Keep it" and Escape each go back to the panel, with nothing removed', async ({
    diaryPage,
  }) => {
    await openEntryAt(diaryPage, '06:10');
    const before = await savedEntries(diaryPage);

    await deleteButton(diaryPage).click();
    await keepButton(diaryPage).click();
    await expect(question(diaryPage)).toBeHidden();
    await expect(deleteButton(diaryPage)).toBeFocused();

    await deleteButton(diaryPage).click();
    await expect(question(diaryPage)).toBeVisible();
    await diaryPage.keyboard.press('Escape');
    await expect(question(diaryPage)).toBeHidden();
    await expect(deleteButton(diaryPage)).toBeFocused();

    await expect(panel(diaryPage)).toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  test('confirming removes only that Entry and leaves focus on the gap it left', async ({
    diaryPage,
  }) => {
    await openEntryAt(diaryPage, '06:10');

    await deleteButton(diaryPage).click();
    await confirmButton(diaryPage).click();

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect((await savedEntries(diaryPage)).map((entry) => entry.startOffsetMins)).toEqual([180]);
    await expect(gapSlot(diaryPage)).toBeFocused();

    await diaryPage.reload();
    await expect(entryButton(diaryPage, '07:00', '07:30')).toBeVisible();
    await expect(entryButton(diaryPage, '06:00', '06:30')).toHaveCount(0);
  });

  test('by keyboard it is the same, with focus on the gap slot', async ({ diaryPage }) => {
    await entryButton(diaryPage, '06:00', '06:30').focus();
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).toHaveClass(/active/);

    await deleteButton(diaryPage).focus();
    await diaryPage.keyboard.press('Enter');
    await expect(keepButton(diaryPage)).toBeFocused();
    await diaryPage.keyboard.press('Shift+Tab');
    await expect(confirmButton(diaryPage)).toBeFocused();
    await diaryPage.keyboard.press('Enter');

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect((await savedEntries(diaryPage)).map((entry) => entry.startOffsetMins)).toEqual([180]);
    await expect(gapSlot(diaryPage)).toBeFocused();
  });
});
