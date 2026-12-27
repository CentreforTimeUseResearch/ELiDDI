import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  savedEntries,
  saveEntryAt,
  entryButton,
  expectPanelTimes,
} from './helpers';
import { chooseFirstActivityAndSave, paint, pointAt } from '../create-entry/helpers';

// docs/design/flows/edit-entry.md: on a multiple-choice Dimension (Who, the
// fourth) Entries may overlap, and each can be opened.
const WHO = 3;

test.describe('overlapping Entries on a multiple-choice Dimension', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse and keyboard; the phone layout has its own specs');

  test.beforeEach(async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '08:00', WHO);
    // press on free time at 08:40 and drag back to 08:10: 08:10-08:50, over the first
    await paint(diaryPage, '08:40', '08:10', WHO);
    await expect(panel(diaryPage)).toHaveClass(/active/);
    await chooseFirstActivityAndSave(diaryPage);
  });

  test('both are kept, and each opens by keyboard', async ({ diaryPage }) => {
    expect(
      (await savedEntries(diaryPage, WHO)).map((e) => [e.startOffsetMins, e.endOffsetMins]).sort()
    ).toEqual([
      [240, 270],
      [250, 290],
    ]);

    await entryButton(diaryPage, '08:00', '08:30').focus();
    await diaryPage.keyboard.press('Enter');
    await expectPanelTimes(diaryPage, '08:00', '08:30');

    await diaryPage.keyboard.press('Escape');
    if (await panel(diaryPage).evaluate((el) => el.classList.contains('active'))) {
      await diaryPage.keyboard.press('Escape');
    }
    await expect(panel(diaryPage)).not.toHaveClass(/active/);

    await entryButton(diaryPage, '08:10', '08:50').focus();
    await diaryPage.keyboard.press('Enter');
    await expectPanelTimes(diaryPage, '08:10', '08:50');
  });

  test('a click beyond the end of the lower one opens the upper', async ({ diaryPage }) => {
    const beyond = await pointAt(diaryPage, '08:30', WHO);
    await diaryPage.mouse.click(beyond.x, beyond.y);
    await expectPanelTimes(diaryPage, '08:10', '08:50');
  });

  // #424: the flow draws overlapping Entries side by side; they are stacked, so
  // the covered part of the lower one cannot be clicked.
  test.fixme('are drawn side by side, so neither covers the other (#424)', async ({
    diaryPage,
  }) => {
    const boxes = await Promise.all(
      [
        ['08:00', '08:30'],
        ['08:10', '08:50'],
      ].map(([start, end]) => entryButton(diaryPage, start, end).boundingBox())
    );
    const [lower, upper] = boxes.map((box) => box!);
    const overlapsVertically = lower.y < upper.y + upper.height && upper.y < lower.y + lower.height;
    const overlapsHorizontally = lower.x < upper.x + upper.width && upper.x < lower.x + lower.width;
    expect(overlapsVertically && overlapsHorizontally).toBe(false);
  });
});
