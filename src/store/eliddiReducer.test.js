import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eliddiReducer } from './eliddiReducer';
import { DIARY_STATUS } from './diaryStatus';
import {
  RESET_STATUS,
  SET_COMPLETE,
  SWITCH_DATE,
  SET_HORIZONTAL_ZOOM,
  ADD_TIMELINE,
  ADD_ENTRY,
  UPDATE_ENTRY,
  DELETE_ENTRY,
  CLEAR_DIARY,
  REMOVE_DIARIES,
  REPLACE_STATE,
  SHOW_PANEL,
  DISMISS_ONBOARDING,
  RESET_ONBOARDING,
  SWITCH_DIMENSION,
  SET_DESKTOP_LAYOUT,
} from './actionTypes';

const DATE = '2026-08-21';

describe('eliddiReducer - status', () => {
  it('starts a new Diary in progress', () => {
    const state = eliddiReducer(undefined, {
      type: ADD_TIMELINE,
      payload: { date: DATE, dimensionIndex: 0 },
    });
    expect(state.diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
  });

  // regression coverage (#143): SET_COMPLETE used to store the string '100'
  // while every other path stored a number, so status had no single type
  it('marks a Diary complete on SET_COMPLETE, as a number', () => {
    const state = eliddiReducer(undefined, { type: SET_COMPLETE, payload: { date: DATE } });
    expect(state.diaries[DATE].status).toBe(DIARY_STATUS.COMPLETE);
    expect(typeof state.diaries[DATE].status).toBe('number');
  });

  it('returns a Diary to in progress on RESET_STATUS', () => {
    const completedState = eliddiReducer(undefined, {
      type: SET_COMPLETE,
      payload: { date: DATE },
    });
    const resetState = eliddiReducer(completedState, {
      type: RESET_STATUS,
      payload: { date: DATE },
    });
    expect(resetState.diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
  });

  // editing a completed Diary puts it back in progress, so it can be submitted again
  describe('editing a completed Diary', () => {
    const OTHER_DATE = '2026-08-22';
    const entryPayload = (date, id = 0) => ({
      date,
      dimensionIndex: 0,
      id,
      startOffsetMins: 0,
      endOffsetMins: 10,
      activity: 'Sleeping',
    });
    const completeDiaryWithEntry = (date) =>
      [
        { type: ADD_ENTRY, payload: entryPayload(date) },
        { type: SET_COMPLETE, payload: { date } },
      ].reduce(eliddiReducer, undefined);

    it.each([
      [ADD_ENTRY, entryPayload(DATE, 1)],
      [UPDATE_ENTRY, { ...entryPayload(DATE), activity: 'Working' }],
      [DELETE_ENTRY, entryPayload(DATE)],
    ])('puts it back in progress on %s', (type, payload) => {
      const complete = completeDiaryWithEntry(DATE);
      expect(complete.diaries[DATE].status).toBe(DIARY_STATUS.COMPLETE);

      const after = eliddiReducer(complete, { type, payload });

      expect(after.diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
    });

    it('leaves the other date Diary complete', () => {
      const both = eliddiReducer(completeDiaryWithEntry(OTHER_DATE), {
        type: SET_COMPLETE,
        payload: { date: DATE },
      });

      const after = eliddiReducer(both, { type: ADD_ENTRY, payload: entryPayload(DATE, 1) });

      expect(after.diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
      expect(after.diaries[OTHER_DATE]).toBe(both.diaries[OTHER_DATE]);
      expect(after.diaries[OTHER_DATE].status).toBe(DIARY_STATUS.COMPLETE);
    });

    it('changes nothing else about the Diary, which stays in progress', () => {
      const inProgress = eliddiReducer(undefined, {
        type: ADD_ENTRY,
        payload: entryPayload(DATE),
      });

      const after = eliddiReducer(inProgress, { type: ADD_ENTRY, payload: entryPayload(DATE, 1) });

      expect(after.diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
      expect(after.diaries[DATE].timelines[0].map((e) => e.id)).toEqual([0, 1]);
    });

    it('keeps a completed status for an action that touches no Entry', () => {
      const after = eliddiReducer(completeDiaryWithEntry(DATE), {
        type: ADD_TIMELINE,
        payload: { date: DATE, dimensionIndex: 1 },
      });

      expect(after.diaries[DATE].status).toBe(DIARY_STATUS.COMPLETE);
    });
  });

  it('tracks status independently per date', () => {
    const otherDate = '2026-08-22';
    const state = eliddiReducer(undefined, { type: SET_COMPLETE, payload: { date: DATE } });

    expect(state.diaries[DATE].status).toBe(DIARY_STATUS.COMPLETE);
    expect(state.diaries[otherDate]).toBeUndefined();
  });
});

describe('eliddiReducer - entries', () => {
  const DIMENSION = 2;

  function entry(id, activity) {
    return { id, activity, startOffsetMins: id * 10, endOffsetMins: id * 10 + 10 };
  }

  // three entries, ids 0..2, on DATE/DIMENSION
  function stateWithEntries() {
    return [entry(0, 'Home'), entry(1, 'Work'), entry(2, 'Shop')].reduce(
      (state, e) =>
        eliddiReducer(state, {
          type: ADD_ENTRY,
          payload: { date: DATE, dimensionIndex: DIMENSION, ...e },
        }),
      undefined
    );
  }

  function timelineOf(state) {
    return state.diaries[DATE].timelines[DIMENSION];
  }

  it('replaces the matching entry by id on UPDATE_ENTRY, keeping its position', () => {
    const state = eliddiReducer(stateWithEntries(), {
      type: UPDATE_ENTRY,
      payload: { date: DATE, dimensionIndex: DIMENSION, ...entry(1, 'Gym') },
    });

    expect(timelineOf(state).map((e) => e.activity)).toEqual(['Home', 'Gym', 'Shop']);
  });

  // regression coverage (#143): UPDATE_ENTRY used to splice at a
  // caller-supplied array index. A missing or -1 index evaluated
  // state.slice(0, -1) + entry + state.slice(0) - dropping the last entry,
  // then re-appending the whole timeline, duplicating every entry
  it.each([
    ['an id that is not in the timeline', { ...entry(9, 'Gym') }],
    ['a stale index of -1 for an unknown id', { ...entry(9, 'Gym'), index: -1 }],
  ])('leaves the timeline unchanged on UPDATE_ENTRY for %s', (_, update) => {
    const before = stateWithEntries();

    const after = eliddiReducer(before, {
      type: UPDATE_ENTRY,
      payload: { date: DATE, dimensionIndex: DIMENSION, ...update },
    });

    expect(timelineOf(after)).toEqual(timelineOf(before));
  });

  it('ignores any index in the UPDATE_ENTRY payload, resolving by id', () => {
    const state = eliddiReducer(stateWithEntries(), {
      type: UPDATE_ENTRY,
      payload: { date: DATE, dimensionIndex: DIMENSION, ...entry(2, 'Gym'), index: 0 },
    });

    expect(timelineOf(state).map((e) => e.activity)).toEqual(['Home', 'Work', 'Gym']);
  });

  it('removes the matching entry by id on DELETE_ENTRY', () => {
    const state = eliddiReducer(stateWithEntries(), {
      type: DELETE_ENTRY,
      payload: { date: DATE, dimensionIndex: DIMENSION, id: 1 },
    });

    expect(timelineOf(state).map((e) => e.id)).toEqual([0, 2]);
  });

  // #114: the Navbar's Reset
  it('empties every Timeline of the dated Diary on CLEAR_DIARY, keeping the other days', () => {
    const before = stateWithEntries();
    const other = eliddiReducer(before, {
      type: ADD_ENTRY,
      payload: { date: '2026-08-22', dimensionIndex: 0, ...entry(9, 'Rest') },
    });

    const state = eliddiReducer(other, { type: CLEAR_DIARY, payload: { date: DATE } });

    expect(state.diaries[DATE].timelines.every((t) => Array.isArray(t) && t.length === 0)).toBe(
      true
    );
    expect(state.diaries[DATE].timelines).toHaveLength(other.diaries[DATE].timelines.length);
    expect(state.diaries['2026-08-22']).toBe(other.diaries['2026-08-22']);
  });

  it('sets the cleared Diary back to in progress', () => {
    const complete = eliddiReducer(stateWithEntries(), {
      type: SET_COMPLETE,
      payload: { date: DATE },
    });

    const state = eliddiReducer(complete, { type: CLEAR_DIARY, payload: { date: DATE } });

    expect(state.diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
  });

  // hardening (#143): the per-Dimension timeline reducer destructured
  // action.payload unconditionally - safe only because its one caller
  // happens to filter out payload-less actions first
  it.each([ADD_ENTRY, UPDATE_ENTRY, DELETE_ENTRY, ADD_TIMELINE, SET_COMPLETE, CLEAR_DIARY])(
    'does not throw for a %s action with no payload',
    (type) => {
      const before = stateWithEntries();
      expect(() => eliddiReducer(before, { type })).not.toThrow();
      expect(eliddiReducer(before, { type }).diaries).toBe(before.diaries);
    }
  );
});

describe('eliddiReducer - currentDate', () => {
  it('switches the current date on SWITCH_DATE', () => {
    const state = eliddiReducer(undefined, { type: SWITCH_DATE, payload: DATE });
    expect(state.currentDate).toBe(DATE);
  });
});

// #381: onboarding opens a panel on one screen; dismissing it must not leave it open
describe('eliddiReducer - dismissing onboarding', () => {
  it('closes the panel that onboarding had open', () => {
    let state = eliddiReducer(undefined, { type: SHOW_PANEL, payload: 'details' });
    expect(state.uipanel).toBe('details');
    state = eliddiReducer(state, { type: DISMISS_ONBOARDING });
    expect(state.onboarding).toBe(false);
    expect(state.uipanel).toBeUndefined();
  });

  it('is fine with no panel open', () => {
    const state = eliddiReducer(undefined, { type: DISMISS_ONBOARDING });
    expect(state.uipanel).toBeUndefined();
  });

  it('does not close a panel when onboarding is only reopened', () => {
    let state = eliddiReducer(undefined, { type: SHOW_PANEL, payload: 'details' });
    state = eliddiReducer(state, { type: RESET_ONBOARDING });
    expect(state.uipanel).toBe('details');
  });
});

describe('eliddiReducer - horizontalZoomLevel', () => {
  it('defaults to native scale (1)', () => {
    const state = eliddiReducer(undefined, { type: '@@INIT' });
    expect(state.horizontalZoomLevel).toBe(1);
  });

  it('sets the zoom level on SET_HORIZONTAL_ZOOM', () => {
    const state = eliddiReducer(undefined, { type: SET_HORIZONTAL_ZOOM, payload: 2.5 });
    expect(state.horizontalZoomLevel).toBe(2.5);
  });
});

// #208: a Respondent's diary replaces whatever was in the store (login,
// logout, a merge with the server's copy)
describe('eliddiReducer - REPLACE_STATE', () => {
  const diary = {
    timelines: [[{ id: 0, startOffsetMins: 0, endOffsetMins: 10, activity: 'x' }]],
    status: 0,
  };

  it('takes the persisted slices from the payload', () => {
    const state = eliddiReducer(undefined, {
      type: REPLACE_STATE,
      payload: {
        onboarding: false,
        onboardingStep: 2,
        currentDate: DATE,
        diaries: { [DATE]: diary },
      },
    });

    expect(state.onboarding).toBe(false);
    expect(state.onboardingStep).toBe(2);
    expect(state.currentDate).toBe(DATE);
    expect(state.diaries[DATE]).toBe(diary);
  });

  it('puts any slice the payload leaves out back to its default', () => {
    const before = eliddiReducer(undefined, {
      type: REPLACE_STATE,
      payload: { onboarding: false, onboardingStep: 2, diaries: { [DATE]: diary } },
    });

    const after = eliddiReducer(before, { type: REPLACE_STATE, payload: {} });

    expect(after.onboarding).toBe(true);
    expect(after.onboardingStep).toBe(0);
    expect(after.diaries).toEqual({});
  });

  it('closes whatever was open, which referred to the old diary', () => {
    let state = eliddiReducer(undefined, { type: SHOW_PANEL, payload: 'details' });
    state = eliddiReducer(state, { type: SWITCH_DIMENSION, payload: 3 });

    state = eliddiReducer(state, { type: REPLACE_STATE, payload: {} });

    expect(state.uipanel).toBeUndefined();
    expect(state.currentDimensionIndex).toBe(0);
  });

  it('keeps the viewport slices, which describe the screen and not the diary', () => {
    let state = eliddiReducer(undefined, { type: SET_DESKTOP_LAYOUT, payload: true });
    state = eliddiReducer(state, { type: SET_HORIZONTAL_ZOOM, payload: 2.5 });

    state = eliddiReducer(state, { type: REPLACE_STATE, payload: {} });

    expect(state.isDesktopLayout).toBe(true);
    expect(state.horizontalZoomLevel).toBe(2.5);
  });

  it('copes with no payload at all', () => {
    expect(() => eliddiReducer(undefined, { type: REPLACE_STATE })).not.toThrow();
  });
});

// #318, epic #294: under a weekday_weekend day restriction a completed Diary is
// view-only, so the store refuses every change to it, whatever dispatches it
describe('eliddiReducer - a completed Diary under a day restriction', () => {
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

  const entry = { dimensionIndex: 0, date: DATE, id: 0, startOffsetMins: 0, endOffsetMins: 30 };
  const completedState = () => {
    let state = eliddiReducer(undefined, {
      type: ADD_TIMELINE,
      payload: { dimensionIndex: 0, date: DATE },
    });
    state = eliddiReducer(state, { type: ADD_ENTRY, payload: { ...entry, activity: 'Reading' } });
    return eliddiReducer(state, { type: SET_COMPLETE, payload: { date: DATE } });
  };
  const edits = [
    ['ADD_ENTRY', { type: ADD_ENTRY, payload: { ...entry, id: 1, activity: 'Eating' } }],
    ['UPDATE_ENTRY', { type: UPDATE_ENTRY, payload: { ...entry, activity: 'Sleeping' } }],
    ['DELETE_ENTRY', { type: DELETE_ENTRY, payload: { dimensionIndex: 0, date: DATE, id: 0 } }],
    ['CLEAR_DIARY', { type: CLEAR_DIARY, payload: { date: DATE } }],
    ['RESET_STATUS', { type: RESET_STATUS, payload: { date: DATE } }],
  ];

  describe('under weekday_weekend', () => {
    beforeEach(() => restrict({ mode: 'weekday_weekend' }));

    it.each(edits)('refuses %s, leaving the Diaries as they were', (_name, action) => {
      const state = completedState();

      expect(eliddiReducer(state, action).diaries).toBe(state.diaries);
    });

    it('never lets a completed Diary go back to in progress, whatever is tried', () => {
      const state = edits.reduce(
        (current, [, action]) => eliddiReducer(current, action),
        completedState()
      );

      expect(state.diaries[DATE].status).toBe(DIARY_STATUS.COMPLETE);
      expect(state.diaries[DATE].timelines[0]).toHaveLength(1);
    });

    it('refuses ADD_TIMELINE for a Timeline that exists, which would empty it', () => {
      const state = completedState();

      const after = eliddiReducer(state, {
        type: ADD_TIMELINE,
        payload: { dimensionIndex: 0, date: DATE },
      });

      expect(after.diaries).toBe(state.diaries);
    });

    it('still makes a Timeline that is missing, which the Timeline asks for', () => {
      const state = completedState();

      const after = eliddiReducer(state, {
        type: ADD_TIMELINE,
        payload: { dimensionIndex: 3, date: DATE },
      });

      expect(after.diaries[DATE].timelines[3]).toEqual([]);
      expect(after.diaries[DATE].timelines[0]).toHaveLength(1);
      expect(after.diaries[DATE].status).toBe(DIARY_STATUS.COMPLETE);
    });

    it('still edits a Diary that is in progress, and another day', () => {
      const state = completedState();
      const other = { ...entry, date: '2026-08-22', activity: 'Walking' };

      const after = eliddiReducer(state, { type: ADD_ENTRY, payload: other });

      expect(after.diaries['2026-08-22'].timelines[0]).toHaveLength(1);
      expect(after.diaries['2026-08-22'].status).toBe(DIARY_STATUS.IN_PROGRESS);
      expect(after.diaries[DATE]).toBe(state.diaries[DATE]);
    });

    it('can still complete a Diary, and a login can still replace the state', () => {
      const state = completedState();

      expect(eliddiReducer(state, { type: SET_COMPLETE, payload: { date: DATE } }).diaries).toEqual(
        state.diaries
      );
      expect(eliddiReducer(state, { type: REPLACE_STATE, payload: {} }).diaries).toEqual({});
    });
  });

  describe.each([
    ['fixed', { mode: 'fixed', fixed_days: ['2026-08-21', '2026-08-22'] }],
    ['any', { mode: 'any' }],
    ['no restriction', undefined],
  ])('under %s', (_name, restriction) => {
    beforeEach(() => restrict(restriction));

    it.each(edits)('allows %s, as before', (_editName, action) => {
      const state = completedState();

      expect(eliddiReducer(state, action).diaries).not.toBe(state.diaries);
    });

    it('puts a completed Diary back in progress when an Entry changes, as before', () => {
      const state = completedState();

      const after = eliddiReducer(state, edits[1][1]);

      expect(after.diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
    });
  });
});

// #307, epic #294: REMOVE_DIARIES deletes whole Diaries (an expired day)
describe('eliddiReducer - REMOVE_DIARIES', () => {
  const diaryOn = (state, date, complete = false) => {
    const next = eliddiReducer(state, {
      type: ADD_ENTRY,
      payload: {
        date,
        dimensionIndex: 0,
        id: 0,
        startOffsetMins: 0,
        endOffsetMins: 10,
        activity: 'Reading',
      },
    });
    return complete ? eliddiReducer(next, { type: SET_COMPLETE, payload: { date } }) : next;
  };
  const threeDays = () => {
    let state = diaryOn(undefined, '2026-08-19');
    state = diaryOn(state, '2026-08-20');
    return diaryOn(state, '2026-08-21', true);
  };

  it('removes the Diaries for the dates, and only those', () => {
    const after = eliddiReducer(threeDays(), {
      type: REMOVE_DIARIES,
      payload: { dates: ['2026-08-19'] },
    });

    expect(Object.keys(after.diaries)).toEqual(['2026-08-20', '2026-08-21']);
  });

  it('never removes a completed Diary', () => {
    const state = threeDays();

    const after = eliddiReducer(state, {
      type: REMOVE_DIARIES,
      payload: { dates: ['2026-08-21', '2026-08-20'] },
    });

    expect(Object.keys(after.diaries)).toEqual(['2026-08-19', '2026-08-21']);
  });

  it('leaves the Diaries as they were for dates it does not hold, or none at all', () => {
    const state = threeDays();

    expect(
      eliddiReducer(state, { type: REMOVE_DIARIES, payload: { dates: ['2000-01-01'] } }).diaries
    ).toBe(state.diaries);
    expect(eliddiReducer(state, { type: REMOVE_DIARIES, payload: { dates: [] } }).diaries).toBe(
      state.diaries
    );
    expect(eliddiReducer(state, { type: REMOVE_DIARIES }).diaries).toBe(state.diaries);
  });

  it('leaves everything outside the Diaries alone', () => {
    const state = threeDays();

    const after = eliddiReducer(state, {
      type: REMOVE_DIARIES,
      payload: { dates: ['2026-08-19'] },
    });

    expect(after.currentDate).toBe(state.currentDate);
    expect(after.onboarding).toBe(state.onboarding);
  });
});
