import { test, expect } from '../../fixtures';
import {
  RESTRICTED_URL,
  WEDNESDAY,
  seedDiaries,
  currentDay,
  announcement,
  previousDay,
  nextDay,
  openDatePicker,
  datePicker,
  restrictionMessage,
  saveEntryAt,
} from './helpers';

// docs/design/flows/navigate.md, "Lock" and "Nothing to fill in": once a weekday Diary is
// complete only weekend days are permitted, and vice versa; with nothing left to fill in
// the page says why, in words, above the timelines and at the top of the date dialog,
// aloud once, and completed days can still be opened and read.
test.use({ baseURL: RESTRICTED_URL });

const ONE_DONE =
  'You have completed one day. You still need to fill in a weekend day, but there is none you can fill in right now.';
const BOTH_DONE = 'You have completed both days. Thank you. You can still look at them.';

test.describe('after a weekday is complete', () => {
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  test.describe('with no weekend day in the window (Wednesday the 17th)', () => {
    test.use({ clockAt: WEDNESDAY });

    test.beforeEach(async ({ diaryPage }) => {
      await seedDiaries(
        diaryPage,
        { '2026-06-15': { primary: [[120, 150]], status: 100 } },
        '2026-06-17'
      );
    });

    test('the page shows the completed day and says why nothing else can be filled in', async ({
      diaryPage,
    }) => {
      expect(await currentDay(diaryPage)).toBe('2026-06-15'); // the one day left showing
      await expect(restrictionMessage(diaryPage)).toContainText(ONE_DONE);
      expect(await announcement(diaryPage)).toBe(ONE_DONE);
    });

    test('the dialog says it at the top and lists only the completed day', async ({
      diaryPage,
    }) => {
      const picker = await openDatePicker(diaryPage);

      await expect(picker).toContainText(ONE_DONE);
      await expect(picker.getByRole('button', { name: /^\d\d\/\d\d\/2026/ })).toHaveText([
        '15/06/2026: Complete',
      ]);
    });

    test('Previous and Next both stop', async ({ diaryPage }) => {
      await expect(previousDay(diaryPage)).toHaveAttribute('aria-disabled', 'true');
      await expect(nextDay(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    });
  });

  test.describe('with a weekend day in the window (Saturday the 20th)', () => {
    test.use({ clockAt: '2026-06-20T12:00:00' });

    test('only weekend days are offered, and the completed weekday can still be opened', async ({
      diaryPage,
    }) => {
      await seedDiaries(
        diaryPage,
        { '2026-06-18': { primary: [[120, 150]], status: 100 } },
        '2026-06-20'
      );

      const picker = await openDatePicker(diaryPage);

      // the Friday (a weekday) is not offered; the completed Thursday and Saturday are
      await expect(picker.getByRole('button', { name: /^\d\d\/\d\d\/2026/ })).toHaveText([
        '18/06/2026: Complete',
        '20/06/2026: Not started',
      ]);
      await picker.getByRole('button', { name: /^18\/06\/2026/ }).click();
      expect(await currentDay(diaryPage)).toBe('2026-06-18');
    });

    test('the weekend day can be filled in', async ({ diaryPage }) => {
      await seedDiaries(
        diaryPage,
        { '2026-06-18': { primary: [[120, 150]], status: 100 } },
        '2026-06-20'
      );

      await saveEntryAt(diaryPage, '06:00');

      expect(await currentDay(diaryPage)).toBe('2026-06-20');
      await expect(diaryPage.getByRole('button', { name: /, 06:00 to 06:30, / })).toBeVisible();
    });
  });
});

test.describe('after both days are complete', () => {
  test.use({ clockAt: '2026-06-20T12:00:00' });
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  test.beforeEach(async ({ diaryPage }) => {
    await seedDiaries(
      diaryPage,
      {
        '2026-06-18': { primary: [[120, 150]], status: 100 },
        '2026-06-20': { primary: [[120, 150]], status: 100 },
      },
      '2026-06-20'
    );
  });

  test('the page says they have finished, above the timelines, in the dialog, and aloud', async ({
    diaryPage,
  }) => {
    await expect(restrictionMessage(diaryPage)).toContainText(BOTH_DONE);
    expect(await announcement(diaryPage)).toBe(BOTH_DONE);

    const picker = await openDatePicker(diaryPage);
    await expect(picker).toContainText(BOTH_DONE);
  });

  test('both completed days can still be opened and read', async ({ diaryPage }) => {
    const picker = await openDatePicker(diaryPage);
    await expect(picker.getByRole('button', { name: /^\d\d\/\d\d\/2026/ })).toHaveText([
      '18/06/2026: Complete',
      '20/06/2026: Complete',
    ]);

    await picker.getByRole('button', { name: /^18\/06\/2026/ }).click();

    expect(await currentDay(diaryPage)).toBe('2026-06-18');
    await expect(datePicker(diaryPage)).toBeHidden();
    await expect(diaryPage.getByRole('button', { name: /, 06:00 to 06:30, / })).toBeVisible();
  });
});
