import { describe, it, expect } from 'vitest';
import { DIARY_STATUS } from '../store/diaryStatus';
import {
  DAY_STATE,
  dayKind,
  diaryDateKeyAt,
  getDayDeadline,
  daysDiscardedByCompleting,
  getPermittedDays,
  getRestrictionOutcome,
  isDayDiscarded,
  isDayExpired,
  isDayPermitted,
  shouldOfferDayChoice,
} from './permittedDays';

const BOUNDARY = 240; // 04:00

// local-time dates, like the app's own clock. March 2026: the 9th is a Monday,
// the 14th a Saturday, the 15th a Sunday
const at = (day, hour = 12, minute = 0, month = 3) => new Date(2026, month - 1, day, hour, minute);
const key = (day) => `2026-03-${String(day).padStart(2, '0')}`;
const complete = (...days) =>
  Object.fromEntries(
    days.map((day) => [key(day), { timelines: [], status: DIARY_STATUS.COMPLETE }])
  );
const inProgress = (...days) =>
  Object.fromEntries(
    days.map((day) => [key(day), { timelines: [[]], status: DIARY_STATUS.IN_PROGRESS }])
  );

const weekdayWeekend = { mode: 'weekday_weekend' };
const keys = (days, state) =>
  days.filter((day) => !state || day.state === state).map((day) => day.dateKey);

describe('diaryDateKeyAt', () => {
  it('is the same calendar day from the Day boundary on', () => {
    expect(diaryDateKeyAt(at(10, 4, 0), BOUNDARY)).toBe(key(10));
  });

  it('is still the previous Diary day one minute before the boundary', () => {
    expect(diaryDateKeyAt(at(10, 3, 59), BOUNDARY)).toBe(key(9));
  });

  it('crosses a month end', () => {
    expect(diaryDateKeyAt(new Date(2026, 2, 1, 2, 0), BOUNDARY)).toBe('2026-02-28');
  });
});

describe('dayKind', () => {
  it.each([
    [9, 'weekday'],
    [13, 'weekday'],
    [14, 'weekend'],
    [15, 'weekend'],
    [16, 'weekday'],
  ])('2026-03-%i is a %s', (day, kind) => {
    expect(dayKind(key(day))).toBe(kind);
  });
});

describe('no restriction', () => {
  it.each([[undefined], [null], [{ mode: 'any' }]])('%j returns null: any day is allowed', (r) => {
    expect(getPermittedDays(r, {}, at(10), BOUNDARY)).toBeNull();
  });

  it('allows any day up to today, and not a later one', () => {
    expect(isDayPermitted(undefined, {}, at(10), BOUNDARY, key(1))).toBe(true);
    expect(isDayPermitted(undefined, {}, at(10), BOUNDARY, key(10))).toBe(true);
    expect(isDayPermitted(undefined, {}, at(10), BOUNDARY, key(11))).toBe(false);
  });

  it('treats the Day boundary as the start of today', () => {
    expect(isDayPermitted({ mode: 'any' }, {}, at(10, 3, 59), BOUNDARY, key(10))).toBe(false);
    expect(isDayPermitted({ mode: 'any' }, {}, at(10, 4, 0), BOUNDARY, key(10))).toBe(true);
  });
});

