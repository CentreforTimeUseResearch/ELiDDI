import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  saveButton,
  saveEntryAt,
  entryButton,
  openEntryAt,
  expectPanelTimes,
  deleteButton,
} from './helpers';

// docs/design/flows/edit-entry.md, "Opening an Entry".
test.describe('opening an Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse and keyboard; the phone layout has its own specs');

  test('a click opens it with its values, ready to save or delete', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await openEntryAt(diaryPage, '06:10');

    await expectPanelTimes(diaryPage, '06:00', '06:30');
    await expect(panel(diaryPage).locator('[role="combobox"]')).toHaveValue('sleeping');
    await expect(panel(diaryPage).locator('#duration-hours')).toHaveValue('0');
    await expect(panel(diaryPage).locator('#duration-minutes')).toHaveValue('30');
    await expect(saveButton(diaryPage)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(deleteButton(diaryPage)).toBeVisible();
  });

  test('with two Entries, a click opens the one clicked and changes nothing else', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');

    await openEntryAt(diaryPage, '06:10');

    await expectPanelTimes(diaryPage, '06:00', '06:30');
    await expect(entryButton(diaryPage, '06:00', '06:30')).toBeVisible();
    await expect(entryButton(diaryPage, '07:00', '07:30')).toBeVisible();
  });

  test('Enter on a focused Entry opens it with focus in the Activity field', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');

    await entryButton(diaryPage, '06:00', '06:30').focus();
    await diaryPage.keyboard.press('Enter');

    await expectPanelTimes(diaryPage, '06:00', '06:30');
    await expect(panel(diaryPage).locator('[role="combobox"]')).toBeFocused();
  });
});
