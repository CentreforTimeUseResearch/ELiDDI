import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const { requestLogout } = vi.hoisted(() => ({ requestLogout: vi.fn() }));
vi.mock('../../sync/appSync', () => ({ requestLogout }));

import './thankYou';
import { THANK_YOU_PANEL } from './thankYou';
import { appStore } from '../../store/appStore';
import { CLEAR_DIARY, HIDE_PANEL, SET_COMPLETE, SHOW_PANEL } from '../../store/actionTypes';

const DAYS = ['2026-06-10', '2026-06-11', '2026-06-12', '2026-06-13', '2026-06-14'];
let element;
let originalGeneral;
let nav;

const complete = (count) =>
  DAYS.slice(0, count).forEach((date) =>
    appStore.dispatch({ type: SET_COMPLETE, payload: { date } })
  );
const open = () => appStore.dispatch({ type: SHOW_PANEL, payload: THANK_YOU_PANEL });
const text = (name) => element.querySelector(`[data-thank-you-${name}]`);

beforeEach(() => {
  originalGeneral = GLOBALS.DATA.general;
  GLOBALS.DATA.general = { ...originalGeneral, diary_days: 5 };
  document.body.innerHTML = '<button class="change-date-button">date</button>';
  nav = document.querySelector('.change-date-button');
  element = document.createElement('el-thank-you');
  document.body.appendChild(element);
});

afterEach(() => {
  element.remove();
  document.body.innerHTML = '';
  appStore.dispatch({ type: HIDE_PANEL });
  DAYS.forEach((date) => appStore.dispatch({ type: CLEAR_DIARY, payload: { date } }));
  GLOBALS.DATA.general = originalGeneral;
  vi.clearAllMocks();
});

describe('el-thank-you', () => {
  it('is hidden until the store says to show it', () => {
    expect(element.hidden).toBe(true);
    open();
    expect(element.hidden).toBe(false);
    appStore.dispatch({ type: HIDE_PANEL });
    expect(element.hidden).toBe(true);
  });

  it('is a region named by its heading', () => {
    expect(element.getAttribute('role')).toBe('region');
    expect(element.querySelector('#thank-you-title').textContent).toBe('Thank you');
    expect(element.getAttribute('aria-labelledby')).toBe('thank-you-title');
  });

  it('says how many of the days are done, and how many are left, with the way back', () => {
    complete(1);
    open();

    expect(text('status').textContent).toBe('You have completed 1 of 5 days.');
    expect(text('left').textContent).toBe('4 days left.');
    expect(text('back').hidden).toBe(false);
  });

  it('says "1 day left" in the singular', () => {
    complete(4);
    open();

    expect(text('status').textContent).toBe('You have completed 4 of 5 days.');
    expect(text('left').textContent).toBe('1 day left.');
  });

  it('says every day is done, and offers no way back, after the last', () => {
    complete(5);
    open();

    expect(text('status').textContent).toBe('You have completed all 5 days. Thank you.');
    expect(text('left').textContent).toBe('');
    expect(text('back').hidden).toBe(true);
  });

  it('never counts past the days the study asks for', () => {
    GLOBALS.DATA.general = { ...originalGeneral, diary_days: 2 };
    complete(4);
    open();

    expect(text('status').textContent).toBe('You have completed all 2 days. Thank you.');
  });

  it('has a singular for a one-day study', () => {
    GLOBALS.DATA.general = { ...originalGeneral, diary_days: 1 };
    complete(1);
    open();

    expect(text('status').textContent).toBe('You have completed your day. Thank you.');
  });

  it('is drawn afresh each time it opens', () => {
    complete(1);
    open();
    appStore.dispatch({ type: HIDE_PANEL });
    complete(2);
    open();

    expect(text('status').textContent).toBe('You have completed 2 of 5 days.');
  });

  it('moves focus to its heading when it opens', () => {
    complete(1);
    open();

    expect(document.activeElement).toBe(text('title'));
  });

  describe('Back to the diary', () => {
    it('closes the view and puts focus back on the day button', () => {
      complete(1);
      open();

      text('back').click();

      expect(appStore.getState().uipanel).toBeUndefined();
      expect(element.hidden).toBe(true);
      expect(document.activeElement).toBe(nav);
    });
  });

  describe('Log out', () => {
    it('is not offered without server accounts', () => {
      complete(5);
      open();

      expect(text('logout').hidden).toBe(true);
    });

    it('is offered after the last day with server accounts, and logs out', () => {
      GLOBALS.DATA.general = {
        ...originalGeneral,
        diary_days: 5,
        server_accounts: true,
        backend_url: 'https://diary.example.org',
      };
      complete(5);
      open();

      expect(text('logout').hidden).toBe(false);
      text('logout').click();
      expect(requestLogout).toHaveBeenCalledTimes(1);
    });

    it('is not offered while days remain, even with server accounts', () => {
      GLOBALS.DATA.general = {
        ...originalGeneral,
        diary_days: 5,
        server_accounts: true,
        backend_url: 'https://diary.example.org',
      };
      complete(2);
      open();

      expect(text('logout').hidden).toBe(true);
    });
  });
});
