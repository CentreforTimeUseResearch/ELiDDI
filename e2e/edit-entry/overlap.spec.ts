import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  savedEntries,
  saveEntryAt,
  entryButton,
  expectPanelTimes,
} from './helpers';
import {
  chooseFirstActivityAndSave,
  closeButton,
  paint,
  pointAt,
  timelineZone,
} from '../create-entry/helpers';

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

  test('a click in the overlap opens the Entry in the lane clicked (#424)', async ({
    diaryPage,
  }) => {
    const { x, y: middle } = await pointAt(diaryPage, '08:20', WHO); // 08:20: both are on
    const row = (await timelineZone(diaryPage, WHO).boundingBox())!;
    const lane = (index: number) => row.y + (row.height / 2) * (index + 0.5);
    expect(middle).toBeCloseTo(row.y + row.height / 2); // the middle is the line between them

    await diaryPage.mouse.click(x, lane(0));
    await expectPanelTimes(diaryPage, '08:00', '08:30');

    await closeButton(diaryPage).click();
    await diaryPage.mouse.click(x, lane(1));
    await expectPanelTimes(diaryPage, '08:10', '08:50');
  });

  // #424: the flow draws overlapping Entries side by side, each in its own lane,
  // so neither covers the other
  test('are drawn side by side, so neither covers the other (#424)', async ({ diaryPage }) => {
    const boxes = await Promise.all(
      [
        ['08:00', '08:30'],
        ['08:10', '08:50'],
      ].map(([start, end]) => entryButton(diaryPage, start, end).boundingBox())
    );
    const [lower, upper] = boxes.map((box) => box!);
    // how far the two boxes run into each other along each axis (the selected
    // Entry's outline makes its box a pixel or two bigger, so allow for that)
    const depth = (startA: number, endA: number, startB: number, endB: number) =>
      Math.min(endA, endB) - Math.max(startA, startB);
    const across = depth(lower.y, lower.y + lower.height, upper.y, upper.y + upper.height);
    const along = depth(lower.x, lower.x + lower.width, upper.x, upper.x + upper.width);
    expect(along).toBeGreaterThan(0); // they do overlap in time...
    expect(across).toBeLessThan(3); // ...but not in space
  });
});