describe('fixed', () => {
  const fixed = { mode: 'fixed', fixed_days: [key(14), key(10)] };

  it('lists exactly the two days, oldest first, whatever order they were given in', () => {
    const days = getPermittedDays(fixed, {}, at(20), BOUNDARY);

    expect(keys(days)).toEqual([key(10), key(14)]);
  });

  it('has no window and no deadline: a long-past fixed day is still open', () => {
    const days = getPermittedDays(fixed, {}, at(30), BOUNDARY);

    expect(days.map((day) => [day.state, day.deadline, day.kind])).toEqual([
      [DAY_STATE.OPEN, null, null],
      [DAY_STATE.OPEN, null, null],
    ]);
  });

  it('lists a day that has not arrived as upcoming, and does not permit it', () => {
    const days = getPermittedDays(fixed, {}, at(12), BOUNDARY);

    expect(days.map((day) => day.state)).toEqual([DAY_STATE.OPEN, DAY_STATE.UPCOMING]);
    expect(isDayPermitted(fixed, {}, at(12), BOUNDARY, key(14))).toBe(false);
    expect(isDayPermitted(fixed, {}, at(12), BOUNDARY, key(10))).toBe(true);
  });

  it('opens the fixed day at the Day boundary, not at midnight', () => {
    expect(isDayPermitted(fixed, {}, at(14, 3, 59), BOUNDARY, key(14))).toBe(false);
    expect(isDayPermitted(fixed, {}, at(14, 4, 0), BOUNDARY, key(14))).toBe(true);
  });

  it('allows the days in either order', () => {
    expect(isDayPermitted(fixed, {}, at(20), BOUNDARY, key(14))).toBe(true);
    expect(isDayPermitted(fixed, {}, at(20), BOUNDARY, key(10))).toBe(true);
  });

  it('marks a finished fixed day complete, and the other stays open', () => {
    const days = getPermittedDays(fixed, complete(14), at(20), BOUNDARY);

    expect(days.map((day) => day.state)).toEqual([DAY_STATE.OPEN, DAY_STATE.COMPLETE]);
  });

  it('permits no other day', () => {
    expect(isDayPermitted(fixed, {}, at(20), BOUNDARY, key(11))).toBe(false);
  });
});

describe('weekday_weekend window', () => {
  it('offers today, yesterday and the day before, oldest first', () => {
    // Wednesday 11th: Mon 9, Tue 10, Wed 11
    const days = getPermittedDays(weekdayWeekend, {}, at(11), BOUNDARY);

    expect(keys(days)).toEqual([key(9), key(10), key(11)]);
    expect(days.every((day) => day.state === DAY_STATE.OPEN)).toBe(true);
  });

  it('does not offer a day before the window, or a future day', () => {
    const days = getPermittedDays(weekdayWeekend, {}, at(11), BOUNDARY);

    expect(keys(days)).not.toContain(key(8));
    expect(keys(days)).not.toContain(key(12));
  });

  it('moves the window at the Day boundary, not at midnight', () => {
    expect(keys(getPermittedDays(weekdayWeekend, {}, at(12, 3, 59), BOUNDARY))).toEqual([
      key(9),
      key(10),
      key(11),
    ]);
    expect(keys(getPermittedDays(weekdayWeekend, {}, at(12, 4, 0), BOUNDARY))).toEqual([
      key(10),
      key(11),
      key(12),
    ]);
  });

  it('labels each day weekday or weekend', () => {
    // Sunday 15th: Fri 13, Sat 14, Sun 15
    const days = getPermittedDays(weekdayWeekend, {}, at(15), BOUNDARY);

    expect(days.map((day) => day.kind)).toEqual(['weekday', 'weekend', 'weekend']);
  });

  it('uses window_hours: 24 means today and yesterday, 72 reaches three days back', () => {
    expect(
      keys(getPermittedDays({ ...weekdayWeekend, window_hours: 24 }, {}, at(11), BOUNDARY))
    ).toEqual([key(10), key(11)]);
    expect(
      keys(getPermittedDays({ ...weekdayWeekend, window_hours: 72 }, {}, at(11), BOUNDARY))
    ).toEqual([key(8), key(9), key(10), key(11)]);
  });

  it('drops an in-progress day that has left the window (it has expired)', () => {
    const days = getPermittedDays(weekdayWeekend, inProgress(8, 11), at(11), BOUNDARY);

    expect(keys(days)).toEqual([key(9), key(10), key(11)]);
    expect(isDayPermitted(weekdayWeekend, inProgress(8), at(11), BOUNDARY, key(8))).toBe(false);
  });
});

