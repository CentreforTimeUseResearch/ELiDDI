import { test, expect } from '../fixtures';
import {
  EVENING,
  clickAt,
  paint,
  panel,
  saveButton,
  draftHandles,
  expectPanelTimes,
  chooseFirstActivityAndSave,
} from './helpers';

// docs/design/flows/create-entry.md: "A plain click or tap ... creates a
// default-length block (30 minutes, proposed) starting at the clicked slot,
// clamped to free space, and goes straight to state 5."
test.describe('a plain click on empty time', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse click; taps have their own specs');

  test('makes a 30-minute block and opens the panel, Save waiting for an activity', async ({
    diaryPage,
  }) => {
    await clickAt(diaryPage, '06:00');

    await expectPanelTimes(diaryPage, '06:00', '06:30');
    await expect(saveButton(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    await expect(panel(diaryPage).locator('.save-hint')).toHaveText('Choose an activity');
  });

  test('is cut short by the Entry after it', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:20');
    await chooseFirstActivityAndSave(diaryPage);

    await clickAt(diaryPage, '06:00');

    await expectPanelTimes(diaryPage, '06:00', '06:20');
  });

  test('on the block itself leaves it as it is', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await expectPanelTimes(diaryPage, '06:00', '06:30');

    await clickAt(diaryPage, '06:10');

    await expectPanelTimes(diaryPage, '06:00', '06:30');
    await expect(draftHandles(diaryPage)).toHaveCount(2);
  });

  test('after a drag does not make a second block', async ({ diaryPage }) => {
    await paint(diaryPage, '06:00', '07:00');

    await expectPanelTimes(diaryPage, '06:00', '07:10');
    await expect(draftHandles(diaryPage)).toHaveCount(2);
  });
});
