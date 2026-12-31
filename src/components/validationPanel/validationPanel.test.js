import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { appStore } from '../../store/appStore';
import { DIARY_STATUS } from '../../store/diaryStatus';
import {
  ADD_ENTRY,
  CLEAR_DIARY,
  DISMISS_ONBOARDING,
  HIDE_PANEL,
  RESET_ONBOARDING,
  SHOW_PANEL,
  SWITCH_DATE,
} from '../../store/actionTypes';
import '../submissionStatus/submissionStatus';
import './validationPanel';

const DATE = '2025-01-01';
const OTHER_DATE = '2025-01-02';
const ALL_RULES = {
  'no-gaps-in-primary': 'hard',
  'primary-secondary-differ': 'hard',
  'minimum-sleep': 'soft',
  'eating-or-drinking': 'soft',
};
const originalValidation = GLOBALS.DATA.validation;
const originalSubmitUrl = GLOBALS.DATA.general.submit_completed_diary_url;
const originalRedirectUrl = GLOBALS.DATA.general.primary_redirect_url;

let submissionStatus;
let panelEl;
const panel = () => panelEl.querySelector('.validation-panel');
const isOpen = () => panel().classList.contains('open');
const results = () => [...panelEl.querySelectorAll('.validation-result')];
const setValidation = (validation) => (GLOBALS.DATA.validation = validation);
const open = () => appStore.dispatch({ type: SHOW_PANEL, payload: 'validation' });
const pressEscape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
const addEntry = (date, dimensionIndex, activity, id = dimensionIndex) =>
  appStore.dispatch({
    type: ADD_ENTRY,
    payload: { date, dimensionIndex, id, startOffsetMins: 0, endOffsetMins: 1440, activity },
  });