describe('weekday_weekend deadline', () => {
  it('is the start of Diary day D+3, at the Day boundary', () => {
    expect(getDayDeadline(weekdayWeekend, key(10), BOUNDARY)).toBe(at(13, 4, 0).getTime());
  });

  it('follows window_hours', () => {
    expect(getDayDeadline({ ...weekdayWeekend, window_hours: 24 }, key(10), BOUNDARY)).toBe(
      at(12, 4, 0).getTime()
    );
    expect(getDayDeadline({ ...weekdayWeekend, window_hours: 72 }, key(10), BOUNDARY)).toBe(
      at(14, 4, 0).getTime()
    );
  });

  it('is exactly when the day leaves the window', () => {
    const justBefore = at(13, 3, 59);
    const atDeadline = at(13, 4, 0);

    expect(keys(getPermittedDays(weekdayWeekend, {}, justBefore, BOUNDARY))).toContain(key(10));
    expect(keys(getPermittedDays(weekdayWeekend, {}, atDeadline, BOUNDARY))).not.toContain(key(10));
  });

  it('is on each listed open day', () => {
    const days = getPermittedDays(weekdayWeekend, {}, at(11), BOUNDARY);

    expect(days.map((day) => day.deadline)).toEqual([
      at(12, 4, 0).getTime(),
      at(13, 4, 0).getTime(),
      at(14, 4, 0).getTime(),
    ]);
  });

  it('stays at the Day boundary across a month and a year end', () => {
    const across = new Date(getDayDeadline(weekdayWeekend, '2026-12-30', BOUNDARY));

    expect([across.getFullYear(), across.getMonth(), across.getDate()]).toEqual([2027, 0, 2]);
    expect([across.getHours(), across.getMinutes()]).toEqual([4, 0]);
  });

  // built from local date parts, never by adding 24 hours, so a clock change
  // inside the window cannot move it off the boundary (in a time zone that has
  // one; in others this is just the same check)
  it('has the Day boundary as its local time of day for every day of the year', () => {
    for (let dayOfYear = 0; dayOfYear < 366; dayOfYear++) {
      const dateKey = new Date(Date.UTC(2026, 0, 1 + dayOfYear)).toISOString().slice(0, 10);
      const deadline = new Date(getDayDeadline(weekdayWeekend, dateKey, BOUNDARY));

      expect([deadline.getHours(), deadline.getMinutes()]).toEqual([4, 0]);
    }
  });

  it('is null without a window (any, fixed, no restriction)', () => {
    expect(getDayDeadline(undefined, key(10), BOUNDARY)).toBeNull();
    expect(getDayDeadline({ mode: 'any' }, key(10), BOUNDARY)).toBeNull();
    expect(getDayDeadline({ mode: 'fixed', fixed_days: [] }, key(10), BOUNDARY)).toBeNull();
  });

  it('honours a Day boundary that is not on the hour', () => {
    const deadline = new Date(getDayDeadline(weekdayWeekend, key(10), 4 * 60 + 30));

    expect([deadline.getHours(), deadline.getMinutes()]).toEqual([4, 30]);
  });
});

describe('weekday_weekend cut-off date', () => {
  it('never offers a day after it', () => {
    const restriction = { ...weekdayWeekend, cutoff_date: key(10) };
    const days = getPermittedDays(restriction, {}, at(11), BOUNDARY);

    expect(keys(days)).toEqual([key(9), key(10)]);
  });

  it('keeps the window for the cut-off day itself, after it has passed', () => {
    const restriction = { ...weekdayWeekend, cutoff_date: key(10) };

    expect(keys(getPermittedDays(restriction, {}, at(12), BOUNDARY))).toEqual([key(10)]);
    expect(keys(getPermittedDays(restriction, {}, at(13), BOUNDARY))).toEqual([]);
  });

  it('offers nothing before the Respondent can have reached the cut-off', () => {
    const restriction = { ...weekdayWeekend, cutoff_date: key(1) };

    expect(keys(getPermittedDays(restriction, {}, at(20), BOUNDARY))).toEqual([]);
  });
});

