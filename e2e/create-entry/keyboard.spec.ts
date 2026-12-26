import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  closeButton,
  saveButton,
  draftHandles,
  expectPanelTimes,
  savedEntries,
  offsetOf,
  clickAt,
  chooseFirstActivityAndSave,
  dragBlock,
} from './helpers';
import type { Page } from '@playwright/test';

// docs/design/flows/create-entry.md, Accessibility: every step is possible by
// keyboard. The slot buttons are a roving set (one per Timeline): arrows move
// along the day, Enter makes the default 30-minute block and opens the panel
// with focus in its Activity field.
const slotButton = (page: Page, time: string) =>
  page.getByRole('button', { name: `Add entry at ${time}, Primary activity` });
const activityField = (page: Page) => panel(page).locator('[role="combobox"]');

/** Tab until `target` has focus, or fail: the way a keyboard user reaches Save. */
async function tabTo(page: Page, target: ReturnType<Page['locator']>) {
  for (let presses = 0; presses < 25; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached the control');
}

async function createByKeyboard(page: Page) {
  await slotButton(page, '04:00').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(slotButton(page, '04:20')).toBeFocused();
  await page.keyboard.press('Enter');
}

test.describe('creating an Entry with the keyboard', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a keyboard path; the mobile project has no keyboard');

  test('Enter on a slot makes a 30-minute block and focus goes to the Activity field', async ({
    diaryPage,
  }) => {
    await createByKeyboard(diaryPage);

    await expectPanelTimes(diaryPage, '04:20', '04:50');
    await expect(activityField(diaryPage)).toBeFocused();
    await expect(draftHandles(diaryPage)).toHaveCount(2);
  });

  test('an Activity can be chosen and saved without the pointer', async ({ diaryPage }) => {
    await createByKeyboard(diaryPage);

    await diaryPage.keyboard.press('ArrowDown');
    await diaryPage.keyboard.press('ArrowDown');
    await diaryPage.keyboard.press('Enter');
    await expect(activityField(diaryPage)).not.toHaveValue('');
    await tabTo(diaryPage, saveButton(diaryPage));
    await diaryPage.keyboard.press('Enter');

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    const entries = await savedEntries(diaryPage);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      startOffsetMins: offsetOf('04:20'),
      endOffsetMins: offsetOf('04:50'),
    });
  });

  // Focus on closing: after Save it is on the new Entry's block, after
  // cancelling on the slot the Entry was started from.
  test('after Save, focus is on the new Entry', async ({ diaryPage }) => {
    await createByKeyboard(diaryPage);
    await diaryPage.keyboard.press('ArrowDown');
    await diaryPage.keyboard.press('ArrowDown');
    await diaryPage.keyboard.press('Enter');
    await tabTo(diaryPage, saveButton(diaryPage));
    await diaryPage.keyboard.press('Enter');

    await expect(
      diaryPage.getByRole('button', { name: /, 04:20 to 04:50, Primary activity$/ })
    ).toBeFocused();
  });

  test('after cancelling, focus is back on the slot it started from', async ({ diaryPage }) => {
    await createByKeyboard(diaryPage);
    await closeButton(diaryPage).focus();
    await diaryPage.keyboard.press('Enter');

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(slotButton(diaryPage, '04:20')).toBeFocused();
  });
});

// A block made with the pointer gets the same focus treatment as one made with
// the keyboard (#398): focus goes into the Activity field when the panel opens,
// and comes back to the Timeline when it closes, without a focus ring.
test.describe('focus after a block made with the pointer', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse click; taps leave focus alone, see touch.spec.ts');

  test('the Activity field has focus when the panel opens', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await expectPanelTimes(diaryPage, '06:00', '06:30');

    await expect(activityField(diaryPage)).toBeFocused();
  });

  test('after Save, focus is on the new Entry, with no focus ring', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await chooseFirstActivityAndSave(diaryPage);

    await expect(
      diaryPage.getByRole('button', { name: /, 06:00 to 06:30, Primary activity$/ })
    ).toBeFocused();
    await expect(diaryPage.locator('[data-part="focus-ring"] rect')).toHaveCount(0);
  });

  test('after cancelling, focus is back on the slot it started from', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await expectPanelTimes(diaryPage, '06:00', '06:30');

    await closeButton(diaryPage).click();

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(slotButton(diaryPage, '06:00')).toBeFocused();
  });

  test('if the block was moved first, focus goes to where it now starts', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await dragBlock(diaryPage, '06:10', '07:10'); // an hour later: 07:00-07:30
    await expectPanelTimes(diaryPage, '07:00', '07:30');

    await chooseFirstActivityAndSave(diaryPage);

    await expect(
      diaryPage.getByRole('button', { name: /, 07:00 to 07:30, Primary activity$/ })
    ).toBeFocused();
  });
});
