import { describe, it, expect, afterEach } from 'vitest';
import { createStore } from '../store/store';
import { eliddiReducer } from '../store/eliddiReducer';
import { ADD_ENTRY, ADD_TIMELINE, SET_COMPLETE } from '../store/actionTypes';
import { daysToWarnAbout, deadlineMessage } from './deadlineWarning';

// #308, epic #294. "Now" is Wednesday 11 March 2026 at noon: the window is Mon 9,
// Tue 10, Wed 11, and Monday's deadline is Thursday 12 at 04:00.
const realGlobals = globalThis.GLOBALS;
const restrict = (restriction) => {
  globalThis.GLOBALS = {
    DATA: {
      ...realGlobals.DATA,
      general: { ...realGlobals.DATA.general, day_restriction: restriction },
    },
  };
};
afterEach(() => {
  globalThis.GLOBALS = realGlobals;
});

const NOW = new Date(2026, 2, 11, 12, 0);
const key = (day) => `2026-03-${String(day).padStart(2, '0')}`;
const at = (day, hour, minute) => new Date(2026, 2, day, hour, minute).getTime();

function storeWith({ started = [], complete = [], empty = [] } = {}) {
  const store = createStore(eliddiReducer);
  [...started, ...complete].forEach((day) =>
    store.dispatch({
      type: ADD_ENTRY,
      payload: {
        date: key(day),
        dimensionIndex: 0,
        id: 0,
        startOffsetMins: 0,
        endOffsetMins: 10,
        activity: 'x',
      },
    })
  );
  complete.forEach((day) => store.dispatch({ type: SET_COMPLETE, payload: { date: key(day) } }));
  empty.forEach((day) =>
    store.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: key(day) } })
  );
  return store;
}

describe('daysToWarnAbout', () => {
  it('lists the started, incomplete days with their deadlines, soonest first', () => {
    restrict({ mode: 'weekday_weekend' });
    const store = storeWith({ started: [11, 9] });

    expect(daysToWarnAbout(store, NOW)).toEqual([
      { dateKey: key(9), deadline: at(12, 4, 0) },
      { dateKey: key(11), deadline: at(14, 4, 0) },
    ]);
  });

  it('leaves out a complete day, a day with nothing in it, and a day already past its deadline', () => {
    restrict({ mode: 'weekday_weekend' });
    const store = storeWith({ started: [7, 10], complete: [8], empty: [9] });

    expect(daysToWarnAbout(store, NOW).map((day) => day.dateKey)).toEqual([key(10)]);
  });

  it('is empty at the deadline itself, when the day is deleted instead', () => {
    restrict({ mode: 'weekday_weekend' });
    const store = storeWith({ started: [9] });

    expect(daysToWarnAbout(store, new Date(2026, 2, 12, 3, 59))).toHaveLength(1);
    expect(daysToWarnAbout(store, new Date(2026, 2, 12, 4, 0))).toEqual([]);
  });

  it('follows window_hours', () => {
    restrict({ mode: 'weekday_weekend', window_hours: 72 });
    const store = storeWith({ started: [9] });

    expect(daysToWarnAbout(store, NOW)).toEqual([{ dateKey: key(9), deadline: at(13, 4, 0) }]);
  });

  it.each([
    ['fixed', { mode: 'fixed', fixed_days: [key(9), key(10)] }],
    ['any', { mode: 'any' }],
    ['no restriction', undefined],
  ])('is empty under %s', (_name, restriction) => {
    restrict(restriction);

    expect(daysToWarnAbout(storeWith({ started: [9, 10] }), NOW)).toEqual([]);
  });
});

describe('deadlineMessage', () => {
  it('says which day, the time, and the day it will be deleted on', () => {
    expect(deadlineMessage(key(9), at(12, 4, 0))).toBe(
      'Monday 9 March will be deleted at 04:00 on Thursday 12 March unless you complete it.'
    );
  });

  it('shows the Day boundary the study has, to the minute', () => {
    expect(deadlineMessage(key(10), at(13, 5, 30))).toBe(
      'Tuesday 10 March will be deleted at 05:30 on Friday 13 March unless you complete it.'
    );
  });
});
