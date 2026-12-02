import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createStore } from '../store/store';
import { eliddiReducer } from '../store/eliddiReducer';
import {
  ADD_ENTRY,
  ADD_TIMELINE,
  REPLACE_STATE,
  SET_COMPLETE,
  SWITCH_DATE,
} from '../store/actionTypes';
import { expiredDates, keepExpiryCurrent, removeExpiredDays } from './expiry';

// #307, epic #294: under weekday_weekend an incomplete Diary past its deadline
// is deleted from this device. "Now" is Wednesday 11 March 2026 at noon, so the
// window is Mon 9, Tue 10, Wed 11; the 7th is a Saturday, the 8th a Sunday.
const realGlobals = globalThis.GLOBALS;
const restrict = (restriction) => {
  globalThis.GLOBALS = {
    DATA: {
      ...realGlobals.DATA,
      general: { ...realGlobals.DATA.general, day_restriction: restriction },
    },
  };
};
const key = (day) => `2026-03-${String(day).padStart(2, '0')}`;
const NOW = new Date(2026, 2, 11, 12, 0);

function storeWith({ inProgress = [], complete = [], empty = [] } = {}) {
  const store = createStore(eliddiReducer);
  const entry = (day) => ({
    date: key(day),
    dimensionIndex: 0,
    id: 0,
    startOffsetMins: 0,
    endOffsetMins: 10,
    activity: 'Walking',
  });
  [...inProgress, ...complete].forEach((day) =>
    store.dispatch({ type: ADD_ENTRY, payload: entry(day) })
  );
  complete.forEach((day) => store.dispatch({ type: SET_COMPLETE, payload: { date: key(day) } }));
  empty.forEach((day) =>
    store.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: key(day) } })
  );
  return store;
}
const days = (store) => Object.keys(store.getState().diaries).sort();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  globalThis.GLOBALS = realGlobals;
  vi.useRealTimers();
});

describe('expiredDates', () => {
  beforeEach(() => restrict({ mode: 'weekday_weekend' }));

  it('names the incomplete Diaries that have left the window', () => {
    const store = storeWith({ inProgress: [7, 8, 9, 10, 11] });

    expect(expiredDates(store, NOW)).toEqual([key(7), key(8)]);
  });

  it('is exact at the deadline, which is the Day boundary', () => {
    const store = storeWith({ inProgress: [9] });

    // Mon 9's deadline is Thu 12 at 04:00
    expect(expiredDates(store, new Date(2026, 2, 12, 3, 59))).toEqual([]);
    expect(expiredDates(store, new Date(2026, 2, 12, 4, 0))).toEqual([key(9)]);
  });

  it('never names a completed Diary, however old', () => {
    const store = storeWith({ complete: [2, 7] });

    expect(expiredDates(store, NOW)).toEqual([]);
  });

  it('leaves a Diary with no Entries, which holds nothing to delete', () => {
    const store = storeWith({ empty: [7] });

    expect(expiredDates(store, NOW)).toEqual([]);
  });

  it.each([
    ['fixed', { mode: 'fixed', fixed_days: [key(7), key(8)] }],
    ['any', { mode: 'any' }],
    ['no restriction', undefined],
  ])('names nothing under %s', (_name, restriction) => {
    restrict(restriction);

    expect(expiredDates(storeWith({ inProgress: [2, 7] }), NOW)).toEqual([]);
  });
});

describe('removeExpiredDays', () => {
  beforeEach(() => restrict({ mode: 'weekday_weekend' }));

  it('deletes the expired Diaries and keeps the rest', () => {
    const store = storeWith({ inProgress: [7, 10], complete: [2] });

    const removed = removeExpiredDays(store, NOW);

    expect(removed).toEqual([key(7)]);
    expect(days(store)).toEqual([key(2), key(10)]);
  });

  it('dispatches nothing when nothing has expired', () => {
    const store = storeWith({ inProgress: [10, 11] });
    const dispatch = vi.spyOn(store, 'dispatch');

    removeExpiredDays(store, NOW);

    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('keepExpiryCurrent', () => {
  beforeEach(() => restrict({ mode: 'weekday_weekend' }));

  it('deletes what has already expired when it starts', () => {
    const store = storeWith({ inProgress: [7, 10] });

    const stop = keepExpiryCurrent(store);

    expect(days(store)).toEqual([key(10)]);
    stop();
  });

  it('deletes an expired Diary that a login or a server copy brings in', () => {
    const store = storeWith({ inProgress: [10] });
    const stop = keepExpiryCurrent(store);
    const other = storeWith({ inProgress: [7, 11] });

    store.dispatch({ type: REPLACE_STATE, payload: { diaries: other.getState().diaries } });

    expect(days(store)).toEqual([key(11)]);
    stop();
  });

  it('deletes a Diary as the clock passes its deadline, with nothing else changing', () => {
    const store = storeWith({ inProgress: [9, 11] });
    const stop = keepExpiryCurrent(store);
    expect(days(store)).toEqual([key(9), key(11)]);

    // Thursday 12 at 04:00 is Monday 9's deadline
    vi.setSystemTime(new Date(2026, 2, 12, 3, 59, 40));
    vi.advanceTimersByTime(30000);

    expect(days(store)).toEqual([key(11)]);
    stop();
  });

  it('does not delete the empty Diary a Timeline makes for the day still showing', () => {
    const store = storeWith({ inProgress: [7] });
    const stop = keepExpiryCurrent(store);
    store.dispatch({ type: SWITCH_DATE, payload: key(7) });

    // what a Timeline does for a Diary it cannot find
    store.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: key(7) } });

    expect(days(store)).toEqual([key(7)]);
    expect(store.getState().diaries[key(7)].timelines[0]).toEqual([]);
    stop();
  });

  it('stops deleting when stopped, and leaves no timer behind', () => {
    const store = storeWith({ inProgress: [10] });
    const stop = keepExpiryCurrent(store);
    stop();

    vi.setSystemTime(new Date(2026, 2, 20, 12, 0));
    vi.advanceTimersByTime(60000);
    store.dispatch({ type: SET_COMPLETE, payload: { date: key(10) } });

    expect(vi.getTimerCount()).toBe(0);
    expect(days(store)).toEqual([key(10)]);
  });

  it('reads the clock each time, not once', () => {
    const store = storeWith({ inProgress: [10] });
    let now = NOW;
    const stop = keepExpiryCurrent(store, () => now);
    expect(days(store)).toEqual([key(10)]);

    now = new Date(2026, 2, 13, 4, 0);
    vi.advanceTimersByTime(30000);

    expect(days(store)).toEqual([]);
    stop();
  });

  it.each([
    ['fixed', { mode: 'fixed', fixed_days: [key(7), key(8)] }],
    ['any', { mode: 'any' }],
    ['no restriction', undefined],
  ])('does nothing, and starts no timer, under %s', (_name, restriction) => {
    restrict(restriction);
    const store = storeWith({ inProgress: [2, 7] });

    const stop = keepExpiryCurrent(store);
    vi.advanceTimersByTime(60000);

    expect(days(store)).toEqual([key(2), key(7)]);
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });
});
