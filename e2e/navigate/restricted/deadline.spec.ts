import { test, expect } from '../../fixtures';
import {
  RESTRICTED_URL,
  WEDNESDAY,
  saveEntryAt,
  announcement,
  previousDay,
  dateButton,
  openDatePicker,
} from './helpers';

// docs/design/flows/navigate.md, "Notices": the Respondent is told a started day's deadline
// (the start of Diary day D+3, 04:00 with the default boundary) when its first Entry is
// saved, as a line above the timelines that stays, and beside the day in the date control
// and the dialog; none of it takes focus or blocks entry.
test.use({ baseURL: RESTRICTED_URL });

test.describe('the deadline of a started day', () => {
  test.use({ clockAt: WEDNESDAY });
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  const notice = (page: import('@playwright/test').Page) => page.locator('.deadline-notice');
  const line = (page: import('@playwright/test').Page) => page.locator('.deadline-line');
  const WEDNESDAY_NOTICE =
    'You have started Wednesday 17 June. Complete it by 04:00 on Saturday 20 June, or it will be deleted.';

  test('a day with nothing in it shows no deadline', async ({ diaryPage }) => {
    await expect(notice(diaryPage)).toBeHidden();
    await expect(line(diaryPage)).toBeHidden();
  });

  test('the first Entry of a day brings a notice, said aloud, and a line that stays', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');

    await expect(notice(diaryPage)).toContainText(WEDNESDAY_NOTICE);
    expect(await announcement(diaryPage)).toBe(WEDNESDAY_NOTICE);
    await expect(line(diaryPage)).toBeVisible();
    await expect(line(diaryPage)).toHaveText('Complete this day by 04:00 on Saturday 20 June');
  });

  test('it does not take focus', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await expect(notice(diaryPage)).toBeVisible();
    const inNotice = await diaryPage.evaluate(() =>
      Boolean(document.activeElement?.closest('.deadline-notice, .deadline-line'))
    );
    expect(inNotice).toBe(false);
  });

  test('dismissing the notice leaves the line', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await notice(diaryPage).getByRole('button', { name: 'Dismiss' }).click();

    await expect(notice(diaryPage)).toBeHidden();
    await expect(line(diaryPage)).toBeVisible();
    await expect(line(diaryPage)).toHaveText('Complete this day by 04:00 on Saturday 20 June');
  });

  test('a later day started after dismissing brings the notice back, with its own deadline', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await notice(diaryPage).getByRole('button', { name: 'Dismiss' }).click();
    await previousDay(diaryPage).click(); // Tuesday the 16th
    await expect(line(diaryPage)).toBeHidden(); // not started: no deadline yet

    await saveEntryAt(diaryPage, '07:00');

    await expect(notice(diaryPage)).toContainText(
      'You have started Tuesday 16 June. Complete it by 04:00 on Friday 19 June, or it will be deleted.'
    );
    await expect(line(diaryPage)).toBeVisible();
    await expect(line(diaryPage)).toHaveText('Complete this day by 04:00 on Friday 19 June');
  });

  test("the date control and the dialog carry each started day's deadline", async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await previousDay(diaryPage).click();
    await saveEntryAt(diaryPage, '07:00');

    await expect(dateButton(diaryPage)).toContainText(
      'In progress, complete by 04:00 on Friday 19 June'
    );
    const picker = await openDatePicker(diaryPage);
    await expect(picker.getByRole('button', { name: /^15\/06\/2026/ })).toHaveText(
      '15/06/2026: Not started'
    );
    await expect(picker.getByRole('button', { name: /^16\/06\/2026/ })).toHaveText(
      '16/06/2026: In progress, complete by 04:00 on Friday 19 June'
    );
    await expect(picker.getByRole('button', { name: /^17\/06\/2026/ })).toHaveText(
      '17/06/2026: In progress, complete by 04:00 on Saturday 20 June'
    );
  });
});