describe('weekday_weekend lock', () => {
  // Sunday 15th: Fri 13 (weekday), Sat 14 and Sun 15 (weekend)
  const sunday = at(15);

  it('offers both kinds while neither is complete', () => {
    const days = getPermittedDays(weekdayWeekend, inProgress(13, 14), sunday, BOUNDARY);

    expect(keys(days, DAY_STATE.OPEN)).toEqual([key(13), key(14), key(15)]);
  });

  it('after a weekday is complete, offers only weekend days', () => {
    const days = getPermittedDays(weekdayWeekend, complete(13), sunday, BOUNDARY);

    expect(keys(days, DAY_STATE.OPEN)).toEqual([key(14), key(15)]);
    expect(keys(days, DAY_STATE.COMPLETE)).toEqual([key(13)]);
  });

  it('after a weekend day is complete, offers only weekdays', () => {
    const days = getPermittedDays(weekdayWeekend, complete(14), sunday, BOUNDARY);

    expect(keys(days, DAY_STATE.OPEN)).toEqual([key(13)]);
    expect(keys(days, DAY_STATE.COMPLETE)).toEqual([key(14)]);
  });

  it('offers nothing to fill in once both are complete, but lists them to view', () => {
    const days = getPermittedDays(weekdayWeekend, complete(13, 14), sunday, BOUNDARY);

    expect(keys(days, DAY_STATE.OPEN)).toEqual([]);
    expect(keys(days, DAY_STATE.COMPLETE)).toEqual([key(13), key(14)]);
  });

  it('keeps the lock after the complete day has left the window', () => {
    // Fri 13 complete; on Tuesday 17 the window is Sun 15, Mon 16, Tue 17 and only the weekend day is offered
    const days = getPermittedDays(weekdayWeekend, complete(13), at(17), BOUNDARY);

    expect(keys(days, DAY_STATE.OPEN)).toEqual([key(15)]);
    expect(keys(days, DAY_STATE.COMPLETE)).toEqual([key(13)]);
  });

  it('lists a complete day outside the window, so it can still be viewed', () => {
    const days = getPermittedDays(weekdayWeekend, complete(2), at(11), BOUNDARY);

    expect(keys(days, DAY_STATE.COMPLETE)).toEqual([key(2)]);
    expect(isDayPermitted(weekdayWeekend, complete(2), at(11), BOUNDARY, key(2))).toBe(true);
  });

  it('lists a complete day with its kind and deadline', () => {
    const [day] = getPermittedDays(weekdayWeekend, complete(13), sunday, BOUNDARY).filter(
      (d) => d.state === DAY_STATE.COMPLETE
    );

    expect(day.kind).toBe('weekday');
    expect(day.deadline).toBe(at(16, 4, 0).getTime());
  });

  it('does not count an in-progress day as complete', () => {
    const days = getPermittedDays(weekdayWeekend, inProgress(13), sunday, BOUNDARY);

    expect(keys(days, DAY_STATE.COMPLETE)).toEqual([]);
  });
});

describe('isDayPermitted under weekday_weekend', () => {
  // 7th is a Saturday, so with it complete only weekdays are fillable
  it('permits open and complete days, and nothing else', () => {
    const diaries = complete(7);

    expect(isDayPermitted(weekdayWeekend, diaries, at(11), BOUNDARY, key(11))).toBe(true);
    expect(isDayPermitted(weekdayWeekend, diaries, at(11), BOUNDARY, key(7))).toBe(true);
    expect(isDayPermitted(weekdayWeekend, diaries, at(11), BOUNDARY, key(5))).toBe(false);
    expect(isDayPermitted(weekdayWeekend, diaries, at(11), BOUNDARY, key(12))).toBe(false);
  });
});

