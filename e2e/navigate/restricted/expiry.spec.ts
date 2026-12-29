import { test, expect } from '../../fixtures';
import { RESTRICTED_URL, WEDNESDAY, seedDiaries, storedDays, currentDay } from './helpers';

// docs/design/flows/navigate.md, "Expiry": an incomplete Diary whose deadline has passed
// (the start of Diary day D+3, 04:00) is deleted from this device when the diary next
// opens, a completed Diary never is, and the Respondent starts again on a permitted day.
test.use({ baseURL: RESTRICTED_URL, clockAt: WEDNESDAY });

test.describe('a day past its deadline', () => {
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  test('is gone when the diary opens, and the days still in time stay', async ({ diaryPage }) => {
    // the 10th's deadline was 04:00 on the 13th; the 16th's is 04:00 on the 19th
    await seedDiaries(
      diaryPage,
      {
        '2026-06-10': { primary: [[120, 150]], status: 0 },
        '2026-06-16': { primary: [[120, 150]], status: 0 },
      },
      '2026-06-16'
    );

    expect(await storedDays(diaryPage)).toEqual({ '2026-06-16': 0 });
    expect(await currentDay(diaryPage)).toBe('2026-06-16');
  });

  test('is named in the notice only for the days that remain', async ({ diaryPage }) => {
    await seedDiaries(
      diaryPage,
      {
        '2026-06-10': { primary: [[120, 150]], status: 0 },
        '2026-06-16': { primary: [[120, 150]], status: 0 },
      },
      '2026-06-16'
    );

    await expect(diaryPage.locator('.deadline-notice')).toContainText(
      'Tuesday 16 June will be deleted at 04:00 on Friday 19 June unless you complete it.'
    );
    await expect(diaryPage.locator('.deadline-notice')).not.toContainText('10 June');
  });

  test('is never deleted when it is complete, however old', async ({ diaryPage }) => {
    await seedDiaries(
      diaryPage,
      {
        '2026-06-08': { primary: [[120, 150]], status: 100 },
        '2026-06-16': { primary: [[120, 150]], status: 0 },
      },
      '2026-06-16'
    );

    expect(await storedDays(diaryPage)).toEqual({ '2026-06-08': 100, '2026-06-16': 0 });
  });

  test('is deleted while the diary is open, once its deadline passes', async ({ diaryPage }) => {
    await seedDiaries(
      diaryPage,
      { '2026-06-17': { primary: [[120, 150]], status: 0 } },
      '2026-06-17'
    );
    expect(await storedDays(diaryPage)).toEqual({ '2026-06-17': 0 });

    await diaryPage.clock.fastForward(72 * 60 * 60 * 1000); // past 04:00 on the 20th

    await expect.poll(() => storedDays(diaryPage)).not.toHaveProperty('2026-06-17');
  });
});
