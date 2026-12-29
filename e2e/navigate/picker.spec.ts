import { test, expect } from '../fixtures';
import {
  EVENING,
  saveEntryAt,
  currentDay,
  announcement,
  previousDay,
  dateButton,
  datePicker,
  openDatePicker,
} from './helpers';

// docs/design/flows/navigate.md, state 3 and the accessibility notes: the date button opens a
// dialog that lists each known day with its state, future days cannot be chosen, choosing a
// day switches to it, and focus comes back to the date button. The clock is Monday 15 June, 18:00.
test.describe('the date picker', () => {
  test.use({ clockAt: EVENING });
  test.skip(
    ({ isMobile }) => isMobile,
    'the desktop top bar; the phone has one spec in days.spec.ts'
  );

  const dateInput = (page: import('@playwright/test').Page) =>
    datePicker(page).locator('input[type="date"]');

  test('lists each known day with where it stands, and takes no day after today', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await previousDay(diaryPage).click();
    await saveEntryAt(diaryPage, '07:00');
    await previousDay(diaryPage).click(); // the 13th: seen, nothing in it

    const picker = await openDatePicker(diaryPage);

    await expect(picker.getByRole('button', { name: '13/06/2026: Not started' })).toBeVisible();
    await expect(picker.getByRole('button', { name: '14/06/2026: In progress' })).toBeVisible();
    await expect(picker.getByRole('button', { name: '15/06/2026: In progress' })).toBeVisible();
    await expect(dateInput(diaryPage)).toHaveAttribute('max', '2026-06-15');
  });

  test('a day in the list is chosen with its button', async ({ diaryPage }) => {
    await previousDay(diaryPage).click();
    await saveEntryAt(diaryPage, '07:00');
    await nextToday(diaryPage);
    const picker = await openDatePicker(diaryPage);

    await picker.getByRole('button', { name: /^14\/06\/2026/ }).click();

    expect(await currentDay(diaryPage)).toBe('2026-06-14');
    await expect(datePicker(diaryPage)).toBeHidden();
  });

  test('a day in the future is refused: the input goes back and the dialog stays', async ({
    diaryPage,
  }) => {
    await openDatePicker(diaryPage);

    await dateInput(diaryPage).fill('2026-06-20');

    await expect(dateInput(diaryPage)).toHaveValue('2026-06-15');
    await expect(datePicker(diaryPage)).toBeVisible();
    expect(await currentDay(diaryPage)).toBe('2026-06-15');
  });

  test('a day in the past is taken: it switches, closes, announces and returns focus', async ({
    diaryPage,
  }) => {
    await openDatePicker(diaryPage);

    await dateInput(diaryPage).fill('2026-06-12');

    expect(await currentDay(diaryPage)).toBe('2026-06-12');
    await expect(datePicker(diaryPage)).toBeHidden();
    expect(await announcement(diaryPage)).toBe('Showing Friday 12 June, 0 of 6 timelines started');
    await expect(dateButton(diaryPage)).toBeFocused();
  });

  test('Escape closes it and focus is back on the date button, the day unchanged', async ({
    diaryPage,
  }) => {
    await openDatePicker(diaryPage);

    await diaryPage.keyboard.press('Escape');

    await expect(datePicker(diaryPage)).toBeHidden();
    await expect(dateButton(diaryPage)).toBeFocused();
    expect(await currentDay(diaryPage)).toBe('2026-06-15');
  });
});

async function nextToday(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: /^Next day/ }).click();
}
