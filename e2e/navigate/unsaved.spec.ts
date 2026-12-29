import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  saveEntryAt,
  openEntryAt,
  editTime,
  leavePrompt,
  savedEntries,
  currentDay,
  previousDay,
  nextDay,
  openDatePicker,
  datePicker,
} from './helpers';

// docs/design/flows/navigate.md, "Unsaved panel edits prompt to save or discard before the day
// changes" and the criterion that unsaved edits are never lost silently by navigating.
// (Previous day with "Keep editing" is in edit-entry/leave.spec.ts.)
test.describe('changing the day with an edit in the panel', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'the desktop top bar; the phone has its own specs');

  const keep = (page: Page) => leavePrompt(page).locator('.btn-leave-keep');
  const discard = (page: Page) => leavePrompt(page).locator('.btn-leave-discard');
  const saveAndLeave = (page: Page) => leavePrompt(page).locator('.btn-leave-save');
  const ends = async (page: Page) =>
    (await savedEntries(page)).map((entry) => entry.endOffsetMins).sort();

  /** An Entry 06:00-06:30 open with its end edited to 06:50, not saved. */
  async function editedEntry(page: Page) {
    await saveEntryAt(page, '06:00');
    await openEntryAt(page, '06:10');
    await editTime(page, 'end', '06:50');
  }

  test('"Discard" goes on to the other day and drops the edit', async ({ diaryPage }) => {
    await editedEntry(diaryPage);

    await previousDay(diaryPage).click();
    await expect(leavePrompt(diaryPage)).toBeVisible();
    expect(await currentDay(diaryPage)).toBe('2026-06-15'); // not yet
    await discard(diaryPage).click();

    expect(await currentDay(diaryPage)).toBe('2026-06-14');
    await nextDay(diaryPage).click();
    expect(await ends(diaryPage)).toEqual([150]); // the 06:30 end, not 06:50
  });

  test('"Save" saves the edit, then goes on to the other day', async ({ diaryPage }) => {
    await editedEntry(diaryPage);

    await previousDay(diaryPage).click();
    await saveAndLeave(diaryPage).click();

    expect(await currentDay(diaryPage)).toBe('2026-06-14');
    await nextDay(diaryPage).click();
    expect(await ends(diaryPage)).toEqual([170]); // 06:50
  });

  test('the date picker asks too, and "Keep editing" stays on the day with the edit', async ({
    diaryPage,
  }) => {
    await editedEntry(diaryPage);
    const picker = await openDatePicker(diaryPage);

    await picker.locator('input[type="date"]').fill('2026-06-12');

    await expect(leavePrompt(diaryPage)).toBeVisible();
    expect(await currentDay(diaryPage)).toBe('2026-06-15');
    await keep(diaryPage).click();
    await expect(diaryPage.locator('el-details-panel #endTime')).toHaveValue('06:50');
    expect(await ends(diaryPage)).toEqual([150]);
    await expect(datePicker(diaryPage)).toBeHidden();
  });

  test('with nothing changed, the day changes with no question', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');

    await previousDay(diaryPage).click();

    await expect(leavePrompt(diaryPage)).toBeHidden();
    expect(await currentDay(diaryPage)).toBe('2026-06-14');
  });
});
