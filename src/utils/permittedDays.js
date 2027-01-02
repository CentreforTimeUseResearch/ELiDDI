import { DIARY_STATUS } from '../store/diaryStatus';
import { addDaysToDateKey } from './time';

// Which Diary days a Respondent may fill in under the study's day restriction
// (general.day_restriction, epic #294; behaviour in
// docs/design/flows/navigate.md, terms in CONTEXT.md). Pure: everything it
// needs (the restriction, the Diaries, the time, the Day boundary) is passed
// in, so it is tested without a store, a DOM or a clock.
//
// A "day" below is a Diary day: a "YYYY-MM-DD" key, running from the Day
// boundary (04:00 by default), not from midnight.

export const DAY_STATE = Object.freeze({
  // may be filled in now
  OPEN: 'open',
  // finished: can be looked at, and is what the weekday/weekend lock reads.
  // Under weekday_weekend it is view-only (navigate flow): an edit would
  // return it to in progress, lifting the lock and risking its expiry. This
  // module only says so; the timeline and store enforce it
  COMPLETE: 'complete',
  // a fixed day that has not arrived yet: listed, cannot be opened
  UPCOMING: 'upcoming',
});

const DEFAULT_WINDOW_HOURS = 48;
const HOURS_PER_DAY = 24;

// the Diary day that `now` falls in. Local clock, like getCurrentDiaryDateKey
// in time.js, but with the time and the boundary passed in
export function diaryDateKeyAt(now, dayBoundaryMins) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const calendarDay = `${year}-${month}-${day}`;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return nowMinutes < dayBoundaryMins ? addDaysToDateKey(calendarDay, -1) : calendarDay;
}

// 'weekday' or 'weekend' by the Diary day's own date (Saturday and Sunday are
// weekend; public holidays are not special)
export function dayKind(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const weekDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekDay === 0 || weekDay === 6 ? 'weekend' : 'weekday';
}

function windowDays(restriction) {
  return Math.floor((restriction.window_hours ?? DEFAULT_WINDOW_HOURS) / HOURS_PER_DAY);
}

// the moment a weekday_weekend day stops being fillable: the start of Diary day
// D + window + 1 (D+3, 04:00 with the defaults). Built from local date parts,
// not by adding hours, so it stays at the Day boundary across a clock change.
// Returns a timestamp, or null where the restriction has no deadline (any,
// fixed)
export function getDayDeadline(restriction, dateKey, dayBoundaryMins) {
  if (restriction?.mode !== 'weekday_weekend') {
    return null;
  }
  const [year, month, day] = addDaysToDateKey(dateKey, windowDays(restriction) + 1)
    .split('-')
    .map(Number);
  return new Date(
    year,
    month - 1,
    day,
    Math.floor(dayBoundaryMins / 60),
    dayBoundaryMins % 60
  ).getTime();
}

// Has this Diary expired? Under weekday_weekend, an incomplete Diary whose
// deadline has passed: it has left the window and is removed from the
// Respondent's device (#307), but the server's copy is kept (#312). A completed
// Diary never expires. The same answer as getPermittedDays leaving the day out
// of its list. diary is the store's { timelines, status } (or undefined)
export function isDayExpired(restriction, diary, dateKey, now, dayBoundaryMins) {
  if (restriction?.mode !== 'weekday_weekend' || diary?.status === DIARY_STATUS.COMPLETE) {
    return false;
  }
  return now.getTime() >= getDayDeadline(restriction, dateKey, dayBoundaryMins);
}

