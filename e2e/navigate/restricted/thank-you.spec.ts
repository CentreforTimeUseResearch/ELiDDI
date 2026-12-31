import { test, expect } from '@playwright/test';
import { stubSubmission } from '../../dialogs/helpers';
import {
  VALID_DAY,
  completeButton,
  openStudy,
  pressComplete,
  thankYou,
} from '../../submit-redirect/helpers';
import {
  RESTRICTED_URL,
  currentDay,
  nextDay,
  previousDay,
  seedDiaries,
  storedDays,
} from './helpers';

// docs/design/flows/submit-redirect.md, "With a day restriction": under weekday_weekend a
// Respondent used to be sent away after the first of their two days, with nothing to bring them
// back. With the thank-you view the first day says "1 of 2" and offers the way back, and the
// second says both are done. (The parked item in #399.) Saturday 20 June: the window holds
// Thursday 18th, Friday 19th and today, a weekend day.
test.use({ baseURL: RESTRICTED_URL });
const SATURDAY = '2026-06-20T12:00:00';

test.describe('a weekday_weekend study with the thank-you view', () => {
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  test('says "1 of 2" after the first day and "all 2" after the second', async ({
    page: diaryPage,
  }) => {
    await openStudy(diaryPage, { redirect_after_day: 'thank_you_page' }, SATURDAY);
    await seedDiaries(
      diaryPage,
      { '2026-06-19': VALID_DAY, '2026-06-20': VALID_DAY },
      '2026-06-20'
    );
    await stubSubmission(diaryPage);

    await pressComplete(diaryPage);
    await expect(thankYou(diaryPage)).toContainText('You have completed 1 of 2 days.');
    await expect(thankYou(diaryPage)).toContainText('1 day left.');
    await thankYou(diaryPage).getByRole('button', { name: 'Back to the diary' }).click();

    // the weekend is done, so only a weekday can be filled in now
    for (let guard = 0; guard < 3 && (await currentDay(diaryPage)) !== '2026-06-19'; guard++) {
      await (
        (await currentDay(diaryPage)) < '2026-06-19' ? nextDay(diaryPage) : previousDay(diaryPage)
      ).click();
    }
    expect(await currentDay(diaryPage)).toBe('2026-06-19');
    await pressComplete(diaryPage);

    await expect(thankYou(diaryPage)).toContainText('You have completed all 2 days. Thank you.');
    await expect(
      thankYou(diaryPage).getByRole('button', { name: 'Back to the diary' })
    ).toBeHidden();
    expect(await storedDays(diaryPage)).toMatchObject({ '2026-06-19': 100, '2026-06-20': 100 });
    await expect(completeButton(diaryPage)).toBeHidden();
  });
});
