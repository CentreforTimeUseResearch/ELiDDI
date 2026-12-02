import { dayRestriction } from '../config/appConfig';
import { REMOVE_DIARIES } from '../store/actionTypes';
import { getDayBoundaryInMinutes } from './time';
import { isDayExpired } from './permittedDays';
import { onHalfMinuteTick } from './nowTicker';

// Under a weekday_weekend day restriction (epic #294) an incomplete Diary that
// has left its window is deleted from this device; the server keeps its copy
// (src/sync, ADR 0007 "Expired days"). A completed Diary is never deleted.
// What counts as expired is utils/permittedDays.js isDayExpired, the one rule
// the date picker, the sync layer and this share.

export const hasEntries = (diary) =>
  (diary?.timelines ?? []).some((timeline) => Array.isArray(timeline) && timeline.length > 0);

// The dates of the Diaries that have expired and have something in them to
// delete. A Diary with no Entries is left: it holds nothing, and removing it
// would only have the Timeline of a day that is still showing make it again.
export function expiredDates(store, now = new Date()) {
  const restriction = dayRestriction();
  if (restriction?.mode !== 'weekday_weekend') {
    return [];
  }
  const boundary = getDayBoundaryInMinutes();
  return Object.entries(store.getState().diaries ?? {})
    .filter(
      ([date, diary]) => hasEntries(diary) && isDayExpired(restriction, diary, date, now, boundary)
    )
    .map(([date]) => date)
    .sort();
}

// deletes every expired Diary from the store (the Respondent starts again on a
// permitted day) -> the dates removed
export function removeExpiredDays(store, now = new Date()) {
  const dates = expiredDates(store, now);
  if (dates.length > 0) {
    store.dispatch({ type: REMOVE_DIARIES, payload: { dates } });
  }
  return dates;
}

// Removes expired Diaries now, whenever the store changes (a login or a server
// copy can bring one in), and every half minute while the page is open, since a
// deadline passes without anything changing. Does nothing, and runs no timer,
// without a weekday_weekend restriction -> stop
export function keepExpiryCurrent(store, getNow = () => new Date()) {
  if (dayRestriction()?.mode !== 'weekday_weekend') {
    return () => {};
  }
  const check = () => removeExpiredDays(store, getNow());
  check();
  const stopStore = store.subscribe(check);
  const stopTicker = onHalfMinuteTick(check);
  return () => {
    stopStore();
    stopTicker();
  };
}
