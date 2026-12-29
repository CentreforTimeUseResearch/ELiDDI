import { test, expect } from '../../fixtures';
import {
  RESTRICTED_URL,
  WEDNESDAY,
  currentDay,
  previousDay,
  nextDay,
  dateButton,
  datePicker,
  openDatePicker,
} from './helpers';

// docs/design/flows/navigate.md, "Day restriction": under weekday_weekend only today,
// yesterday and the day before can be reached, by every control; Previous and Next say why
// they stop; and the window follows the 04:00 Diary day.
test.use({ baseURL: RESTRICTED_URL });

test.describe('the window of days', () => {
  test.use({ clockAt: WEDNESDAY });
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  test('the date picker lists the three days, and no date input to type a fourth into', async ({
    diaryPage,
  }) => {
    const picker = await openDatePicker(diaryPage);

    await expect(picker.getByRole('button', { name: /^\d\d\/\d\d\/2026/ })).toHaveText([
      '15/06/2026: Not started',
      '16/06/2026: Not started',
      '17/06/2026: Not started',
    ]);
    await expect(picker.locator('input[type="date"]')).toHaveCount(0);
  });

  test('a day in the list is chosen with its button', async ({ diaryPage }) => {
    const picker = await openDatePicker(diaryPage);

    await picker.getByRole('button', { name: /^15\/06\/2026/ }).click();

    expect(await currentDay(diaryPage)).toBe('2026-06-15');
    await expect(datePicker(diaryPage)).toBeHidden();
    await expect(dateButton(diaryPage)).toBeFocused();
  });

  test('Previous stops at the first day of the window, and says why', async ({ diaryPage }) => {
    await previousDay(diaryPage).click();
    expect(await currentDay(diaryPage)).toBe('2026-06-16');
    await previousDay(diaryPage).click();
    expect(await currentDay(diaryPage)).toBe('2026-06-15');

    await expect(previousDay(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    await expect(diaryPage.locator('el-nav-bar')).toContainText(
      'There is no earlier day you can open'
    );
    await previousDay(diaryPage).click({ force: true });
    expect(await currentDay(diaryPage)).toBe('2026-06-15');
  });

  test('Next stops at today, and says why', async ({ diaryPage }) => {
    await expect(nextDay(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    await expect(diaryPage.locator('el-nav-bar')).toContainText(
      'There is no later day you can open'
    );

    await nextDay(diaryPage).click({ force: true });

    expect(await currentDay(diaryPage)).toBe('2026-06-17');
  });
});

// the Diary day turns over at 04:00: a window is three Diary days, so it moves then
test.describe('the window and the 04:00 boundary', () => {
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  test.describe('at 03:59 on the 17th', () => {
    test.use({ clockAt: '2026-06-17T03:59:00' });

    test('it is still the 16th, and the window is the 14th to the 16th', async ({ diaryPage }) => {
      expect(await currentDay(diaryPage)).toBe('2026-06-16');
      const picker = await openDatePicker(diaryPage);

      await expect(picker.getByRole('button', { name: /^\d\d\/\d\d\/2026/ })).toHaveText([
        '14/06/2026: Not started',
        '15/06/2026: Not started',
        '16/06/2026: Not started',
      ]);
    });
  });

  test.describe('at 04:00 on the 17th', () => {
    test.use({ clockAt: '2026-06-17T04:00:00' });

    test('it is the 17th, and the window is the 15th to the 17th', async ({ diaryPage }) => {
      expect(await currentDay(diaryPage)).toBe('2026-06-17');
      const picker = await openDatePicker(diaryPage);

      await expect(picker.getByRole('button', { name: /^\d\d\/\d\d\/2026/ })).toHaveText([
        '15/06/2026: Not started',
        '16/06/2026: Not started',
        '17/06/2026: Not started',
      ]);
    });
  });
});