// Has this Diary been discarded? Under weekday_weekend, an incomplete Diary
// whose kind (weekday or weekend) already has a completed Diary: completing a
// day discards the other started ones of its kind (#305), from this device only,
// the server keeps its copy. Like expiry it is a function of the Diaries
// themselves, so every device and the sync layer reach the same answer without a
// list of discarded days (#368). diaries is every Diary known, { [dateKey]: diary }
export function isDayDiscarded(restriction, diary, dateKey, diaries) {
  if (restriction?.mode !== 'weekday_weekend' || diary?.status === DIARY_STATUS.COMPLETE) {
    return false;
  }
  const kind = dayKind(dateKey);
  return Object.entries(diaries ?? {}).some(
    ([other, candidate]) =>
      other !== dateKey && dayKind(other) === kind && candidate?.status === DIARY_STATUS.COMPLETE
  );
}

// has this Diary anything in it? (a Timeline slot may be null or empty)
export const hasEntries = (diary) =>
  (diary?.timelines ?? []).some((timeline) => Array.isArray(timeline) && timeline.length > 0);

// Completing a day under weekday_weekend makes every other incomplete Diary of
// its kind (weekday or weekend) no longer permitted, so they are discarded from
// this device when it is submitted (epic #294, #305): the Diaries that would go
// -> [dateKey] oldest first, only those with something in them to lose. Nothing
// under fixed, any or no restriction; nothing for a Diary already complete.
export function daysDiscardedByCompleting(restriction, diaries, dateKey) {
  if (restriction?.mode !== 'weekday_weekend' || isComplete(diaries, dateKey)) {
    return [];
  }
  const kind = dayKind(dateKey);
  return Object.entries(diaries ?? {})
    .filter(
      ([other, diary]) =>
        other !== dateKey &&
        dayKind(other) === kind &&
        diary?.status !== DIARY_STATUS.COMPLETE &&
        hasEntries(diary)
    )
    .map(([other]) => other)
    .sort();
}

const isComplete = (diaries, dateKey) => diaries?.[dateKey]?.status === DIARY_STATUS.COMPLETE;

function item(restriction, dateKey, state, dayBoundaryMins) {
  return {
    dateKey,
    state,
    kind: restriction.mode === 'weekday_weekend' ? dayKind(dateKey) : null,
    deadline: getDayDeadline(restriction, dateKey, dayBoundaryMins),
  };
}

function fixedDays(restriction, diaries, today, dayBoundaryMins) {
  return [...restriction.fixed_days].sort().map((dateKey) => {
    let state = DAY_STATE.OPEN;
    if (isComplete(diaries, dateKey)) {
      state = DAY_STATE.COMPLETE;
    } else if (dateKey > today) {
      state = DAY_STATE.UPCOMING;
    }
    return item(restriction, dateKey, state, dayBoundaryMins);
  });
}

function weekdayWeekendDays(restriction, diaries, today, dayBoundaryMins) {
  const completeDays = Object.keys(diaries ?? {}).filter((dateKey) => isComplete(diaries, dateKey));
  const completeKinds = new Set(completeDays.map(dayKind));

  // today and the days before it that are still inside the window, oldest
  // first, never after the cut-off date
  const open = [];
  for (let back = windowDays(restriction); back >= 0; back--) {
    const dateKey = addDaysToDateKey(today, -back);
    if (restriction.cutoff_date && dateKey > restriction.cutoff_date) {
      continue;
    }
    // the lock: a complete weekday leaves only weekend days, and the reverse
    if (completeKinds.has(dayKind(dateKey))) {
      continue;
    }
    open.push(dateKey);
  }

  const days = [
    ...completeDays.map((dateKey) => [dateKey, DAY_STATE.COMPLETE]),
    ...open.map((dateKey) => [dateKey, DAY_STATE.OPEN]),
  ];
  return days
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([dateKey, state]) => item(restriction, dateKey, state, dayBoundaryMins));
}

