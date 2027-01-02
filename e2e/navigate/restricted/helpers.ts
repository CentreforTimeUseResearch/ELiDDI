export {
  saveEntryAt,
  currentDay,
  announcement,
  previousDay,
  nextDay,
  dateButton,
  datePicker,
  openDatePicker,
  seedDiaries,
  panel,
  savedEntries,
} from '../helpers';

// The study these specs run against: one weekday Diary and one weekend Diary, each
// within the last three Diary days (docs/design/flows/navigate.md, "Day restriction").
// The third dev server in playwright.config.ts serves it on this address.
export const RESTRICTED_URL = 'http://localhost:5197';

// A study with two fixed days, the 16th and the 18th of June 2026, on a fourth dev server (port 5196).
// With the clock on WEDNESDAY the 16th is open and the 18th has not arrived.
export const FIXED_URL = 'http://localhost:5196';

// Wednesday 17 June 2026, noon: the window is Monday 15th, Tuesday 16th and today.
export const WEDNESDAY = '2026-06-17T12:00:00';

/** The Diaries in the stored state, as { "2026-06-15": 100 } (status, 0 in progress, 100 complete). */
export const storedDays = (
  page: import('@playwright/test').Page
): Promise<Record<string, number>> =>
  page.evaluate(() => {
    const { diaries } = JSON.parse(localStorage.getItem('state')!).state;
    return Object.fromEntries(
      Object.entries(diaries as Record<string, { status: number }>).map(([date, diary]) => [
        date,
        diary.status,
      ])
    );
  });

/** The message above the timelines: why a day cannot be changed, or why none can be filled in. */
export const restrictionMessage = (page: import('@playwright/test').Page) =>
  page.locator('#restriction-message');

/** The note that the day showing is complete and cannot be changed (a separate line from the restriction message). */
export const viewOnlyNote = (page: import('@playwright/test').Page) =>
  page.locator('#view-only-note');