describe('inputs', () => {
  it('copes with no diaries at all', () => {
    expect(getPermittedDays(weekdayWeekend, undefined, at(11), BOUNDARY)).toHaveLength(3);
  });

  it('does not change the diaries or the restriction it is given', () => {
    const diaries = complete(13);
    const restriction = Object.freeze({
      mode: 'fixed',
      fixed_days: Object.freeze([key(14), key(10)]),
    });
    Object.freeze(diaries);

    expect(() => getPermittedDays(restriction, diaries, at(20), BOUNDARY)).not.toThrow();
    expect(restriction.fixed_days).toEqual([key(14), key(10)]);
  });
});

// #312: the rule the sync layer (and, later, the deletion in #307) share
describe('isDayExpired', () => {
  const restriction = { mode: 'weekday_weekend' };

  it('is false before the deadline and true from it, on the Day boundary', () => {
    const diary = inProgress(10)[key(10)];

    expect(isDayExpired(restriction, diary, key(10), at(13, 3, 59), BOUNDARY)).toBe(false);
    expect(isDayExpired(restriction, diary, key(10), at(13, 4, 0), BOUNDARY)).toBe(true);
  });

  it('is never true for a completed Diary, however old', () => {
    const diary = complete(10)[key(10)];

    expect(isDayExpired(restriction, diary, key(10), at(28), BOUNDARY)).toBe(false);
  });

  it('counts a Diary that was never started as expired too (there is nothing to keep, but nothing to show)', () => {
    expect(isDayExpired(restriction, undefined, key(10), at(20), BOUNDARY)).toBe(true);
  });

  it('follows window_hours', () => {
    const diary = inProgress(10)[key(10)];
    const longer = { mode: 'weekday_weekend', window_hours: 72 };

    expect(isDayExpired(restriction, diary, key(10), at(13, 4, 0), BOUNDARY)).toBe(true);
    expect(isDayExpired(longer, diary, key(10), at(13, 4, 0), BOUNDARY)).toBe(false);
    expect(isDayExpired(longer, diary, key(10), at(14, 4, 0), BOUNDARY)).toBe(true);
  });

  it.each([
    ['fixed', { mode: 'fixed', fixed_days: [key(10), key(14)] }],
    ['any', { mode: 'any' }],
    ['no restriction', undefined],
  ])('is always false under %s', (_name, other) => {
    expect(isDayExpired(other, inProgress(10)[key(10)], key(10), at(28), BOUNDARY)).toBe(false);
  });

  // the two answers to "can this day still be filled in?" must agree, or a day could
  // be shown by the date picker and deleted by the next open
  it('is exactly when an in-progress day stops being open in getPermittedDays', () => {
    for (let day = 1; day <= 20; day++) {
      for (const [hour, minute] of [
        [3, 59],
        [4, 0],
        [12, 0],
      ]) {
        const now = at(day, hour, minute);
        const open = getPermittedDays(restriction, {}, now, BOUNDARY)
          .filter((d) => d.state === DAY_STATE.OPEN)
          .map((d) => d.dateKey);
        for (let probe = 1; probe <= day; probe++) {
          if (key(probe) > diaryDateKeyAt(now, BOUNDARY)) {
            continue; // a day that has not begun is neither open nor expired
          }
          const expired = isDayExpired(restriction, undefined, key(probe), now, BOUNDARY);

          expect(expired).toBe(!open.includes(key(probe)));
        }
      }
    }
  });
});

