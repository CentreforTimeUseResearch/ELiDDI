import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatePicker } from './datePicker';
import { appStore } from '../../store/appStore';
import {
  SWITCH_DATE,
  SHOW_PANEL,
  ADD_TIMELINE,
  ADD_ENTRY,
  SET_COMPLETE,
  CLEAR_DIARY,
} from '../../store/actionTypes';
import { getCurrentDiaryDateKey } from '../../utils/time';

describe('DatePicker', () => {
  beforeEach(() => {
    if (!customElements.get('el-date-picker')) {
      customElements.define('el-date-picker', DatePicker);
    }
    document.body.innerHTML = '';
    appStore.dispatch({ type: SWITCH_DATE, payload: '2026-08-21' });
  });

  it('renders the store current date as the input value', () => {
    const el = document.createElement('el-date-picker');
    document.body.appendChild(el);

    expect(el.querySelector('[data-date-picker]').value).toBe('2026-08-21');
  });

  it('dispatches SWITCH_DATE with the chosen date and hides the panel on change', () => {
    const el = document.createElement('el-date-picker');
    document.body.appendChild(el);

    const input = el.querySelector('[data-date-picker]');
    input.value = '2000-01-05';
    input.dispatchEvent(new Event('change', { bubbles: true }));

    expect(appStore.getState().currentDate).toBe('2000-01-05');
    expect(appStore.getState().uipanel).toBeUndefined();
  });

  it('re-renders with the new date if currentDate changes elsewhere while mounted', () => {
    const el = document.createElement('el-date-picker');
    document.body.appendChild(el);

    appStore.dispatch({ type: SWITCH_DATE, payload: '2026-08-25' });

    expect(el.querySelector('[data-date-picker]').value).toBe('2026-08-25');
  });

  // regression guard: opening the date panel (as the navbar's Change Date
  // button does) shouldn't itself move the current date
  it('does not change currentDate just because the panel is shown', () => {
    appStore.dispatch({ type: SHOW_PANEL, payload: 'date' });
    expect(appStore.getState().currentDate).toBe('2026-08-21');
  });

  it('sets max to the current diary date, so the native picker cannot offer a future date', () => {
    const el = document.createElement('el-date-picker');
    document.body.appendChild(el);

    expect(el.querySelector('[data-date-picker]').max).toBe(getCurrentDiaryDateKey());
  });

  it('rejects a future date typed/scripted past the max, leaving currentDate unchanged', () => {
    const el = document.createElement('el-date-picker');
    document.body.appendChild(el);

    const input = el.querySelector('[data-date-picker]');
    // built from local date parts (not toISOString, which converts to UTC
    // and could land back on "today" depending on timezone) - +2 days is a
    // safe margin past whatever getCurrentDiaryDateKey() considers "today"
    const future = new Date();
    future.setDate(future.getDate() + 2);
    const year = future.getFullYear();
    const month = String(future.getMonth() + 1).padStart(2, '0');
    const day = String(future.getDate()).padStart(2, '0');
    input.value = `${year}-${month}-${day}`;
    input.dispatchEvent(new Event('change', { bubbles: true }));

    expect(appStore.getState().currentDate).toBe('2026-08-21');
    // input display resets back to the last valid date rather than
    // showing the rejected future one
    expect(el.querySelector('[data-date-picker]').value).toBe('2026-08-21');
  });

  // #274: a native date input cannot show a day's progress, so the days are listed
  describe('the days, with their status', () => {
    const choices = (el) =>
      [...el.querySelectorAll('[data-day]')].map((b) => [b.dataset.day, b.textContent.trim()]);

    beforeEach(() => {
      appStore.dispatch({ type: CLEAR_DIARY, payload: { date: '2026-08-21' } });
    });

    it('lists each known day with Not started / In progress / Complete', () => {
      appStore.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: '2026-08-20' } });
      appStore.dispatch({
        type: ADD_ENTRY,
        payload: {
          dimensionIndex: 0,
          date: '2026-08-20',
          id: 0,
          startOffsetMins: 0,
          endOffsetMins: 30,
          activity: 'sleeping',
        },
      });
      appStore.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: '2026-08-19' } });
      appStore.dispatch({ type: SET_COMPLETE, payload: { date: '2026-08-19' } });
      const el = document.createElement('el-date-picker');
      document.body.appendChild(el);

      const list = Object.fromEntries(choices(el));
      expect(list['2026-08-19']).toBe('19/08/2026: Complete');
      expect(list['2026-08-20']).toBe('20/08/2026: In progress');
      expect(list['2026-08-21']).toBe('21/08/2026: Not started');
    });

    it('marks the day showing, and never lists a day that has not begun', () => {
      const el = document.createElement('el-date-picker');
      document.body.appendChild(el);

      expect(el.querySelector('[aria-current="date"]').dataset.day).toBe('2026-08-21');
      const today = getCurrentDiaryDateKey();
      expect(choices(el).every(([day]) => day <= today)).toBe(true);
    });

    it('switches to a day when it is chosen', () => {
      appStore.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: '2026-08-20' } });
      const el = document.createElement('el-date-picker');
      document.body.appendChild(el);

      el.querySelector('[data-day="2026-08-20"]').click();

      expect(appStore.getState().currentDate).toBe('2026-08-20');
    });

    it('updates a status as entries are made', () => {
      const el = document.createElement('el-date-picker');
      document.body.appendChild(el);
      appStore.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: '2026-08-21' } });
      appStore.dispatch({
        type: ADD_ENTRY,
        payload: {
          dimensionIndex: 0,
          date: '2026-08-21',
          id: 0,
          startOffsetMins: 0,
          endOffsetMins: 30,
          activity: 'sleeping',
        },
      });

      expect(Object.fromEntries(choices(el))['2026-08-21']).toBe('21/08/2026: In progress');
    });
  });
});

