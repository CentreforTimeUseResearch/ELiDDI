import { combineReducers } from './store';
import { DIARY_STATUS } from './diaryStatus';
import { getCurrentDiaryDateKey } from '../utils/time';
import { isDiaryViewOnly } from '../utils/viewOnly';
import { PERSISTED_KEYS } from './persistence';
import {
  RESET_ONBOARDING,
  DISMISS_ONBOARDING,
  NEXT_INSTRUCTION,
  PREVIOUS_INSTRUCTION,
  SHOW_PANEL,
  HIDE_PANEL,
  SWITCH_DIMENSION,
  RESET_DIMENSION_INDEX,
  SWITCH_DATE,
  SET_DESKTOP_LAYOUT,
  SET_HORIZONTAL_ZOOM,
  ADD_TIMELINE,
  ADD_ENTRY,
  UPDATE_ENTRY,
  DELETE_ENTRY,
  CLEAR_DIARY,
  REMOVE_DIARIES,
  RESET_STATUS,
  SET_COMPLETE,
  REPLACE_STATE,
} from './actionTypes';

const onboardingStep = (state = 0, action) => {
  switch (action?.type) {
    case NEXT_INSTRUCTION:
      return state + 1; // put in upper bounds from GLOBAL
    case PREVIOUS_INSTRUCTION:
      return state - 1 >= 0 ? state - 1 : 0;
    case RESET_ONBOARDING:
      return 0;
    default:
      return state;
  }
};

const onboarding = (state = true, action) => {
  switch (action?.type) {
    case RESET_ONBOARDING:
      return true;
    case DISMISS_ONBOARDING:
      return false;
    default:
      return state;
  }
};

// in this case we can only show one panel at a time
const uipanel = (state = undefined, action) => {
  switch (action?.type) {
    case SHOW_PANEL:
      return action.payload;
    case HIDE_PANEL:
      return undefined;
    // onboarding opens a panel on one of its screens (showPanel) and closes it
    // on the next, but once dismissed (skip, Escape, "start") it no longer
    // renders to close it. Dismissing needs the onboarding dialog, which holds
    // the page modal, so any panel open then is the one onboarding opened (#381)
    case DISMISS_ONBOARDING:
      return undefined;
    default:
      return state;
  }
};

const currentDimensionIndex = (state = 0, action) => {
  switch (action?.type) {
    case SWITCH_DIMENSION:
      return action.payload;
    case RESET_DIMENSION_INDEX:
      return 0;
    default:
      return state;
  }
};

// transient viewport state (Phase 10.4) - driven by watchDesktopBreakpoint
// (src/utils/breakpoint.js), not diary data, so excluded from persistence
// (see appStore.js) same as uipanel/currentDimensionIndex above
const isDesktopLayout = (state = false, action) => {
  switch (action?.type) {
    case SET_DESKTOP_LAYOUT:
      return action.payload;
    default:
      return state;
  }
};

// transient viewport state (Phase 10.5), same treatment as isDesktopLayout
// above - not diary data, so excluded from persistence (see appStore.js).
// 1 = native scale (PX_PER_MINUTE); set by HorizontalTimelineAxis's zoom
// buttons (src/components/horizontalTimelineAxis/zoomConstants.js)
const horizontalZoomLevel = (state = 1, action) => {
  switch (action?.type) {
    case SET_HORIZONTAL_ZOOM:
      return action.payload;
    default:
      return state;
  }
};

// the stored Entry shape - picks only these fields off a payload, which
// also carries routing fields (date, dimensionIndex)
const toEntry = ({ startOffsetMins, endOffsetMins, id, activity }) => ({
  startOffsetMins,
  endOffsetMins,
  id,
  activity,
});

// per-Dimension Entry[] reducer, one Timeline's worth of Entries. Entries
// are addressed by id, never by array position - a position computed by a
// caller can be stale by the time it gets here
const timeline = (state = [], action) => {
  const payload = action?.payload;
  if (!payload) return state;
  switch (action.type) {
    case ADD_ENTRY:
      return [...state, toEntry(payload)];
    case UPDATE_ENTRY:
      if (!state.some((entry) => entry.id === payload.id)) {
        return state; // nothing to update - e.g. deleted since it was selected
      }
      return state.map((entry) => (entry.id === payload.id ? toEntry(payload) : entry));
    case DELETE_ENTRY:
      return state.filter((entry) => entry.id !== payload.id);
    default:
      return state;
  }
};

// one Diary's six per-Dimension Timelines. Uses direct index assignment on
// a copied array (not slice-splice) so it's correct regardless of which
// dimension index is touched first - slice-splice only produced correct
// results if every index had been touched at least once in order.
const dimensionTimelines = (state = [], action) => {
  const index = action?.payload?.dimensionIndex;
  if (index === undefined) return state;
  const next = [...state];
  switch (action?.type) {
    case ADD_TIMELINE:
      next[index] = [];
      return next;
    case ADD_ENTRY:
    case UPDATE_ENTRY:
    case DELETE_ENTRY:
      next[index] = timeline(next[index], action);
      return next;
    default:
      return state;
  }
};

