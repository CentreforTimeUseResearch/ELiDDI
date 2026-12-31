import { DIARY_STATUS } from '../store/diaryStatus';

// How far a Respondent is through the study's days (#528, ADR 0013). `diaries` is the
// store's { [date]: Diary } map and `total` is the study's diary_days. Everything here is
// a count: it never changes which days are permitted.

// the number of different Diary days that are complete (a day is one key in the map, so a
// day submitted again is still one)
export function completedDays(diaries) {
  if (!diaries || typeof diaries !== 'object') {
    return 0;
  }
  return Object.values(diaries).filter((diary) => diary?.status === DIARY_STATUS.COMPLETE).length;
}

// what "n of N days" shows: the completed days, but never more than the study asked for,
// since nothing refuses a surplus day and "6 of 5" would read as a mistake
export function daysShown(diaries, total) {
  return Math.min(completedDays(diaries), total);
}

// the days still to do, never below zero
export function daysRemaining(diaries, total) {
  return Math.max(0, total - completedDays(diaries));
}