// #305: completing a day deletes the other started days of its kind
// #368: the days completing another day discards, as the sync layer sees them
describe('isDayDiscarded', () => {
  const restriction = { mode: 'weekday_weekend' };
  const diaries = { ...inProgress(11), ...complete(10), ...inProgress(14) };

  it('is true for an incomplete day whose kind has a completed Diary', () => {
    expect(isDayDiscarded(restriction, diaries[key(11)], key(11), diaries)).toBe(true);
  });

  it('is false for a day of the other kind (14 is a Saturday)', () => {
    expect(isDayDiscarded(restriction, diaries[key(14)], key(14), diaries)).toBe(false);
  });

  it('is false for the completed Diary itself, and when nothing is complete', () => {
    expect(isDayDiscarded(restriction, diaries[key(10)], key(10), diaries)).toBe(false);
    expect(isDayDiscarded(restriction, inProgress(11)[key(11)], key(11), inProgress(11))).toBe(
      false
    );
  });

  it('is false under fixed, any or no restriction', () => {
    const fixed = { mode: 'fixed', fixed_days: [key(10), key(11)] };
    expect(isDayDiscarded(fixed, diaries[key(11)], key(11), diaries)).toBe(false);
    expect(isDayDiscarded({ mode: 'any' }, diaries[key(11)], key(11), diaries)).toBe(false);
    expect(isDayDiscarded(undefined, diaries[key(11)], key(11), diaries)).toBe(false);
  });

  it('agrees with daysDiscardedByCompleting about which days go', () => {
    const started = Object.fromEntries(
      [10, 11, 14].map((day) => [
        key(day),
        { timelines: [[{ id: 1, startOffsetMins: 0, endOffsetMins: 10 }]], status: 0 },
      ])
    );
    const before = started;
    const gone = daysDiscardedByCompleting(restriction, before, key(10));
    const after = { ...before, ...complete(10) };

    expect(gone).toEqual([key(11)]);
    expect(
      Object.keys(after).filter((d) => isDayDiscarded(restriction, after[d], d, after))
    ).toEqual(gone);
  });
});

describe('daysDiscardedByCompleting', () => {
  const restriction = { mode: 'weekday_weekend' };
  const started = (...days) =>
    Object.fromEntries(
      days.map((day) => [
        key(day),
        {
          timelines: [[{ id: 0, startOffsetMins: 0, endOffsetMins: 10, activity: 'x' }]],
          status: DIARY_STATUS.IN_PROGRESS,
        },
      ])
    );
  // Mon 9, Tue 10, Wed 11 are weekdays; Sat 14 and Sun 15 are weekend days

  it('names the other started weekdays when a weekday is completed, oldest first', () => {
    const diaries = { ...started(11, 9, 10) };

    expect(daysDiscardedByCompleting(restriction, diaries, key(10))).toEqual([key(9), key(11)]);
  });

  it('names the other started weekend days when a weekend day is completed', () => {
    const diaries = { ...started(14, 15, 9) };

    expect(daysDiscardedByCompleting(restriction, diaries, key(15))).toEqual([key(14)]);
  });

  it('leaves out the day being completed, complete days, the other kind and days with nothing in them', () => {
    const diaries = {
      ...started(10, 14),
      ...complete(9),
      [key(11)]: { timelines: [[]], status: DIARY_STATUS.IN_PROGRESS },
    };

    expect(daysDiscardedByCompleting(restriction, diaries, key(10))).toEqual([]);
  });

  it('is empty for a day already complete', () => {
    expect(
      daysDiscardedByCompleting(restriction, { ...complete(10), ...started(11) }, key(10))
    ).toEqual([]);
  });

  it.each([
    ['fixed', { mode: 'fixed', fixed_days: [key(9), key(10)] }],
    ['any', { mode: 'any' }],
    ['no restriction', undefined],
  ])('is empty under %s', (_name, other) => {
    expect(daysDiscardedByCompleting(other, started(9, 10), key(10))).toEqual([]);
  });

  it('copes with no diaries', () => {
    expect(daysDiscardedByCompleting(restriction, undefined, key(10))).toEqual([]);
  });
});

