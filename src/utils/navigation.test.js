import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createStore } from '../store/store';
import { eliddiReducer } from '../store/eliddiReducer';
import {
  ADD_TIMELINE,
  SET_COMPLETE,
  SHOW_PANEL,
  SWITCH_DATE,
  SWITCH_DIMENSION,
} from '../store/actionTypes';
import {
  adjacentDay,
  dayBefore,
  goToDate,
  goToToday,
  isDateReachable,
  isDayOutsideRestriction,
  keepOnReachableDay,
  restrictedDays,
  restrictionOutcome,
  stepDay,
  stepDimension,
} from './navigation';
import { registerUnsavedEditsGuard } from './unsavedEdits';

// What the day and Dimension controls do, shared by the buttons and the
// keyboard shortcuts so the two cannot differ. "Today" is Monday 9 November
// 2026 at noon, so well past the 04:00 day boundary.
const TODAY = '2026-11-09';

function storeOn(date) {
  const store = createStore(eliddiReducer);
  store.dispatch({ type: SWITCH_DATE, payload: date });
  return store;
}

describe('navigation', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 9, 12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('dayBefore', () => {
    it('is the day before', () => {
      expect(dayBefore('2026-11-05', TODAY)).toBe('2026-11-04');
      expect(dayBefore(TODAY, TODAY)).toBe('2026-11-08');
    });

    it('never lands on a day that has not begun, even from one', () => {
      expect(dayBefore('2026-11-12', TODAY)).toBe(TODAY);
    });
  });

  describe('goToDate', () => {
    it('closes the panel and switches the day', () => {
      const store = storeOn('2026-11-05');
      store.dispatch({ type: SHOW_PANEL, payload: 'details' });

      const moved = goToDate(store, '2026-11-06');

      expect(moved).toBe(true);
      expect(store.getState().currentDate).toBe('2026-11-06');
      expect(store.getState().uipanel).toBeUndefined();
    });

    it('does nothing for the day already showing, or one that has not begun', () => {
      const store = storeOn('2026-11-05');
      const dispatch = vi.spyOn(store, 'dispatch');

      expect(goToDate(store, '2026-11-05')).toBe(false);
      expect(goToDate(store, '2026-11-10')).toBe(false);

      expect(dispatch).not.toHaveBeenCalled();
    });
  });

  describe('goToDate and unsaved edits', () => {
    it('asks the guard, for every draft, and waits for it', () => {
      const store = storeOn('2026-11-05');
      const guard = vi.fn();
      const unregister = registerUnsavedEditsGuard(guard);

      const switched = goToDate(store, '2026-11-06');

      expect(guard).toHaveBeenCalledWith({ all: true }, expect.any(Function), undefined);
      expect(switched).toBe(false); // asked, did not switch yet
      expect(store.getState().currentDate).toBe('2026-11-05');
      unregister();
    });

    it('switches when the guard lets it go, now or later', () => {
      const store = storeOn('2026-11-05');
      let later;
      const unregister = registerUnsavedEditsGuard((scope, proceed) => {
        later = proceed;
      });

      goToDate(store, '2026-11-06');
      expect(store.getState().currentDate).toBe('2026-11-05');
      later();

      expect(store.getState().currentDate).toBe('2026-11-06');
      expect(store.getState().uipanel).toBeUndefined();
      unregister();
    });

    it('does not even ask about a day that cannot be gone to', () => {
      const store = storeOn('2026-11-05');
      const guard = vi.fn();
      const unregister = registerUnsavedEditsGuard(guard);

      goToDate(store, '2026-11-05'); // already showing
      goToDate(store, '2026-11-12'); // has not begun

      expect(guard).not.toHaveBeenCalled();
      unregister();
    });

    it('is asked for by the day buttons and the shortcuts alike', () => {
      const store = storeOn('2026-11-05');
      const guard = vi.fn();
      const unregister = registerUnsavedEditsGuard(guard);

      stepDay(store, 1);
      stepDay(store, -1);
      goToToday(store);

      expect(guard).toHaveBeenCalledTimes(3);
      unregister();
    });
  });

  describe('stepDay', () => {
    it('goes back and on one day', () => {
      const store = storeOn('2026-11-05');

      stepDay(store, -1);
      expect(store.getState().currentDate).toBe('2026-11-04');
      stepDay(store, 1);
      stepDay(store, 1);
      expect(store.getState().currentDate).toBe('2026-11-06');
    });

    it('stops at today going on', () => {
      const store = storeOn('2026-11-08');

      expect(stepDay(store, 1)).toBe(true);
      expect(store.getState().currentDate).toBe(TODAY);
      expect(stepDay(store, 1)).toBe(false);
      expect(store.getState().currentDate).toBe(TODAY);
    });

    it('follows the 04:00 day boundary: at 02:00 the 8th is still today', () => {
      vi.setSystemTime(new Date(2026, 10, 9, 2, 0));
      const store = storeOn('2026-11-07');

      stepDay(store, 1);
      expect(store.getState().currentDate).toBe('2026-11-08');
      expect(stepDay(store, 1)).toBe(false);
    });

    it('is checked when pressed: once 04:00 has passed the 9th can be reached', () => {
      vi.setSystemTime(new Date(2026, 10, 9, 2, 0));
      const store = storeOn('2026-11-08');
      expect(stepDay(store, 1)).toBe(false);

      vi.setSystemTime(new Date(2026, 10, 9, 4, 0));

      expect(stepDay(store, 1)).toBe(true);
      expect(store.getState().currentDate).toBe(TODAY);
    });
  });

  describe('goToToday', () => {
    it('goes to today from another day, and does nothing on today', () => {
      const store = storeOn('2026-10-01');

      expect(goToToday(store)).toBe(true);
      expect(store.getState().currentDate).toBe(TODAY);
      expect(goToToday(store)).toBe(false);
    });

    it('is the previous date until 04:00', () => {
      vi.setSystemTime(new Date(2026, 10, 9, 3, 59));
      const store = storeOn('2026-10-01');

      goToToday(store);

      expect(store.getState().currentDate).toBe('2026-11-08');
    });
  });

  describe('stepDimension', () => {
    it('goes to the next and previous Dimension, closing the panel', () => {
      const store = createStore(eliddiReducer);
      store.dispatch({ type: SWITCH_DIMENSION, payload: 2 });
      store.dispatch({ type: SHOW_PANEL, payload: 'details' });

      expect(stepDimension(store, 1, 6)).toBe(3);
      expect(store.getState().currentDimensionIndex).toBe(3);
      expect(store.getState().uipanel).toBeUndefined();

      expect(stepDimension(store, -1, 6)).toBe(2);
      expect(store.getState().currentDimensionIndex).toBe(2);
    });

    it('wraps round, either way', () => {
      const store = createStore(eliddiReducer);
      store.dispatch({ type: SWITCH_DIMENSION, payload: 5 });

      expect(stepDimension(store, 1, 6)).toBe(0);
      expect(stepDimension(store, -1, 6)).toBe(5);
    });

    it('goes from the one given, not necessarily the current one', () => {
      const store = createStore(eliddiReducer);
      store.dispatch({ type: SWITCH_DIMENSION, payload: 0 });

      expect(stepDimension(store, 1, 6, 3)).toBe(4);
      expect(store.getState().currentDimensionIndex).toBe(4);
    });

    it('stays put when there is only one Dimension', () => {
      const store = createStore(eliddiReducer);
      const dispatch = vi.spyOn(store, 'dispatch');

      expect(stepDimension(store, 1, 1)).toBe(0);

      expect(dispatch).not.toHaveBeenCalled();
    });
  });
});

