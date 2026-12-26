import { test, expect } from '../fixtures';
import {
  EVENING,
  clickAt,
  panel,
  saveButton,
  offsetOf,
  savedEntries,
  expectNoOverlap,
  chooseFirstActivityAndSave,
} from './helpers';

// docs/design/flows/create-entry.md, state 7: Save is enabled once an Activity
// is chosen; saving turns the block into an Entry and closes the panel.
test.describe('saving a new Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse click; taps have their own specs');

  test('Save waits for an Activity', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await expect(saveButton(diaryPage)).toHaveAttribute('aria-disabled', 'true');

    await panel(diaryPage).locator('[role="combobox"]').click();
    await panel(diaryPage).locator('.activity-button').first().click();

    await expect(saveButton(diaryPage)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(panel(diaryPage).locator('.save-hint')).toBeHidden();
  });

  test('turns the block into an Entry with a name, and closes the panel', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await chooseFirstActivityAndSave(diaryPage);

    const entries = await savedEntries(diaryPage);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      startOffsetMins: offsetOf('06:00'),
      endOffsetMins: offsetOf('06:30'),
    });
    expect(entries[0].activity).not.toBe('');
    await expect(
      diaryPage.getByRole('button', { name: /, 06:00 to 06:30, Primary activity$/ })
    ).toBeVisible();
  });

  test('the Entry is still there after a reload', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await chooseFirstActivityAndSave(diaryPage);
    const saved = await savedEntries(diaryPage);

    await diaryPage.reload();

    expect(await savedEntries(diaryPage)).toEqual(saved);
    await expect(
      diaryPage.getByRole('button', { name: /, 06:00 to 06:30, Primary activity$/ })
    ).toBeVisible();
  });

  test('the Diary is still in progress, and two Entries do not overlap', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await chooseFirstActivityAndSave(diaryPage);
    // not 06:30: the saved Entry keeps its resize handles, and its end handle
    // sits over the next slot (listed in #399)
    await clickAt(diaryPage, '06:40');
    await chooseFirstActivityAndSave(diaryPage);

    const entries = await savedEntries(diaryPage);
    expect(entries).toHaveLength(2);
    expectNoOverlap(entries);
    const status = await diaryPage.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('state')!).state;
      return state.diaries[state.currentDate].status;
    });
    expect(status).toBe(0);
  });
});
