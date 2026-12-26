import { test, expect } from '../fixtures';
import { clickAt, paint, panel, draftHandles, expectPanelTimes } from './helpers';

// docs/design/flows/create-entry.md, state 4: on the current day a block stops
// at "now". The clock is fixed at 07:00, so the visible morning has both sides.
test.describe('the limit at "now"', () => {
  test.use({ clockAt: '2026-06-15T07:00:00' });
  test.skip(({ isMobile }) => isMobile, 'a mouse gesture; touch has its own specs');

  test('a click shortly before now makes a block cut short at now', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:40');

    await expectPanelTimes(diaryPage, '06:40', '07:00');
  });

  test('a drag towards the future stops at now', async ({ diaryPage }) => {
    await paint(diaryPage, '06:20', '08:00');

    await expectPanelTimes(diaryPage, '06:20', '07:00');
  });

  test('a click in the future makes nothing', async ({ diaryPage }) => {
    await clickAt(diaryPage, '08:00');

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(draftHandles(diaryPage)).toHaveCount(0);
  });

  test('another day has no such limit', async ({ diaryPage }) => {
    await diaryPage.getByRole('button', { name: /^Previous day/ }).click();

    await clickAt(diaryPage, '08:00');

    await expectPanelTimes(diaryPage, '08:00', '08:30');
  });
});
