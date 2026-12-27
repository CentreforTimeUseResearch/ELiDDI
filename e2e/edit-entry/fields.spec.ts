import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  saveButton,
  savedEntries,
  saveEntryAt,
  entryButton,
  openEntryAt,
  editTime,
  expectPanelTimes,
} from './helpers';

// docs/design/flows/edit-entry.md, "Editing": start, end and duration stay consistent.
test.describe('the time fields of an open Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'typing into fields; the phone layout has its own specs');

  const hours = (page: Page) => panel(page).locator('#duration-hours');
  const minutes = (page: Page) => panel(page).locator('#duration-minutes');

  test.beforeEach(async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');
  });

  test('a later end lengthens the duration', async ({ diaryPage }) => {
    await editTime(diaryPage, 'end', '06:50');

    await expectPanelTimes(diaryPage, '06:00', '06:50');
    await expect(hours(diaryPage)).toHaveValue('0');
    await expect(minutes(diaryPage)).toHaveValue('50');
  });

  test('a new duration moves the end', async ({ diaryPage }) => {
    await minutes(diaryPage).fill('20');
    await minutes(diaryPage).blur();

    await expectPanelTimes(diaryPage, '06:00', '06:20');
  });

  test('an earlier start lengthens the duration', async ({ diaryPage }) => {
    await editTime(diaryPage, 'start', '05:30');

    await expectPanelTimes(diaryPage, '05:30', '06:30');
    await expect(hours(diaryPage)).toHaveValue('1');
    await expect(minutes(diaryPage)).toHaveValue('0');
  });
});

// #425: the field and the Entry say the same Activity, whatever Escape does
test.describe('Escape in the Activity field', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a keyboard');

  test('leaves the chosen Activity showing, and Save keeps it', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await entryButton(diaryPage, '06:00', '06:30').focus();
    await diaryPage.keyboard.press('Enter'); // focus in the field, its list open
    const field = panel(diaryPage).locator('[role="combobox"]');
    await expect(field).toBeFocused();

    await diaryPage.keyboard.press('Escape');

    await expect(panel(diaryPage)).toHaveClass(/active/); // the first Escape closed the list
    await expect(field).toHaveValue('sleeping');
    await saveButton(diaryPage).click();
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect((await savedEntries(diaryPage))[0].activity).toBe('sleeping');
  });

  test('drops typed search text and shows the chosen Activity again', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await entryButton(diaryPage, '06:00', '06:30').focus();
    await diaryPage.keyboard.press('Enter');
    const field = panel(diaryPage).locator('[role="combobox"]');
    await field.fill('wal');

    await diaryPage.keyboard.press('Escape');

    await expect(field).toHaveValue('sleeping');
  });
});
