import { test, expect } from '../fixtures';
import {
  EVENING,
  saveEntryAt,
  times,
  currentDay,
  announcement,
  previousDay,
  nextDay,
  dateButton,
  openDatePicker,
  focusedClass,
} from './helpers';

// docs/design/flows/navigate.md, states 1, 2 and 5 and the accessibility notes: the arrows
// step one Diary day, keep each day's Entries, say why Next is off on today, announce every
// change, and leave focus on the button pressed. The clock is Monday 15 June, 18:00.
test.describe('stepping from day to day', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'the arrows are not there below 630px: see the phone spec');

  test('Previous and Next change the day and keep what each day holds', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    expect(await currentDay(diaryPage)).toBe('2026-06-15');

    await previousDay(diaryPage).click();
    expect(await currentDay(diaryPage)).toBe('2026-06-14');
    expect(await times(diaryPage)).toEqual([]);
    await saveEntryAt(diaryPage, '07:00');

    await nextDay(diaryPage).click();
    expect(await currentDay(diaryPage)).toBe('2026-06-15');
    expect(await times(diaryPage)).toEqual(['06:00-06:30']);
    await previousDay(diaryPage).click();
    expect(await times(diaryPage)).toEqual(['07:00-07:30']);
  });

  test('the buttons are named for the day they go to', async ({ diaryPage }) => {
    await expect(previousDay(diaryPage)).toHaveAccessibleName('Previous day, Sunday 14 June');

    await previousDay(diaryPage).click();

    await expect(previousDay(diaryPage)).toHaveAccessibleName('Previous day, Saturday 13 June');
    await expect(nextDay(diaryPage)).toHaveAccessibleName('Next day, Monday 15 June');
  });

  test('Next is off on today, and says why', async ({ diaryPage }) => {
    await expect(nextDay(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    await expect(diaryPage.locator('el-nav-bar')).toContainText(
      "You can't fill in days that haven't happened"
    );

    await nextDay(diaryPage).click({ force: true });

    expect(await currentDay(diaryPage)).toBe('2026-06-15');
  });

  test('each change is announced, with how many timelines are started', async ({ diaryPage }) => {
    await previousDay(diaryPage).click();
    await saveEntryAt(diaryPage, '07:00');
    await previousDay(diaryPage).click();
    expect(await announcement(diaryPage)).toBe(
      'Showing Saturday 13 June, 0 of 6 timelines started'
    );

    await nextDay(diaryPage).click();

    expect(await announcement(diaryPage)).toBe('Showing Sunday 14 June, 1 of 6 timelines started');
  });

  test('focus stays on the button pressed, so it can be pressed again', async ({ diaryPage }) => {
    await previousDay(diaryPage).click();
    expect(await focusedClass(diaryPage)).toContain('previous-day-button');

    await diaryPage.keyboard.press('Enter');

    expect(await currentDay(diaryPage)).toBe('2026-06-13');
    expect(await focusedClass(diaryPage)).toContain('previous-day-button');
  });
});

// the Diary day turns over at 04:00, not midnight (ADR 0001); a fresh page is on today's Diary
test.describe('the day starts at 04:00', () => {
  test.skip(({ isMobile }) => isMobile, 'the arrows are not there below 630px');

  test.describe('at 02:00 on the 16th', () => {
    test.use({ clockAt: '2026-06-16T02:00:00' });

    test('it is still the 15th, and the 16th has not begun', async ({ diaryPage }) => {
      expect(await currentDay(diaryPage)).toBe('2026-06-15');
      await expect(dateButton(diaryPage)).toContainText('15/06/2026');
      await expect(nextDay(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    });
  });

  test.describe('at 04:00 on the 16th', () => {
    test.use({ clockAt: '2026-06-16T04:00:00' });

    test('it is the 16th', async ({ diaryPage }) => {
      expect(await currentDay(diaryPage)).toBe('2026-06-16');
      await expect(dateButton(diaryPage)).toContainText('16/06/2026');
      await expect(nextDay(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    });
  });
});

test.describe('on a phone', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => !isMobile, 'the phone layout');

  test('the arrows are gone and "change" is the way to another day', async ({ diaryPage }) => {
    await expect(previousDay(diaryPage)).toBeHidden();
    await expect(nextDay(diaryPage)).toBeHidden();

    const picker = await openDatePicker(diaryPage);
    await picker.locator('input[type="date"]').fill('2026-06-14');

    expect(await currentDay(diaryPage)).toBe('2026-06-14');
  });
});