// #310: why is there nothing to fill in? Wednesday 11 March is the usual "now"
describe('getRestrictionOutcome', () => {
  const outcome = (restriction, diaries, now) =>
    getRestrictionOutcome(restriction, diaries, now, BOUNDARY);
  const fixed = { mode: 'fixed', fixed_days: [key(10), key(14)] };

  it('is null when there is a day to fill in, and without a restriction', () => {
    expect(outcome(weekdayWeekend, {}, at(11))).toBeNull();
    expect(outcome(fixed, {}, at(12))).toBeNull();
    expect(outcome({ mode: 'any' }, {}, at(11))).toBeNull();
    expect(outcome(undefined, {}, at(11))).toBeNull();
  });

  describe('weekday_weekend', () => {
    it('is finished once a weekday and a weekend day are both complete', () => {
      expect(outcome(weekdayWeekend, complete(13, 14), at(15))).toEqual({ kind: 'finished' });
    });

    it('is waiting, naming the other kind, when one is complete and none of it is in the window', () => {
      // Mon 9 complete; the window Mon-Wed holds no weekend day
      expect(outcome(weekdayWeekend, complete(9), at(11))).toEqual({
        kind: 'waiting',
        needed: 'weekend',
      });
      // Sat 14 complete; a one-day window (today and yesterday: Sat, Sun) holds no weekday
      expect(outcome({ ...weekdayWeekend, window_hours: 24 }, complete(14), at(15))).toEqual({
        kind: 'waiting',
        needed: 'weekday',
      });
    });

    it('is cutoff, naming the date, once the cut-off date has passed with nothing open', () => {
      const restriction = { ...weekdayWeekend, cutoff_date: key(5) };

      expect(outcome(restriction, {}, at(11))).toEqual({ kind: 'cutoff', dateKey: key(5) });
    });

    it('is cutoff rather than waiting when one day is complete too', () => {
      const restriction = { ...weekdayWeekend, cutoff_date: key(5) };

      expect(outcome(restriction, complete(2), at(11))).toEqual({
        kind: 'cutoff',
        dateKey: key(5),
      });
    });

    it('is finished rather than cutoff when both are complete', () => {
      const restriction = { ...weekdayWeekend, cutoff_date: key(5) };

      expect(outcome(restriction, complete(2, 7), at(11))).toEqual({ kind: 'finished' });
    });

    it('is null on the cut-off day itself, which can still be filled in', () => {
      const restriction = { ...weekdayWeekend, cutoff_date: key(11) };

      expect(outcome(restriction, {}, at(11))).toBeNull();
    });

    it('changes at the Day boundary, not at midnight', () => {
      // Sat 14 complete, window of two days: at 03:59 on Mon 16 today is still Sun 15
      const restriction = { ...weekdayWeekend, window_hours: 24 };

      expect(outcome(restriction, complete(14), at(16, 3, 59))).toEqual({
        kind: 'waiting',
        needed: 'weekday',
      });
      expect(outcome(restriction, complete(14), at(16, 4, 0))).toBeNull();
    });
  });

  describe('fixed', () => {
    it('is finished once both days are complete', () => {
      expect(outcome(fixed, complete(10, 14), at(20))).toEqual({ kind: 'finished' });
    });

    it('is upcoming, naming the earliest day that has not arrived, when none is open', () => {
      expect(outcome(fixed, {}, at(5))).toEqual({ kind: 'upcoming', dateKey: key(10) });
      expect(outcome(fixed, complete(10), at(12))).toEqual({ kind: 'upcoming', dateKey: key(14) });
    });

    it('stops being upcoming at the Day boundary of the day it arrives', () => {
      expect(outcome(fixed, complete(10), at(14, 3, 59))).toEqual({
        kind: 'upcoming',
        dateKey: key(14),
      });
      expect(outcome(fixed, complete(10), at(14, 4, 0))).toBeNull();
    });
  });
});

describe('shouldOfferDayChoice', () => {
  it('is yes for a fixed study and a weekday_weekend study', () => {
    expect(shouldOfferDayChoice({ mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-12'] })).toBe(
      true
    );
    expect(shouldOfferDayChoice({ mode: 'weekday_weekend' })).toBe(true);
  });

  it('is no under mode any, with no restriction, and for anything unknown', () => {
    expect(shouldOfferDayChoice({ mode: 'any' })).toBe(false);
    expect(shouldOfferDayChoice(null)).toBe(false);
    expect(shouldOfferDayChoice(undefined)).toBe(false);
    expect(shouldOfferDayChoice({ mode: 'something_new' })).toBe(false);
  });
});
