import { HIDE_PANEL, SWITCH_DATE, SWITCH_DIMENSION } from '../store/actionTypes';
import { dayRestriction } from '../config/appConfig';
import { addDaysToDateKey, getCurrentDiaryDateKey, getDayBoundaryInMinutes } from './time';
import {
  DAY_STATE,
  getPermittedDays,
  getRestrictionOutcome,
  isDayPermitted,
} from './permittedDays';
import { onHalfMinuteTick } from './nowTicker';
import { guardUnsavedEdits } from './unsavedEdits';

// What the day and Dimension controls do. The nav bar's buttons and the
// Timelines' keyboard shortcuts both call these, so "the shortcut does the
// same as its button" is true by construction, including the rules about days
// that have not begun and the 04:00 day boundary. Each takes the store.

// the day Previous goes to: one back, but never to a day that has not begun (a
// stored day in the future, which no control can reach, steps down to today)
export function dayBefore(currentDate, today) {
  const before = addDaysToDateKey(currentDate, -1);
  return before > today ? today : before;
}

// The days the study's day restriction allows (utils/permittedDays.js), asked
// of the running study and the store's Diaries -> the list, or null when there
// is no restriction. now is a parameter so a test can hold the clock still.
export function restrictedDays(store, now = new Date()) {
  return getPermittedDays(
    dayRestriction(),
    store.getState().diaries,
    now,
    getDayBoundaryInMinutes()
  );
}

// why there is no day to fill in right now, if there is none (see
// getRestrictionOutcome), asked of the running study and the store
export function restrictionOutcome(store, now = new Date()) {
  return getRestrictionOutcome(
    dayRestriction(),
    store.getState().diaries,
    now,
    getDayBoundaryInMinutes()
  );
}

// Under a day restriction, is this day one the study does not allow right now?
// (A Respondent can be left showing one when no day can be opened: the cut-off
// has passed, or a fixed day has not arrived.) Never without a restriction.
export function isDayOutsideRestriction(store, dateKey, now = new Date()) {
  return restrictedDays(store, now) !== null && !isDateReachable(store, dateKey, now);
}

// can this day be opened right now? Without a restriction that is any day
// that has begun; with one, only a permitted day (a fixed day that has not
// arrived is listed but not openable)
export function isDateReachable(store, dateKey, now = new Date()) {
  return isDayPermitted(
    dayRestriction(),
    store.getState().diaries,
    now,
    getDayBoundaryInMinutes(),
    dateKey
  );
}

// the day Previous (-1) or Next (1) goes to from the day showing, or null when
// there is none. Without a restriction that is the day before (never one that
// has not begun) or after; with one, the nearest reachable day in that
// direction, however far away
export function adjacentDay(store, direction, now = new Date()) {
  const { currentDate } = store.getState();
  const days = restrictedDays(store, now);
  if (days === null) {
    const today = getCurrentDiaryDateKey();
    if (direction < 0) {
      return dayBefore(currentDate, today);
    }
    const after = addDaysToDateKey(currentDate, 1);
    return after > today ? null : after;
  }
  const reachable = days
    .filter((day) => day.state !== DAY_STATE.UPCOMING)
    .map((day) => day.dateKey)
    .filter((dateKey) => (direction < 0 ? dateKey < currentDate : dateKey > currentDate));
  if (reachable.length === 0) {
    return null;
  }
  return direction < 0 ? reachable[reachable.length - 1] : reachable[0];
}

// switches the day, after closing the details panel (as the date picker does).
// Unsaved edits go with it, so the Respondent is asked first (unsavedEdits.js):
// the day has not switched yet when this returns if they were. Refuses the day
// already showing and a day that cannot be opened (one that has not begun, or
// one the day restriction does not permit), checked now, not when a button
// was drawn, so a page left open across 04:00 still behaves
// -> whether it switched
export function goToDate(store, dateKey) {
  const { currentDate } = store.getState();
  if (dateKey === currentDate || !isDateReachable(store, dateKey)) {
    return false;
  }
  let switched = false;
  guardUnsavedEdits({ all: true }, () => {
    store.dispatch({ type: HIDE_PANEL });
    store.dispatch({ type: SWITCH_DATE, payload: dateKey });
    switched = true;
  });
  return switched;
}

// one day back (-1) or on (1) from the day showing; under a day restriction,
// to the nearest day that can be opened in that direction
export function stepDay(store, direction) {
  const target = adjacentDay(store, direction);
  return target !== null && goToDate(store, target);
}

// A restricted study can leave the Respondent showing a day that cannot be
// opened: a first visit on a day the restriction does not allow, a stored day
// that has since left the window, a login that brought another day. Moves to
// the most useful day that can be: the latest one still to fill in, else the
// latest finished one. Checked now, on every change to the store and every
// half minute (a fixed day arrives, or a window moves on, with nothing changing);
// does nothing without a restriction, or when no day can be opened.
export function keepOnReachableDay(store, getNow = () => new Date()) {
  const check = () => {
    const now = getNow();
    const days = restrictedDays(store, now);
    const { currentDate } = store.getState();
    if (days === null || isDateReachable(store, currentDate, now)) {
      return;
    }
    const latest = (state) =>
      days
        .filter((day) => day.state === state)
        .map((day) => day.dateKey)
        .at(-1);
    const target = latest(DAY_STATE.OPEN) ?? latest(DAY_STATE.COMPLETE);
    if (target) {
      // one change: this check is itself a store listener, so notifying
      // between the two would run it again before the day had switched, and
      // again from there, until the stack overflowed (#372)
      store.batch([{ type: HIDE_PANEL }, { type: SWITCH_DATE, payload: target }]);
    }
  };
  check();
  const stopStore = store.subscribe(check);
  // no timer for a study without a restriction
  const stopTicker = dayRestriction() ? onHalfMinuteTick(check) : () => {};
  return () => {
    stopStore();
    stopTicker();
  };
}

export function goToToday(store) {
  return goToDate(store, getCurrentDiaryDateKey());
}

// the previous (-1) or next (1) Dimension out of `count`, wrapping round, from
// `from` (default: the current one), closing the details panel as choosing a
// Dimension does -> the Dimension now current
export function stepDimension(
  store,
  direction,
  count,
  from = store.getState().currentDimensionIndex
) {
  if (count <= 1) {
    return from;
  }
  const next = (from + direction + count) % count;
  store.dispatch({ type: HIDE_PANEL });
  store.dispatch({ type: SWITCH_DIMENSION, payload: next });
  return next;
}
