import { test, expect } from '../fixtures';
import type { Locator, Page } from '@playwright/test';
import { editTime } from '../edit-entry/helpers';
import {
  EVENING,
  panel,
  savedEntries,
  times,
  focusedName,
  reachSlot,
  saveEntryAt,
} from './helpers';

// docs/design/flows/keyboard-interaction.md, key map "On slot": Enter creates the default
// block and opens the panel, whose time fields set any other length; Escape cancels. Choosing an Activity and saving by keyboard is create-entry/keyboard.spec.ts.
test.describe('creating an Entry from a slot with the keyboard', () => {
  test.use({ clockAt: EVENING });
  test.skip(
    ({ isMobile }) => isMobile,
    'a physical keyboard; the phone has no keyboard of its own'
  );

  const slotName = (time: string) => `Add entry at ${time}, Primary activity`;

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

  test.beforeEach(async ({ diaryPage }) => {
    // one Entry, so that the Timeline's keyboard is the one in use and there is a stop to rove from
    await saveEntryAt(diaryPage, '06:00');
    await diaryPage.keyboard.press('Escape');
    await reachSlot(diaryPage, '09:00');
    expect(await focusedName(diaryPage)).toBe(slotName('09:00'));
  });

  test('Escape cancels it: nothing is stored and focus is back on the slot', async ({
    diaryPage,
  }) => {
    const before = await savedEntries(diaryPage);
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).toHaveClass(/active/);

    await diaryPage.keyboard.press('Escape'); // the Activity list
    await diaryPage.keyboard.press('Escape'); // the panel

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual(before);
    expect(await focusedName(diaryPage)).toBe(slotName('09:00'));
  });

  // #474: creating from a slot is Enter alone; there is no Space-then-extend mode
  test('Space does nothing on a slot, and Shift+arrow moves focus like an arrow', async ({
    diaryPage,
  }) => {
    const before = await savedEntries(diaryPage);

    await diaryPage.keyboard.press('Space');
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await focusedName(diaryPage)).toBe(slotName('09:00'));

    await diaryPage.keyboard.press('Shift+ArrowRight');
    expect(await focusedName(diaryPage)).toBe(slotName('09:10'));
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  test("a longer block is made with the panel's end time, from the keyboard alone", async ({
    diaryPage,
  }) => {
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage).locator('#endTime')).toHaveValue('09:30'); // the default block

    await editTime(diaryPage, 'end', '10:00');
    await diaryPage.locator('el-details-panel [role="combobox"]').focus();
    await diaryPage.keyboard.press('ArrowDown');
    await diaryPage.keyboard.press('ArrowDown');
    await diaryPage.keyboard.press('Enter');
    await tabTo(diaryPage, panel(diaryPage).locator('.btn-save-btn'));
    await diaryPage.keyboard.press('Enter');

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await times(diaryPage)).toEqual(['06:00-06:30', '09:00-10:00']);
  });
});