describe('ValidationPanel', () => {
  beforeEach(() => {
    appStore.dispatch({ type: HIDE_PANEL });
    appStore.dispatch({ type: DISMISS_ONBOARDING });
    appStore.dispatch({ type: SWITCH_DATE, payload: DATE });
    for (const date of [DATE, OTHER_DATE]) {
      appStore.dispatch({ type: CLEAR_DIARY, payload: { date } });
    }
    setValidation(ALL_RULES);
    document.body.innerHTML =
      '<el-submission-status></el-submission-status><el-validation-panel></el-validation-panel>';
    submissionStatus = document.querySelector('el-submission-status');
    panelEl = document.querySelector('el-validation-panel');
  });

  afterEach(() => {
    document.body.innerHTML = '';
    GLOBALS.DATA.validation = originalValidation;
    GLOBALS.DATA.general.submit_completed_diary_url = originalSubmitUrl;
    GLOBALS.DATA.general.primary_redirect_url = originalRedirectUrl;
    delete GLOBALS.DATA.general.redirect_after_day;
    appStore.dispatch({ type: HIDE_PANEL });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('after a DOM move (disconnect and reconnect)', () => {
    // renderOnce keeps the markup across a move, so listeners bound on
    // connect would stack - one click, two submits (#251)
    it('does not stack listeners: one click still means one action', () => {
      const newHome = document.createElement('div');
      document.body.appendChild(newHome);
      newHome.appendChild(panelEl); // disconnects and reconnects the same instance

      const complete = vi.spyOn(panelEl, 'onCompleteClick').mockImplementation(() => {});
      panelEl.querySelector('.validation-complete').click();
      expect(complete).toHaveBeenCalledTimes(1);

      const close = vi.spyOn(panelEl, 'requestClose').mockImplementation(() => {});
      panelEl.querySelector('.validation-header [data-close]').click();
      expect(close).toHaveBeenCalledTimes(1);
    });

    it('still works at all after a move: the close button closes the open panel', () => {
      const newHome = document.createElement('div');
      document.body.appendChild(newHome);
      newHome.appendChild(panelEl);

      open();
      expect(isOpen()).toBe(true);
      panelEl.querySelector('.validation-header [data-close]').click();
      expect(isOpen()).toBe(false);
    });
  });

  describe('opening and closing', () => {
    it('is closed to begin with, and out of the tab order', () => {
      expect(isOpen()).toBe(false);
      expect(panel().hasAttribute('inert')).toBe(true);
    });

    it('opens when the submission status button is clicked, and closes when it is clicked again', () => {
      const button = submissionStatus.querySelector('button');

      button.click();
      expect(appStore.getState().uipanel).toBe('validation');
      expect(isOpen()).toBe(true);
      expect(panel().hasAttribute('inert')).toBe(false);
      expect(button.getAttribute('aria-expanded')).toBe('true');

      button.click();
      expect(appStore.getState().uipanel).toBeUndefined();
      expect(isOpen()).toBe(false);
      expect(button.getAttribute('aria-expanded')).toBe('false');
    });

    it('closes on Escape', () => {
      open();

      pressEscape();

      expect(isOpen()).toBe(false);
    });

    it('closes with its close button', () => {
      open();

      panelEl.querySelector('[data-close]').click();

      expect(isOpen()).toBe(false);
    });

    it('closes on a click outside it, but not on a click inside it', () => {
      open();

      panelEl.querySelector('.validation-header h2').click();
      expect(isOpen()).toBe(true);

      document.body.click();
      expect(isOpen()).toBe(false);
    });

    it('closes when another panel opens', () => {
      open();

      appStore.dispatch({ type: SHOW_PANEL, payload: 'date' });

      expect(isOpen()).toBe(false);
    });

    it('closes when the onboarding is shown', () => {
      open();

      appStore.dispatch({ type: RESET_ONBOARDING });

      expect(isOpen()).toBe(false);
      expect(appStore.getState().uipanel).toBeUndefined();
    });

    it('is a region labelled by its heading', () => {
      const labelledBy = panel().getAttribute('aria-labelledby');

      expect(panel().tagName).toBe('SECTION');
      expect(panelEl.querySelector(`#${labelledBy}`).textContent).toBe('Checks');
    });
  });

  describe('focus', () => {
    it('moves into the panel on open and back to the submission status button on close', () => {
      const button = submissionStatus.querySelector('button');
      button.focus();

      button.click();
      expect(document.activeElement).toBe(panel());

      pressEscape();
      expect(document.activeElement).toBe(button);
    });
  });

  describe('results', () => {
    it('shows a cross for each rule an empty Diary fails', () => {
      open();

      // nothing recorded means no clash, so the differ rule passes
      expect(results().map((item) => item.classList.contains('failed'))).toEqual([
        true,
        false,
        true,
        true,
      ]);
    });

    it('says passed or failed in text as well as with an icon', () => {
      open();

      const first = results()[0];
      expect(first.querySelector('.validation-icon').getAttribute('aria-hidden')).toBe('true');
      expect(first.querySelector('.sr-only').textContent).toBe('failed');
      expect(first.querySelector('.validation-message').textContent).toContain('Primary activity');
    });

    it('lists only the rules that are on, and marks soft ones as advice', () => {
      setValidation({
        'no-gaps-in-primary': 'hard',
        'minimum-sleep': 'soft',
        'eating-or-drinking': 'off',
      });

      open();

      expect(results()).toHaveLength(2);
      expect(results()[0].textContent).not.toContain('advice');
      expect(results()[1].textContent).toContain('advice');
    });

    it('updates while it is open, without a reload', () => {
      open();
      expect(results()[0].classList.contains('failed')).toBe(true);

      addEntry(DATE, 0, 'Sleeping');

      const [noGaps] = results();
      expect(noGaps.classList.contains('passed')).toBe(true);
      expect(noGaps.querySelector('.sr-only').textContent).toBe('passed');
      expect(noGaps.querySelector('.validation-message')).toBeNull();
    });

    it('checks the Diary of the viewed date', () => {
      open();
      addEntry(OTHER_DATE, 0, 'Sleeping');
      expect(results()[0].classList.contains('failed')).toBe(true);

      appStore.dispatch({ type: SWITCH_DATE, payload: OTHER_DATE });

      expect(results()[0].classList.contains('passed')).toBe(true);
    });

    it('escapes an Activity name in a message', () => {
      open();
      const name = '<img src=x onerror=alert(1)>';

      addEntry(DATE, 0, name);
      addEntry(DATE, 1, name);

      expect(panelEl.querySelector('img')).toBeNull();
      expect(panelEl.textContent).toContain(name);
    });

    it('says no checks are set when every rule is off', () => {
      setValidation({});

      open();

      expect(results()).toHaveLength(0);
      expect(panelEl.querySelector('.validation-empty').textContent).toBe(
        'No checks are set for this study.'
      );
    });
  });

  describe('Diary complete button', () => {
    const HARD_ONLY = { 'no-gaps-in-primary': 'hard' };
    const WITH_SOFT = {
      'no-gaps-in-primary': 'hard',
      'minimum-sleep': 'soft',
      'eating-or-drinking': 'soft',
    };
    const button = () => panelEl.querySelector('.validation-complete');
    const confirmDialog = () => panelEl.querySelector('dialog');
    const isConfirmOpen = () => confirmDialog().hasAttribute('open');
    let fetchStub;

    beforeEach(() => {
      fetchStub = vi.fn().mockResolvedValue({ ok: true, status: 200 });
      vi.stubGlobal('fetch', fetchStub);
      vi.spyOn(console, 'log').mockImplementation(() => {});
      GLOBALS.DATA.general.submit_completed_diary_url = 'https://example.org/submit';
    });

    describe('with server accounts on', () => {
      const general = GLOBALS.DATA.general;
      const settle = () => new Promise((resolve) => setTimeout(resolve));
      beforeEach(() => {
        general.server_accounts = true;
        general.backend_url = 'https://diary.example.org';
        general.submit_completed_diary_url = '';
      });
      afterEach(() => {
        delete general.server_accounts;
        delete general.backend_url;
      });

      it('is shown even without a submit URL, since the backend is where it goes', () => {
        open();

        expect(button().hidden).toBe(false);
      });

      it('says the login has run out, and keeps the Diary, when nobody is logged in', async () => {
        setValidation({});
        addEntry(DATE, 0, 'Sleeping');
        open();

        button().click();
        await settle();

        expect(fetchStub).not.toHaveBeenCalled();
        expect(panelEl.querySelector('.validation-submit-status').textContent).toContain(
          'Log in again'
        );
        expect(appStore.getState().diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
      });
    });

    it('is not shown when the study has no submit URL', () => {
      GLOBALS.DATA.general.submit_completed_diary_url = '';

      open();

      expect(button().hidden).toBe(true);
      expect(results().length).toBeGreaterThan(0);
    });

    it('is disabled, with the reason, while a hard check fails', () => {
      setValidation(HARD_ONLY);

      open();

      expect(button().hidden).toBe(false);
      expect(button().disabled).toBe(true);
      const hint = panelEl.querySelector('.validation-complete-hint');
      expect(hint.hidden).toBe(false);
      expect(button().getAttribute('aria-describedby')).toBe(hint.id);
    });

    it('is enabled once every hard check passes, even when soft checks fail', () => {
      setValidation(WITH_SOFT);
      open();

      addEntry(DATE, 0, 'Working');

      expect(button().disabled).toBe(false);
      expect(panelEl.querySelector('.validation-complete-hint').hidden).toBe(true);
    });

    it('is disabled again when a hard check fails again', () => {
      setValidation(HARD_ONLY);
      open();
      addEntry(DATE, 0, 'Working');
      expect(button().disabled).toBe(false);

      appStore.dispatch({ type: CLEAR_DIARY, payload: { date: DATE } });

      expect(button().disabled).toBe(true);
    });

    it('submits at once, with no confirmation, when every check passes', () => {
      setValidation(HARD_ONLY);
      open();
      addEntry(DATE, 0, 'Working');

      button().click();

      expect(isConfirmOpen()).toBe(false);
      expect(fetchStub).toHaveBeenCalledTimes(1);
      expect(JSON.parse(fetchStub.mock.calls[0][1].body).date).toBe(DATE);
    });

    it('asks first, naming each failed soft check, when only soft checks fail', () => {
      setValidation(WITH_SOFT);
      open();
      addEntry(DATE, 0, 'Working');

      button().click();

      expect(isConfirmOpen()).toBe(true);
      expect(fetchStub).not.toHaveBeenCalled();
      const listed = [...panelEl.querySelectorAll('.validation-soft-failures li')];
      expect(listed).toHaveLength(2);
      expect(listed[0].textContent).toContain('At least 4 hours of sleep');
      expect(listed[1].textContent).toContain('Eating or drinking recorded');
    });

    it('sends nothing when the Respondent goes back', () => {
      setValidation(WITH_SOFT);
      open();
      addEntry(DATE, 0, 'Working');
      button().click();

      confirmDialog().querySelector('[data-close]').click();

      expect(isConfirmOpen()).toBe(false);
      expect(fetchStub).not.toHaveBeenCalled();
      expect(isOpen()).toBe(true);
    });

    it('submits once when the Respondent chooses Submit anyway', () => {
      setValidation(WITH_SOFT);
      open();
      addEntry(DATE, 0, 'Working');
      button().click();

      panelEl.querySelector('[data-confirm-submit]').click();

      expect(isConfirmOpen()).toBe(false);
      expect(fetchStub).toHaveBeenCalledTimes(1);
    });

    it('is cancelled by Escape, which does not also close the panel', () => {
      setValidation(WITH_SOFT);
      open();
      addEntry(DATE, 0, 'Working');
      button().click();

      pressEscape();
      expect(isOpen()).toBe(true);
      confirmDialog().dispatchEvent(new Event('cancel'));

      expect(isConfirmOpen()).toBe(false);
      expect(isOpen()).toBe(true);
      expect(fetchStub).not.toHaveBeenCalled();

      pressEscape();
      expect(isOpen()).toBe(false);
    });

    it('does not close the panel when the dialog is clicked', () => {
      setValidation(WITH_SOFT);
      open();
      addEntry(DATE, 0, 'Working');
      button().click();

      confirmDialog().click();

      expect(isOpen()).toBe(true);
    });

    it('escapes an Activity name in the confirmation', () => {
      setValidation({ 'no-gaps-in-primary': 'hard', 'primary-secondary-differ': 'soft' });
      open();
      const name = '<img src=x onerror=alert(1)>';
      addEntry(DATE, 0, name);
      addEntry(DATE, 1, name);

      button().click();

      expect(panelEl.querySelector('dialog img')).toBeNull();
      expect(panelEl.querySelector('.validation-soft-failures').textContent).toContain(name);
    });

    // #305, epic #294: completing a day under weekday_weekend deletes the other
    // started days of its kind, after asking. 2025-01-01 is a Wednesday, so the
    // 2nd (Thursday) is another weekday and the 4th (Saturday) a weekend day.
    describe('under weekday_weekend, with other started days of the same kind', () => {
      const WEEKDAY_TOO = OTHER_DATE; // Thursday 2 January
      const SATURDAY = '2025-01-04';
      const discardDialog = () => panelEl.querySelector('#discard-dialog dialog');
      const isDiscardOpen = () => discardDialog().hasAttribute('open');
      const days = () => Object.keys(appStore.getState().diaries);
      const settle = () => new Promise((resolve) => setTimeout(resolve));
      const general = GLOBALS.DATA.general;

      beforeEach(() => {
        general.day_restriction = { mode: 'weekday_weekend' };
        setValidation(HARD_ONLY);
        appStore.dispatch({ type: CLEAR_DIARY, payload: { date: SATURDAY } });
        open();
        addEntry(DATE, 0, 'Working');
        addEntry(WEEKDAY_TOO, 0, 'Reading');
        addEntry(SATURDAY, 0, 'Gardening');
      });

      afterEach(() => {
        delete general.day_restriction;
        appStore.dispatch({ type: CLEAR_DIARY, payload: { date: SATURDAY } });
      });

      it('asks first, naming the days and the kind, and sends nothing yet', () => {
        button().click();

        expect(isDiscardOpen()).toBe(true);
        expect(fetchStub).not.toHaveBeenCalled();
        const listed = [...panelEl.querySelectorAll('.validation-discard-days li')];
        expect(listed.map((li) => li.textContent)).toEqual(['Thursday 2 January']);
        expect(panelEl.querySelector('.validation-discard-intro').textContent).toContain(
          'only one weekday day'
        );
      });

      it('starts focus on Go back, not on the button that deletes', () => {
        expect(discardDialog().querySelector('[data-close]').hasAttribute('autofocus')).toBe(true);
        expect(
          discardDialog().querySelector('[data-confirm-discard]').hasAttribute('autofocus')
        ).toBe(false);
      });

      it('changes nothing when the Respondent goes back', async () => {
        button().click();

        discardDialog().querySelector('[data-close]').click();
        await settle();

        expect(isDiscardOpen()).toBe(false);
        expect(fetchStub).not.toHaveBeenCalled();
        expect(days()).toContain(WEEKDAY_TOO);
        expect(appStore.getState().diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
      });

      it('is cancelled by Escape, which does not also close the panel', () => {
        button().click();

        discardDialog().dispatchEvent(new Event('cancel'));

        expect(isDiscardOpen()).toBe(false);
        expect(isOpen()).toBe(true);
        expect(fetchStub).not.toHaveBeenCalled();
      });

      it('submits, completes the day and then deletes the other day of its kind, and only that', async () => {
        button().click();

        panelEl.querySelector('[data-confirm-discard]').click();
        await settle();

        expect(isDiscardOpen()).toBe(false);
        expect(fetchStub).toHaveBeenCalledTimes(1);
        expect(appStore.getState().diaries[DATE].status).toBe(DIARY_STATUS.COMPLETE);
        expect(days()).not.toContain(WEEKDAY_TOO);
        expect(days()).toContain(SATURDAY); // the other kind is untouched
      });

      it('deletes nothing when the submission fails', async () => {
        fetchStub.mockResolvedValue({ ok: false, status: 500 });
        button().click();

        panelEl.querySelector('[data-confirm-discard]').click();
        await settle();

        expect(appStore.getState().diaries[DATE].status).toBe(DIARY_STATUS.IN_PROGRESS);
        expect(days()).toContain(WEEKDAY_TOO);
      });

      it('goes on to the soft-check question after it, and deletes only once that is answered', async () => {
        setValidation(WITH_SOFT);
        button().click();

        panelEl.querySelector('[data-confirm-discard]').click();
        await settle();

        expect(isConfirmOpen()).toBe(true);
        expect(fetchStub).not.toHaveBeenCalled();
        expect(days()).toContain(WEEKDAY_TOO);

        panelEl.querySelector('[data-confirm-submit]').click();
        await settle();

        expect(fetchStub).toHaveBeenCalledTimes(1);
        expect(days()).not.toContain(WEEKDAY_TOO);
      });

      it('does not ask when the other day of its kind has nothing in it, or is already complete', async () => {
        appStore.dispatch({ type: CLEAR_DIARY, payload: { date: WEEKDAY_TOO } });

        button().click();
        await settle();

        expect(isDiscardOpen()).toBe(false);
        expect(fetchStub).toHaveBeenCalledTimes(1);
      });

      it('does not ask for a weekend day when only weekdays are started', async () => {
        appStore.dispatch({ type: CLEAR_DIARY, payload: { date: SATURDAY } });
        appStore.dispatch({ type: SWITCH_DATE, payload: SATURDAY });
        addEntry(SATURDAY, 0, 'Gardening');

        button().click();
        await settle();

        expect(isDiscardOpen()).toBe(false);
        expect(fetchStub).toHaveBeenCalledTimes(1);
      });

      it.each([
        ['fixed', { mode: 'fixed', fixed_days: [DATE, WEEKDAY_TOO] }],
        ['any', { mode: 'any' }],
      ])('does not ask under %s', async (_name, restriction) => {
        general.day_restriction = restriction;

        button().click();
        await settle();

        expect(isDiscardOpen()).toBe(false);
        expect(fetchStub).toHaveBeenCalledTimes(1);
        expect(days()).toContain(WEEKDAY_TOO);
      });
    });

    describe('after submitting', () => {
      const status = () => panelEl.querySelector('.validation-submit-status');
      const statusOf = (date) => appStore.getState().diaries[date].status;
      const settle = () => new Promise((resolve) => setTimeout(resolve));
      let redirect;

      beforeEach(() => {
        setValidation(HARD_ONLY);
        GLOBALS.DATA.general.primary_redirect_url = 'pages/thank-you.html';
        redirect = vi.spyOn(panelEl, 'redirect').mockImplementation(() => {});
        open();
        addEntry(DATE, 0, 'Working');
      });

      it('marks the Diary complete, says so and redirects on success', async () => {
        button().click();
        await settle();

        expect(statusOf(DATE)).toBe(DIARY_STATUS.COMPLETE);
        expect(status().textContent).toContain('submitted');
        expect(redirect).toHaveBeenCalledWith('pages/thank-you.html');
      });

      it('does not redirect when the study sets no redirect URL', async () => {
        GLOBALS.DATA.general.primary_redirect_url = '';

        button().click();
        await settle();

        expect(statusOf(DATE)).toBe(DIARY_STATUS.COMPLETE);
        expect(redirect).not.toHaveBeenCalled();
      });

      // #532 (ADR 0013): redirect_after_day
      describe('with redirect_after_day set', () => {
        it('thank_you_page shows the thank-you view and does not navigate', async () => {
          GLOBALS.DATA.general.redirect_after_day = 'thank_you_page';

          button().click();
          await settle();

          expect(statusOf(DATE)).toBe(DIARY_STATUS.COMPLETE);
          expect(redirect).not.toHaveBeenCalled();
          expect(appStore.getState().uipanel).toBe('thank-you');
        });

        it('url adds the diary address as return, and no token', async () => {
          GLOBALS.DATA.general.redirect_after_day = 'url';
          GLOBALS.DATA.general.primary_redirect_url = 'https://survey.example.org/after';

          button().click();
          await settle();

          const url = redirect.mock.calls[0][0];
          expect(url).toMatch(/^https:\/\/survey\.example\.org\/after\?return=/);
          expect(url).not.toContain('token');
        });

        it('does not redirect at all when the submission fails', async () => {
          GLOBALS.DATA.general.redirect_after_day = 'url';
          GLOBALS.DATA.general.primary_redirect_url = 'https://survey.example.org/after';
          fetchStub.mockResolvedValueOnce({ ok: false, status: 500 });

          button().click();
          await settle();

          expect(redirect).not.toHaveBeenCalled();
          expect(appStore.getState().uipanel).not.toBe('thank-you');
        });
      });

      it('marks the date that was sent, even if another day is viewed meanwhile', async () => {
        button().click();
        appStore.dispatch({ type: SWITCH_DATE, payload: OTHER_DATE });
        await settle();

        expect(statusOf(DATE)).toBe(DIARY_STATUS.COMPLETE);
        expect(appStore.getState().diaries[OTHER_DATE]?.status).not.toBe(DIARY_STATUS.COMPLETE);
      });

      it('is reopened, and the message goes, when the Diary is edited', async () => {
        button().click();
        await settle();

        addEntry(DATE, 1, 'Working', 5);

        expect(statusOf(DATE)).toBe(DIARY_STATUS.IN_PROGRESS);
        expect(status().textContent).toBe('');
      });

      it('says the network failed, keeps the Diary in progress and lets it be retried', async () => {
        fetchStub.mockRejectedValueOnce(new TypeError('Failed to fetch'));

        button().click();
        await settle();

        expect(status().textContent).toContain('Check your connection');
        expect(status().dataset.state).toBe('error');
        expect(statusOf(DATE)).toBe(DIARY_STATUS.IN_PROGRESS);
        expect(redirect).not.toHaveBeenCalled();
        expect(button().disabled).toBe(false);

        button().click();
        await settle();

        expect(fetchStub).toHaveBeenCalledTimes(2);
        expect(statusOf(DATE)).toBe(DIARY_STATUS.COMPLETE);
        expect(status().dataset.state).toBe('success');
      });

      it('says the server refused it, with the status, for an HTTP error', async () => {
        fetchStub.mockResolvedValueOnce({ ok: false, status: 500 });

        button().click();
        await settle();

        expect(status().textContent).toContain('error 500');
        expect(statusOf(DATE)).toBe(DIARY_STATUS.IN_PROGRESS);
        expect(button().disabled).toBe(false);
      });

      it('shows a failure only for the day it happened on', async () => {
        fetchStub.mockResolvedValueOnce({ ok: false, status: 500 });
        button().click();
        await settle();

        appStore.dispatch({ type: SWITCH_DATE, payload: OTHER_DATE });

        expect(status().textContent).toBe('');
      });

      it('disables the button while sending, so a double click sends one request', async () => {
        let finish;
        fetchStub.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));

        button().click();
        expect(button().disabled).toBe(true);
        expect(button().textContent).toBe('Sending…');
        button().click();
        finish({ ok: true, status: 200 });
        await settle();

        expect(fetchStub).toHaveBeenCalledTimes(1);
        expect(button().disabled).toBe(false);
        expect(button().textContent).toBe('Diary complete');
      });

      it('shows no submitted message when the study has no submit URL', () => {
        GLOBALS.DATA.general.submit_completed_diary_url = '';
        appStore.dispatch({ type: 'SET_COMPLETE', payload: { date: DATE } });

        expect(status().textContent).toBe('');
      });
    });
  });
});