// The days a Respondent can see in the date picker under `restriction`, oldest
// first, each `{ dateKey, state, kind, deadline }` (state: DAY_STATE; kind:
// 'weekday' | 'weekend' under weekday_weekend, else null; deadline: timestamp
// or null).
//
// Returns null when there is no restriction (absent, or mode 'any'): any day up
// to today is allowed and the list cannot be enumerated. Use isDayPermitted to
// ask about one day without caring which case it is.
//
// - fixed: exactly the two fixed_days, in any order, no window; a day that has
//   not arrived is UPCOMING.
// - weekday_weekend: every complete Diary (to view), plus the days inside the
//   window that are still fillable. Once one kind is complete only the other
//   kind is fillable; with both complete nothing is OPEN. Days that have left
//   the window are not listed (their Diary, if incomplete, has expired).
//
// diaries is the store's { [dateKey]: { status, ... } }; now a Date;
// dayBoundaryMins the Day boundary in minutes after midnight.
export function getPermittedDays(restriction, diaries, now, dayBoundaryMins) {
  const today = diaryDateKeyAt(now, dayBoundaryMins);
  if (restriction?.mode === 'fixed') {
    return fixedDays(restriction, diaries, today, dayBoundaryMins);
  }
  if (restriction?.mode === 'weekday_weekend') {
    return weekdayWeekendDays(restriction, diaries, today, dayBoundaryMins);
  }
  return null;
}

// Why is there no day to fill in? null when there is one, or without a
// restriction. Otherwise one of (epic #294, #310):
//   { kind: 'finished' }                both days are complete
//   { kind: 'upcoming', dateKey }       fixed: nothing yet, the next day opens on dateKey
//   { kind: 'cutoff', dateKey }         weekday_weekend: the cut-off date has passed
//   { kind: 'waiting', needed }         weekday_weekend: one kind is complete and no day
//                                       of the other kind ('weekday' | 'weekend') is in
//                                       the window
//   { kind: 'nothing' }                 none of those (should not happen)
// so the page can say what is going on instead of showing an empty picker.
export function getRestrictionOutcome(restriction, diaries, now, dayBoundaryMins) {
  const days = getPermittedDays(restriction, diaries, now, dayBoundaryMins);
  if (days === null || days.some((day) => day.state === DAY_STATE.OPEN)) {
    return null;
  }
  const completeDays = days.filter((day) => day.state === DAY_STATE.COMPLETE);
  if (restriction.mode === 'fixed') {
    if (completeDays.length === restriction.fixed_days.length) {
      return { kind: 'finished' };
    }
    const next = days.find((day) => day.state === DAY_STATE.UPCOMING);
    return next ? { kind: 'upcoming', dateKey: next.dateKey } : { kind: 'nothing' };
  }
  const completeKinds = new Set(completeDays.map((day) => day.kind));
  if (completeKinds.size === 2) {
    return { kind: 'finished' };
  }
  const today = diaryDateKeyAt(now, dayBoundaryMins);
  if (restriction.cutoff_date && today > restriction.cutoff_date) {
    return { kind: 'cutoff', dateKey: restriction.cutoff_date };
  }
  if (completeKinds.size === 1) {
    return { kind: 'waiting', needed: completeKinds.has('weekday') ? 'weekend' : 'weekday' };
  }
  return { kind: 'nothing' };
}

// May this Diary day be opened right now? (UPCOMING days may not.) Without a
// restriction that is any day up to today.
export function isDayPermitted(restriction, diaries, now, dayBoundaryMins, dateKey) {
  const days = getPermittedDays(restriction, diaries, now, dayBoundaryMins);
  if (days === null) {
    return dateKey <= diaryDateKeyAt(now, dayBoundaryMins);
  }
  return days.some((day) => day.dateKey === dateKey && day.state !== DAY_STATE.UPCOMING);
}

// Should the date dialog open by itself when the diary opens, so the
// Respondent sees which days they may fill in before they start (#554)? Yes
// under a restriction that limits the days (fixed, weekday_weekend), for new
// and returning Respondents alike; no under 'any' or none, where there is
// nothing to choose between. The one place to change if testers find the
// dialog too much for returning Respondents (docs/design/flows/navigate.md)
export function shouldOfferDayChoice(restriction) {
  return restriction?.mode === 'fixed' || restriction?.mode === 'weekday_weekend';
}