// one Diary's status - see diaryStatus.js. Changing an Entry of a completed
// Diary puts it back in progress, so it can be submitted again
const diaryStatus = (state = DIARY_STATUS.IN_PROGRESS, action) => {
  switch (action?.type) {
    case RESET_STATUS:
    case ADD_ENTRY:
    case UPDATE_ENTRY:
    case DELETE_ENTRY:
      return DIARY_STATUS.IN_PROGRESS;
    case SET_COMPLETE:
      return DIARY_STATUS.COMPLETE;
    default:
      return state;
  }
};

// one Diary = its Timelines + its Diary status (see CONTEXT.md)
const diary = (state = { timelines: [], status: DIARY_STATUS.IN_PROGRESS }, action) => {
  if (action?.type === CLEAR_DIARY) {
    // empty Timelines, not none: a Timeline treats a missing one as a Diary
    // it still has to create
    return { timelines: state.timelines.map(() => []), status: DIARY_STATUS.IN_PROGRESS };
  }
  return {
    timelines: dimensionTimelines(state.timelines, action),
    status: diaryStatus(state.status, action),
  };
};

// the actions that change a Diary's Entries or put it back in progress. A
// view-only Diary (utils/viewOnly.js: completed, under a weekday_weekend day
// restriction) refuses them, whatever dispatches them. SET_COMPLETE and
// REPLACE_STATE are not here: finishing a Diary, and a login or server
// snapshot replacing the state wholesale, are not edits
const EDITS = new Set([ADD_ENTRY, UPDATE_ENTRY, DELETE_ENTRY, CLEAR_DIARY, RESET_STATUS]);

// drops the Diaries for `dates`, but never a completed one (an expired day is
// an incomplete one; a finished Diary is the Respondent's result and is kept)
const withoutDiaries = (state, dates = []) => {
  const doomed = dates.filter(
    (date) => state[date] !== undefined && state[date].status !== DIARY_STATUS.COMPLETE
  );
  if (doomed.length === 0) {
    return state;
  }
  return Object.fromEntries(Object.entries(state).filter(([date]) => !doomed.includes(date)));
};

// all Diaries, keyed by date (YYYY-MM-DD)
const diaries = (state = {}, action) => {
  if (action?.type === REMOVE_DIARIES) {
    return withoutDiaries(state, action.payload?.dates);
  }
  const dateKey = action?.payload?.date;
  if (!dateKey) return state;
  if (EDITS.has(action.type) && isDiaryViewOnly(state[dateKey])) {
    return state;
  }
  // ADD_TIMELINE empties a Timeline, so it is refused for one that exists; a
  // Timeline that is missing may still be made (the Timeline asks for it)
  if (
    action.type === ADD_TIMELINE &&
    isDiaryViewOnly(state[dateKey]) &&
    state[dateKey].timelines[action.payload.dimensionIndex]
  ) {
    return state;
  }
  switch (action?.type) {
    case ADD_TIMELINE:
    case ADD_ENTRY:
    case UPDATE_ENTRY:
    case DELETE_ENTRY:
    case CLEAR_DIARY:
    case RESET_STATUS:
    case SET_COMPLETE:
      return { ...state, [dateKey]: diary(state[dateKey], action) };
    default:
      return state;
  }
};

// currently-viewed date - persisted like any other diary data (see
// appStore.js), so the default below only matters on the very
// first-ever load, before anything has been persisted
const currentDate = (state = getCurrentDiaryDateKey(), action) => {
  switch (action?.type) {
    case SWITCH_DATE:
      return action.payload;
    default:
      return state;
  }
};

const combined = combineReducers({
  onboarding,
  onboardingStep,
  uipanel,
  currentDimensionIndex,
  isDesktopLayout,
  horizontalZoomLevel,
  currentDate,
  diaries,
});

// REPLACE_STATE: the persisted slices (PERSISTED_KEYS) become exactly the
// payload's, and any the payload leaves out go back to their defaults. Used
// when a Respondent logs in (their own diary replaces whatever was there),
// logs out (back to empty) and when a server snapshot is merged in. Transient
// UI state is reset, since what was open referred to the old diary - except
// the viewport slices, which describe the screen, not the diary.
// The caller validates the payload (see restoreSyncedState in persistence.js).
export const eliddiReducer = (state, action) => {
  if (action?.type !== REPLACE_STATE) {
    return combined(state, action);
  }
  const saved = action.payload ?? {};
  const next = combined(undefined, {});
  next.isDesktopLayout = state?.isDesktopLayout ?? next.isDesktopLayout;
  next.horizontalZoomLevel = state?.horizontalZoomLevel ?? next.horizontalZoomLevel;
  PERSISTED_KEYS.forEach((key) => {
    if (key in saved) {
      next[key] = saved[key];
    }
  });
  return next;
};
