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
} from './helpers';

// docs/design/flows/edit-entry.md, "Saving".
test.describe('saving an edit', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse click; the phone layout has its own specs');

  test('a new Activity is one change: same times, new name, kept after a reload', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');

    await panel(diaryPage).locator('[role="combobox"]').click();
    await panel(diaryPage).locator('.activity-button').nth(2).click();
    await saveButton(diaryPage).click();

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(entryButton(diaryPage, '06:00', '06:30')).toHaveAccessibleName(
      /^washing, dressing, 06:00 to 06:30/
    );
    const saved = await savedEntries(diaryPage);
    expect(saved).toHaveLength(1);
    expect([saved[0].startOffsetMins, saved[0].endOffsetMins]).toEqual([120, 150]);

    await diaryPage.reload();
    await expect(entryButton(diaryPage, '06:00', '06:30')).toHaveAccessibleName(
      /^washing, dressing/
    );
  });

  test('a later end moves the block and leaves its neighbour alone', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');
    const neighbour = (await savedEntries(diaryPage)).find((e) => e.startOffsetMins === 180);
    await openEntryAt(diaryPage, '06:10');

    await editTime(diaryPage, 'end', '06:50');
    await saveButton(diaryPage).click();

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    const saved = await savedEntries(diaryPage);
    expect(saved.map((e) => [e.startOffsetMins, e.endOffsetMins]).sort()).toEqual([
      [120, 170],
      [180, 210],
    ]);
    expect(saved.find((e) => e.startOffsetMins === 180)).toEqual(neighbour);
  });

  test('a change puts a completed Diary back to in progress', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await diaryPage.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('state')!);
      stored.state.diaries[stored.state.currentDate].status = 100;
      localStorage.setItem('state', JSON.stringify(stored));
    });
    await diaryPage.reload();
    await openEntryAt(diaryPage, '06:10');

    await editTime(diaryPage, 'end', '06:50');
    await saveButton(diaryPage).click();

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    const status = await diaryPage.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('state')!);
      return stored.state.diaries[stored.state.currentDate].status;
    });
    expect(status).toBe(0);
    await expect(diaryPage.locator('.day-status').first()).toHaveText(/In progress/);
  });
});
