import { test, expect } from '../fixtures';
import { EVENING, paint, panel, expectPanelTimes, savedEntries } from './helpers';

// docs/design/flows/create-entry.md, states 3 and 5. The block runs from the
// slot pressed to the slot released on, both included, so 06:00 -> 07:00 is
// 06:00-07:10.
test.describe('painting a block', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch painting has its own specs');

  test('dragging left to right opens the panel with both times filled in', async ({
    diaryPage,
  }) => {
    await paint(diaryPage, '06:00', '07:00');

    await expectPanelTimes(diaryPage, '06:00', '07:10');
    await expect(panel(diaryPage).locator('#duration-hours')).toHaveValue('1');
    await expect(panel(diaryPage).locator('#duration-minutes')).toHaveValue('10');
  });

  test('dragging right to left paints the same block', async ({ diaryPage }) => {
    await paint(diaryPage, '07:00', '06:00');

    await expectPanelTimes(diaryPage, '06:00', '07:10');
  });

  test('a painted block is not an Entry until it is saved', async ({ diaryPage }) => {
    await paint(diaryPage, '06:00', '07:00');
    await expectPanelTimes(diaryPage, '06:00', '07:10');

    expect(await savedEntries(diaryPage)).toEqual([]);
  });
});
