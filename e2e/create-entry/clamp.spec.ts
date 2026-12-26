import { test, expect } from '../fixtures';
import {
  EVENING,
  clickAt,
  paint,
  expectPanelTimes,
  chooseFirstActivityAndSave,
  savedEntries,
  expectNoOverlap,
} from './helpers';

// docs/design/flows/create-entry.md, state 4: on a single-choice Dimension a
// block stops at the nearest existing Entry; on a multiple-choice one it may
// overlap. Primary activity is single-choice, Who (the fourth Dimension) is
// multiple-choice (config/config.json).
const WHO = 3;

test.describe('limits from a neighbouring Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch painting has its own specs');

  test.beforeEach(async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await chooseFirstActivityAndSave(diaryPage); // an Entry at 06:00-06:30
  });

  test('a drag from the left stops where the Entry starts', async ({ diaryPage }) => {
    await paint(diaryPage, '05:00', '08:00');

    await expectPanelTimes(diaryPage, '05:00', '06:00');
  });

  test('a drag from the right stops where the Entry ends', async ({ diaryPage }) => {
    await paint(diaryPage, '08:00', '05:00');

    await expectPanelTimes(diaryPage, '06:30', '08:10');
  });

  test('the saved Entry is not touched, and nothing overlaps it', async ({ diaryPage }) => {
    const before = await savedEntries(diaryPage);

    await paint(diaryPage, '05:00', '08:00');
    await expectPanelTimes(diaryPage, '05:00', '06:00');
    await chooseFirstActivityAndSave(diaryPage);

    const after = await savedEntries(diaryPage);
    expect(after).toHaveLength(2);
    expect(after).toContainEqual(before[0]);
    expectNoOverlap(after);
  });
});

test.describe('a multiple-choice Dimension', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch painting has its own specs');

  test('lets a block overlap an Entry', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00', WHO);
    await chooseFirstActivityAndSave(diaryPage);
    expect(await savedEntries(diaryPage, WHO)).toHaveLength(1);

    await paint(diaryPage, '05:00', '08:00', WHO);

    await expectPanelTimes(diaryPage, '05:00', '08:10');
  });
});