// epic #294, #304: under a study's day restriction the date dialog lists only
// the days the study allows. March 2026: the 9th is a Monday, the 14th a Saturday.
describe('DatePicker under a day restriction', () => {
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
  const mount = () => {
    const el = document.createElement('el-date-picker');
    document.body.appendChild(el);
    return el;
  };
  const buttons = (el) => [...el.querySelectorAll('[data-day]')].map((b) => b.dataset.day);

  beforeEach(() => {
    if (!customElements.get('el-date-picker')) {
      customElements.define('el-date-picker', DatePicker);
    }
    document.body.innerHTML = '';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 12, 12, 0));
    // the store is shared with the tests above: no day may be left complete,
    // which would lock a kind of day out
    Object.keys(appStore.getState().diaries).forEach((date) =>
      appStore.dispatch({ type: CLEAR_DIARY, payload: { date } })
    );
    appStore.dispatch({ type: SWITCH_DATE, payload: key(10) });
  });

  afterEach(() => {
    globalThis.GLOBALS = realGlobals;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('weekday_weekend', () => {
    beforeEach(() => restrict({ mode: 'weekday_weekend' }));

    it('lists today and the two days before, each with its status, and no other day', () => {
      const el = mount();

      expect(buttons(el)).toEqual([key(10), key(11), key(12)]);
      expect(el.querySelector('[data-day="2026-03-11"]').textContent.trim()).toBe(
        '11/03/2026: Not started'
      );
    });

    it('has no native date input, which cannot offer just those days', () => {
      const el = mount();

      expect(el.querySelector('[data-date-picker]')).toBeNull();
      expect(el.querySelector('input[type="date"]')).toBeNull();
    });

    it('marks the day showing', () => {
      const el = mount();

      expect(el.querySelector('[aria-current="date"]').dataset.day).toBe(key(10));
    });

    it('says what to do above the list of days (#554)', () => {
      const el = mount();

      const intro = el.querySelector('.day-choice-intro');
      expect(intro.textContent).toBe('Choose the day you are filling in');
      expect(intro.nextElementSibling?.classList.contains('day-choices')).toBe(true);
    });

    it('switches to a day when it is chosen', () => {
      const el = mount();

      el.querySelector('[data-day="2026-03-12"]').click();

      expect(appStore.getState().currentDate).toBe(key(12));
    });

    it('refuses a day outside the window, even when scripted, and says why on the console', () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const el = mount();

      el.switchDate(key(1));
      el.switchDate(key(13));

      expect(appStore.getState().currentDate).toBe(key(10));
      expect(error).toHaveBeenCalledWith('Cannot select a day the study does not allow');
    });

    it('says when a started day must be completed by, and nothing extra for one not started', () => {
      appStore.dispatch({
        type: ADD_ENTRY,
        payload: {
          date: key(11),
          dimensionIndex: 0,
          id: 0,
          startOffsetMins: 0,
          endOffsetMins: 10,
          activity: 'x',
        },
      });

      const el = mount();

      expect(el.querySelector('[data-day="2026-03-11"]').textContent.trim()).toBe(
        '11/03/2026: In progress, complete by 04:00 on Saturday 14 March'
      );
      expect(el.querySelector('[data-day="2026-03-10"]').textContent.trim()).toBe(
        '10/03/2026: Not started'
      );
    });

    it('says why when there is no day to fill in, above the list, so the list is not left empty', () => {
      vi.setSystemTime(new Date(2026, 2, 15, 12, 0));
      [13, 14].forEach((day) => {
        appStore.dispatch({
          type: ADD_ENTRY,
          payload: {
            date: key(day),
            dimensionIndex: 0,
            id: 0,
            startOffsetMins: 0,
            endOffsetMins: 10,
            activity: 'x',
          },
        });
        appStore.dispatch({ type: SET_COMPLETE, payload: { date: key(day) } });
      });

      const el = mount();

      expect(el.querySelector('.restriction-note').textContent).toBe(
        'You have completed both days. Thank you. You can still look at them.'
      );
      expect(buttons(el)).toEqual([key(13), key(14)]); // and they can still be looked at
    });

    it('has no note while a day can be filled in', () => {
      const el = mount();

      expect(el.querySelector('.restriction-note')).toBeNull();
    });

    it('lists a complete day that has left the window, so it can be looked at (a Saturday, so the weekdays stay open)', () => {
      appStore.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: key(7) } });
      appStore.dispatch({ type: SET_COMPLETE, payload: { date: key(7) } });

      const el = mount();

      expect(buttons(el)).toEqual([key(7), key(10), key(11), key(12)]);
      expect(el.querySelector('[data-day="2026-03-07"]').textContent.trim()).toBe(
        '07/03/2026: Complete'
      );

      appStore.dispatch({ type: CLEAR_DIARY, payload: { date: key(7) } });
    });
  });

  describe('fixed', () => {
    beforeEach(() => restrict({ mode: 'fixed', fixed_days: [key(14), key(10)] }));

    it('lists the open day as a button and the day that has not arrived as text saying when it opens', () => {
      const el = mount();

      expect(buttons(el)).toEqual([key(10)]);
      const items = [...el.querySelectorAll('.day-choices li')].map((li) => li.textContent.trim());
      expect(items).toEqual([
        '10/03/2026: Not started',
        '14/03/2026: not open yet, opens on Saturday 14 March',
      ]);
    });

    it('cannot switch to the day that has not arrived', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const el = mount();

      el.switchDate(key(14));

      expect(appStore.getState().currentDate).toBe(key(10));
    });

    it('lists both as buttons once the second has arrived', () => {
      vi.setSystemTime(new Date(2026, 2, 14, 12, 0));

      const el = mount();

      expect(buttons(el)).toEqual([key(10), key(14)]);
    });
  });

  describe('without a restriction', () => {
    it('still has the native date input and the max', () => {
      restrict({ mode: 'any' });

      const el = mount();

      expect(el.querySelector('[data-date-picker]').max).toBe('2026-03-12');
      expect(el.querySelector('.day-choice-intro')).toBeNull();
    });
  });
});
