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

// Wednesday 17 June 2026, noon: the window is Monday 15th, Tuesday 16th and today.
export const WEDNESDAY = '2026-06-17T12:00:00';
