import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  saveButton,
  savedEntries,
  entryButton,
  deleteButton,
  expectPanelTimes,
} from './helpers';
import { chooseFirstActivityAndSave, slotOf } from '../create-entry/helpers';

// The phone layout (specs/edit-entry.md, "Phone layout"): one vertical
// Timeline at a time, a Dimension select in the top bar, a bottom-sheet panel,
// and taps for clicks. 20px per slot.
const SLOT_HEIGHT = 20;

test.describe('editing an Entry on a phone', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => !isMobile, 'the phone layout; the desktop specs cover the rest');

  const zone = (page: Page) => page.locator('el-timeline [data-part="gridline-zone"]').first();
  const dimensionSelect = (page: Page) => page.locator('el-timeline-picker select');

  /** Tap the middle of `time`'s slot as it is on screen now. */
  async function tapAt(page: Page, time: string) {
    const box = (await zone(page).boundingBox())!;
    await page.touchscreen.tap(
      box.x + box.width / 2,
      box.y + slotOf(time) * SLOT_HEIGHT + SLOT_HEIGHT / 2
    );
  }

  /** Make an Entry of 30 minutes at `time` by tap, choose the first Activity, Save. */
  async function saveEntryByTap(page: Page, time: string) {
    await tapAt(page, time);
    await expect(panel(page)).toHaveClass(/active/);
    await chooseFirstActivityAndSave(page);
    await sheetSettled(page);
  }

  /** The sheet has finished sliding up: what it overlaps can be measured. */
  const expectSheetOpen = (page: Page) =>
    expect.poll(() => panel(page).evaluate((el) => el.getBoundingClientRect().y)).toBeLessThan(300);

  /** The sheet slides down for about 300 ms after Save and covers what is under it until it stops: a tap then lands on the sheet. */
  async function sheetSettled(page: Page) {
    const bottom = page.viewportSize()!.height;
    await expect
      .poll(() => panel(page).evaluate((el) => el.getBoundingClientRect().y))
      .toBeGreaterThan(bottom - 160);
  }

  test('a tap opens an Entry with its values, ready to save or delete', async ({ diaryPage }) => {
    await saveEntryByTap(diaryPage, '06:00');

    await tapAt(diaryPage, '06:10');

    await expectPanelTimes(diaryPage, '06:00', '06:30');
    await expect(panel(diaryPage).locator('[role="combobox"]')).toHaveValue('sleeping');
    await expect(saveButton(diaryPage)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(deleteButton(diaryPage)).toBeVisible();
    // a tap leaves focus where it was: moving it into the field would raise the on-screen keyboard
    await expect(panel(diaryPage).locator('[role="combobox"]')).not.toBeFocused();
  });

  test('a new Activity and Save change the one Entry', async ({ diaryPage }) => {
    await saveEntryByTap(diaryPage, '06:00');
    await tapAt(diaryPage, '06:10');

    await panel(diaryPage).locator('[role="combobox"]').click();
    await panel(diaryPage).locator('.activity-button').nth(2).click();
    await saveButton(diaryPage).tap();

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(entryButton(diaryPage, '06:00', '06:30')).toHaveAccessibleName(
      /^washing, dressing, 06:00 to 06:30/
    );
    expect(await savedEntries(diaryPage)).toHaveLength(1);
  });

  test('Delete asks, "Keep it" is focused, and confirming removes the Entry', async ({
    diaryPage,
  }) => {
    await saveEntryByTap(diaryPage, '06:00');
    await saveEntryByTap(diaryPage, '07:00');
    await tapAt(diaryPage, '06:10');

    await deleteButton(diaryPage).tap();
    const question = panel(diaryPage).getByRole('group', { name: /Delete this entry/ });
    await expect(question).toBeVisible();
    await expect(panel(diaryPage).locator('.btn-keep-btn')).toBeFocused();

    await panel(diaryPage).locator('.btn-keep-btn').tap();
    await expect(question).toBeHidden();
    expect(await savedEntries(diaryPage)).toHaveLength(2);

    await deleteButton(diaryPage).tap();
    await panel(diaryPage).locator('.btn-confirm-delete-btn').tap();

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect((await savedEntries(diaryPage)).map((entry) => entry.startOffsetMins)).toEqual([180]);
    await expect(
      diaryPage.getByRole('button', { name: 'Add entry at 06:00, Primary activity' })
    ).toBeFocused();
  });

  // The flow keeps the draft per Dimension: the panel closes on the switch, and
  // tapping the Entry again brings the unsaved edit back (nothing is asked).
  test('an unsaved edit survives switching Dimension and back', async ({ diaryPage }) => {
    await saveEntryByTap(diaryPage, '06:00');
    await tapAt(diaryPage, '06:10');
    await expectSheetOpen(diaryPage);
    const end = panel(diaryPage).locator('#endTime');
    await end.fill('06:50');
    await end.blur();

    await dimensionSelect(diaryPage).selectOption({ label: 'Location' });
    await dimensionSelect(diaryPage).selectOption({ label: 'Primary activity' });
    await tapAt(diaryPage, '06:10');

    await expectPanelTimes(diaryPage, '06:00', '06:50');
  });

  // #440: the "New entry ..." message sits over the sheet's Duration fields.
  test.fixme('the status message does not cover the Duration fields (#440)', async ({
    diaryPage,
  }) => {
    await saveEntryByTap(diaryPage, '06:00');
    await tapAt(diaryPage, '06:10');
    const message = diaryPage.getByRole('status').filter({ hasText: 'New entry' });
    await expect(message).toBeVisible();
    await expectSheetOpen(diaryPage);

    const covers = await Promise.all(
      ['#duration-hours', '#duration-minutes'].map(async (field) => {
        const a = (await message.boundingBox())!;
        const b = (await panel(diaryPage).locator(field).boundingBox())!;
        return a.y < b.y + b.height && b.y < a.y + a.height;
      })
    );
    expect(covers).toEqual([false, false]);
  });
});