// epic #294, #304: under a study's day restriction the controls only reach the
// days it permits. "Today" is Wednesday 11 March 2026 at noon; the 9th is a
// Monday, the 14th a Saturday.
describe('navigation under a day restriction', () => {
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
  const storeShowing = (day) => storeOn(key(day));
  // every watcher is stopped after its test: they share the half-minute ticker, which
  // starts its timer only for the first subscriber
  const stops = [];
  const keep = (...args) => {
    const stop = keepOnReachableDay(...args);
    stops.push(stop);
    return stop;
  };
  const complete = (store, day) => {
    store.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: key(day) } });
    store.dispatch({ type: SET_COMPLETE, payload: { date: key(day) } });
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 11, 12, 0));
  });

  afterEach(() => {
    stops.splice(0).forEach((stop) => stop());
    globalThis.GLOBALS = realGlobals;
    vi.useRealTimers();
  });

  describe('with no restriction (mode any)', () => {
    it('is the same as before: restrictedDays is null and any day that has begun is reachable', () => {
      restrict({ mode: 'any' });
      const store = storeShowing(11);

      expect(restrictedDays(store)).toBeNull();
      expect(isDateReachable(store, key(1))).toBe(true);
      expect(isDateReachable(store, key(12))).toBe(false);
      expect(adjacentDay(store, -1)).toBe(key(10));
      expect(adjacentDay(store, 1)).toBeNull();
    });
  });

  describe('weekday_weekend', () => {
    beforeEach(() => restrict({ mode: 'weekday_weekend' }));

    it('steps through the window and stops at its edges', () => {
      const store = storeShowing(11);

      expect(stepDay(store, -1)).toBe(true);
      expect(store.getState().currentDate).toBe(key(10));
      expect(stepDay(store, -1)).toBe(true);
      expect(store.getState().currentDate).toBe(key(9));
      expect(stepDay(store, -1)).toBe(false);
      expect(store.getState().currentDate).toBe(key(9));
      expect(adjacentDay(store, -1)).toBeNull();
    });

    it('has no Next from today, as without a restriction', () => {
      expect(adjacentDay(storeShowing(11), 1)).toBeNull();
    });

    it('refuses a day outside the window, by date picker or shortcut alike', () => {
      const store = storeShowing(11);
      const dispatch = vi.spyOn(store, 'dispatch');

      expect(goToDate(store, key(8))).toBe(false);
      expect(goToDate(store, key(12))).toBe(false);
      expect(dispatch).not.toHaveBeenCalled();
      expect(goToDate(store, key(9))).toBe(true);
    });

    it('can still open a complete day that has left the window, and steps to it', () => {
      const store = storeShowing(9);
      complete(store, 2);

      expect(isDateReachable(store, key(2))).toBe(true);
      expect(adjacentDay(store, -1)).toBe(key(2));
      expect(goToDate(store, key(2))).toBe(true);
    });

    it('offers only the other kind of day once one is complete', () => {
      // Saturday 14 complete, today Sunday 15: a weekend day is done, so of
      // Fri 13, Sat 14, Sun 15 only the weekday, Friday, is still to fill in
      vi.setSystemTime(new Date(2026, 2, 15, 12, 0));
      const store = storeShowing(15);
      complete(store, 14);

      const open = restrictedDays(store).filter((day) => day.state === 'open');

      expect(open.map((day) => day.dateKey)).toEqual([key(13)]);
      expect(adjacentDay(store, -1)).toBe(key(14));
    });
  });

  describe('fixed', () => {
    beforeEach(() => {
      restrict({ mode: 'fixed', fixed_days: [key(10), key(14)] });
      vi.setSystemTime(new Date(2026, 2, 20, 12, 0));
    });

    it('jumps between the two days, over the days between', () => {
      const store = storeShowing(14);

      expect(stepDay(store, -1)).toBe(true);
      expect(store.getState().currentDate).toBe(key(10));
      expect(stepDay(store, 1)).toBe(true);
      expect(store.getState().currentDate).toBe(key(14));
      expect(stepDay(store, 1)).toBe(false);
    });

    it('refuses any other day, however long ago', () => {
      const store = storeShowing(14);

      expect(goToDate(store, key(11))).toBe(false);
      expect(goToDate(store, key(1))).toBe(false);
    });

    it('does not step to a fixed day that has not arrived', () => {
      vi.setSystemTime(new Date(2026, 2, 12, 12, 0));
      const store = storeShowing(10);

      expect(adjacentDay(store, 1)).toBeNull();
      expect(goToDate(store, key(14))).toBe(false);
    });
  });

  describe('when no day can be filled in', () => {
    it('says why, and which day is outside the study', () => {
      restrict({ mode: 'fixed', fixed_days: [key(10), key(14)] });
      vi.setSystemTime(new Date(2026, 2, 5, 12, 0));
      const store = storeShowing(5);

      expect(restrictionOutcome(store)).toEqual({ kind: 'upcoming', dateKey: key(10) });
      expect(isDayOutsideRestriction(store, key(5))).toBe(true);
    });

    it('has no outcome and no day outside the study without a restriction', () => {
      restrict({ mode: 'any' });
      const store = storeShowing(1);

      expect(restrictionOutcome(store)).toBeNull();
      expect(isDayOutsideRestriction(store, key(1))).toBe(false);
    });

    it('treats a day that can be opened as inside the study', () => {
      restrict({ mode: 'weekday_weekend' });

      expect(isDayOutsideRestriction(storeShowing(10), key(10))).toBe(false);
      expect(isDayOutsideRestriction(storeShowing(10), key(2))).toBe(true);
    });
  });

  describe('keepOnReachableDay', () => {
    it('moves a first visit on an unpermitted day to the latest day still to fill in', () => {
      restrict({ mode: 'fixed', fixed_days: [key(10), key(14)] });
      vi.setSystemTime(new Date(2026, 2, 20, 12, 0));
      const store = storeOn(key(20));

      keep(store);

      expect(store.getState().currentDate).toBe(key(14));
    });

    it('prefers a day to fill in over a finished one, and falls back to a finished one', () => {
      restrict({ mode: 'fixed', fixed_days: [key(10), key(14)] });
      vi.setSystemTime(new Date(2026, 2, 20, 12, 0));
      const store = storeOn(key(20));
      complete(store, 14);
      keep(store);
      expect(store.getState().currentDate).toBe(key(10));

      complete(store, 10);
      store.dispatch({ type: SWITCH_DATE, payload: key(20) });
      expect(store.getState().currentDate).toBe(key(14));
    });

    it('closes the details panel on the way', () => {
      restrict({ mode: 'fixed', fixed_days: [key(10), key(14)] });
      const store = storeOn(key(11));
      store.dispatch({ type: SHOW_PANEL, payload: 'details' });

      keep(store);

      expect(store.getState().uipanel).toBeUndefined();
    });

    it('keeps watching: a later change to an unpermitted day is undone', () => {
      restrict({ mode: 'weekday_weekend' });
      const store = storeShowing(11);
      keep(store);

      store.dispatch({ type: SWITCH_DATE, payload: key(1) });

      expect(store.getState().currentDate).toBe(key(11));
    });

    it('moves the day in one change, so its own check does not run on a half-made move (#372)', () => {
      restrict({ mode: 'weekday_weekend' });
      const store = storeShowing(11);
      keep(store);
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const listener = vi.fn();
      store.subscribe(listener);

      store.dispatch({ type: SWITCH_DATE, payload: key(1) });

      expect(store.getState().currentDate).toBe(key(11));
      expect(error).not.toHaveBeenCalled();
      // the Respondent's own change, then the move back: two changes, not a pile
      expect(listener).toHaveBeenCalledTimes(2);
      error.mockRestore();
    });

    it('stops watching when unsubscribed', () => {
      restrict({ mode: 'weekday_weekend' });
      const store = storeShowing(11);
      const stop = keep(store);
      stop();

      store.dispatch({ type: SWITCH_DATE, payload: key(1) });

      expect(store.getState().currentDate).toBe(key(1));
    });

    it('does nothing without a restriction', () => {
      const store = storeShowing(1);
      const dispatch = vi.spyOn(store, 'dispatch');

      keep(store);

      expect(dispatch).not.toHaveBeenCalled();
    });

    it('does nothing when no day can be opened', () => {
      restrict({ mode: 'weekday_weekend', cutoff_date: key(1) });
      const store = storeShowing(11);

      keep(store);

      expect(store.getState().currentDate).toBe(key(11));
    });

    // a fixed day arrives at the Day boundary with nothing in the store changing
    it('moves to a day that has opened as the clock reaches it, with nothing else changing', () => {
      vi.useRealTimers(); // the block's own clock fakes only Date
      vi.useFakeTimers();
      restrict({ mode: 'fixed', fixed_days: [key(10), key(14)] });
      let now = new Date(2026, 2, 9, 12, 0);
      const store = storeOn(key(9));
      const stop = keep(store, () => now);
      expect(store.getState().currentDate).toBe(key(9)); // nothing open yet

      now = new Date(2026, 2, 10, 4, 0);
      vi.advanceTimersByTime(30000);

      expect(store.getState().currentDate).toBe(key(10));
      stop();
    });

    it('starts no timer without a restriction, and none is left after stopping', () => {
      vi.useRealTimers(); // the block's own clock fakes only Date
      vi.useFakeTimers();
      const store = storeShowing(11);
      const stop = keep(store);
      expect(vi.getTimerCount()).toBe(0);
      stop();

      restrict({ mode: 'weekday_weekend' });
      const stopRestricted = keep(store);
      expect(vi.getTimerCount()).toBe(1);
      stopRestricted();
      expect(vi.getTimerCount()).toBe(0);
    });

    it('reads the clock at each check, not once', () => {
      restrict({ mode: 'weekday_weekend' });
      const store = storeShowing(11);
      const now = new Date(2026, 2, 12, 12, 0);
      keep(store, () => now);

      store.dispatch({ type: SWITCH_DATE, payload: key(9) });

      expect(store.getState().currentDate).toBe(key(12));
    });
  });
});
