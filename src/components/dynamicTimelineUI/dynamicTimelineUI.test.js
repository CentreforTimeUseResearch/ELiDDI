import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { appSession } from '../../auth/session';
import { appSyncStatus, SYNC_STATUS } from '../../sync/syncStatus';
import { appGateStatus, GATE } from '../../questionnaire/gate';
import { getProps } from '../propsRegistry';
import { DynamicTimelineUI } from './dynamicTimelineUI.js';
import { appStore } from '../../store/appStore';
import {
  DISMISS_ONBOARDING,
  RESET_ONBOARDING,
  SHOW_PANEL,
  HIDE_PANEL,
  SET_DESKTOP_LAYOUT,
  ADD_ENTRY,
  ADD_TIMELINE,
  CLEAR_DIARY,
  SET_COMPLETE,
  SWITCH_DATE,
} from '../../store/actionTypes';

// what renderStack() mounted, leaving out the notices above it
const stackOf = (el) =>
  el.stackContainer.innerHTML
    .replace(/<p id="restriction-message"[^>]*><\/p>/, '')
    .replace(/<p id="view-only-note"[^>]*><\/p>/, '')
    .replace(/<div id="deadline-notice"[^>]*><\/div>/, '')
    .replace(/<p id="deadline-line"[^>]*><\/p>/, '');

describe('DynamicTimelineUI', () => {
  beforeEach(() => {
    if (!customElements.get('el-dynamic-timeline')) {
      customElements.define('el-dynamic-timeline', DynamicTimelineUI);
    }
    document.body.innerHTML = '';
    appStore.dispatch({ type: RESET_ONBOARDING });
    appStore.dispatch({ type: HIDE_PANEL });
  });

  // render() is checked on a disconnected instance - connecting it would
  // upgrade every child tag (el-nav-bar, el-dialog) and cascade into their
  // full render trees, which need DOM/markup (e.g. the #svg-timeline
  // <template> in index.html) this unit test isn't set up to provide. The
  // stack itself isn't rendered by render() directly any more - see
  // renderStack()/#stack-container below.
  it('renders el-nav-bar, an empty stack container, and both dialogs', () => {
    const el = document.createElement('el-dynamic-timeline');
    el.render();
    expect(el.innerHTML).toContain('<el-nav-bar>');
    expect(el.innerHTML).toContain('id="stack-container"');
    expect(el.innerHTML).toContain('id="dialog"');
    expect(el.innerHTML).toContain('id="date-dialog"');
    expect(el.innerHTML).toContain('id="shortcuts-dialog"');
    expect(el.stackContainer).not.toBeNull();
  });

  // #543: the page's one level-one heading, visually hidden (axe page-has-heading-one)
  it('has one visually hidden level-one heading', () => {
    const el = document.createElement('el-dynamic-timeline');
    el.render();
    const headings = el.querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe('Time use diary');
    expect(headings[0].classList.contains('sr-only')).toBe(true);
  });

  // #114: confirming in the reset dialog clears only the viewed day
  describe('reset dialog', () => {
    it('clears the current Diary and closes the dialog when confirmed', () => {
      const date = appStore.getState().currentDate;
      appStore.dispatch({
        type: ADD_ENTRY,
        payload: {
          date,
          dimensionIndex: 0,
          id: 1,
          startOffsetMins: 0,
          endOffsetMins: 10,
          activity: 'x',
        },
      });
      appStore.dispatch({ type: SHOW_PANEL, payload: 'reset' });
      const el = document.createElement('el-dynamic-timeline');
      el.render();

      // the dialog's content only exists once <el-dialog> is connected, so
      // stand in for the confirm button it would render
      const confirm = document.createElement('button');
      confirm.setAttribute('data-confirm-reset', '');
      el.querySelector('#reset-dialog').appendChild(confirm);

      confirm.click();

      expect(appStore.getState().diaries[date].timelines[0]).toEqual([]);
      expect(appStore.getState().uipanel).toBeUndefined();
    });
  });

  // renderStack() swaps #stack-container's contents without touching
  // anything else in the tree - checked directly (not via onStoreUpdate)
  // since it doesn't itself need onboardingDialogActions/dateDialogActions
  describe('renderStack', () => {
    function createRendered() {
      const el = document.createElement('el-dynamic-timeline');
      el.render();
      return el;
    }

    it('mounts el-timeline-stack when isDesktopLayout is false', () => {
      const el = createRendered();
      el.isDesktopLayout = false;

      el.renderStack();

      expect(stackOf(el)).toBe('<el-timeline-stack></el-timeline-stack>');
    });

    it('mounts el-horizontal-timeline-stack when isDesktopLayout is true', () => {
      const el = createRendered();
      el.isDesktopLayout = true;

      el.renderStack();

      expect(stackOf(el)).toBe('<el-horizontal-timeline-stack></el-horizontal-timeline-stack>');
    });
  });

  // regression coverage for DynamicTimelineUI now owning onboarding state
  // (rather than DialogWidget reading it directly) and, per Phase 9, the
  // date panel's open/closed state too - drive onStoreUpdate() directly
  // against stubbed dialog actions, same approach timeline.test.js uses for
  // onTimelineClick/saveEntry, to avoid mounting the full child tree.
  describe('onStoreUpdate', () => {
    function createUnmounted() {
      const el = document.createElement('el-dynamic-timeline');
      el.onboardingDialogActions = { open: vi.fn(), close: vi.fn() };
      el.dateDialogActions = { open: vi.fn(), close: vi.fn() };
      el.resetDialogActions = { open: vi.fn(), close: vi.fn() };
      el.shortcutsDialogActions = { open: vi.fn(), close: vi.fn() };
      el.stackContainer = document.createElement('div');
      return el;
    }

    it('opens the onboarding dialog when onboarding is active', () => {
      appStore.dispatch({ type: RESET_ONBOARDING }); // onboarding: true
      const el = createUnmounted();

      el.onStoreUpdate();

      expect(el.onboardingDialogActions.open).toHaveBeenCalledOnce();
      expect(el.onboardingDialogActions.close).not.toHaveBeenCalled();
    });

    it('closes the onboarding dialog once onboarding has been dismissed', () => {
      appStore.dispatch({ type: DISMISS_ONBOARDING });
      const el = createUnmounted();

      el.onStoreUpdate();

      expect(el.onboardingDialogActions.close).toHaveBeenCalledOnce();
      expect(el.onboardingDialogActions.open).not.toHaveBeenCalled();
    });

    // #533: after a submitted day the thank-you view stands in for the timelines
    it('marks itself for the thank-you view only while uipanel is "thank-you"', () => {
      const el = createUnmounted();

      appStore.dispatch({ type: SHOW_PANEL, payload: 'thank-you' });
      el.onStoreUpdate();
      expect(el.hasAttribute('data-thank-you')).toBe(true);

      appStore.dispatch({ type: HIDE_PANEL });
      el.onStoreUpdate();
      expect(el.hasAttribute('data-thank-you')).toBe(false);
    });

    it('renders the thank-you view beside the stack, not inside it', () => {
      const el = document.createElement('el-dynamic-timeline');
      el.render();
      expect(el.querySelector(':scope > el-thank-you')).not.toBeNull();
    });

    it('opens the date dialog when uipanel is "date"', () => {
      appStore.dispatch({ type: SHOW_PANEL, payload: 'date' });
      const el = createUnmounted();

      el.onStoreUpdate();

      expect(el.dateDialogActions.open).toHaveBeenCalledOnce();
      expect(el.dateDialogActions.close).not.toHaveBeenCalled();
    });

    it('opens the reset dialog when uipanel is "reset", and closes it otherwise', () => {
      const el = createUnmounted();

      appStore.dispatch({ type: SHOW_PANEL, payload: 'reset' });
      el.onStoreUpdate();
      expect(el.resetDialogActions.open).toHaveBeenCalledOnce();

      appStore.dispatch({ type: HIDE_PANEL });
      el.onStoreUpdate();
      expect(el.resetDialogActions.close).toHaveBeenCalledOnce();
    });

    it('opens the keyboard shortcuts dialog when uipanel is "shortcuts", and closes it otherwise', () => {
      const el = createUnmounted();

      appStore.dispatch({ type: SHOW_PANEL, payload: 'shortcuts' });
      el.onStoreUpdate();
      expect(el.shortcutsDialogActions.open).toHaveBeenCalledOnce();
      expect(el.shortcutsDialogActions.close).not.toHaveBeenCalled();

      appStore.dispatch({ type: HIDE_PANEL });
      el.onStoreUpdate();
      expect(el.shortcutsDialogActions.close).toHaveBeenCalledOnce();
    });

    it('closes the date dialog when uipanel is anything else', () => {
      appStore.dispatch({ type: SHOW_PANEL, payload: 'details' });
      const el = createUnmounted();

      el.onStoreUpdate();

      expect(el.dateDialogActions.close).toHaveBeenCalledOnce();
      expect(el.dateDialogActions.open).not.toHaveBeenCalled();
    });

    // Phase 10.4: the stack swap itself - only re-render #stack-container on
    // an actual isDesktopLayout crossing, never on an unrelated store update
    it('mounts the horizontal stack on the first update when isDesktopLayout is already true', () => {
      appStore.dispatch({ type: SET_DESKTOP_LAYOUT, payload: true });
      const el = createUnmounted();

      el.onStoreUpdate();

      expect(stackOf(el)).toBe('<el-horizontal-timeline-stack></el-horizontal-timeline-stack>');
    });

    it('swaps from the vertical to the horizontal stack when isDesktopLayout turns true', () => {
      appStore.dispatch({ type: SET_DESKTOP_LAYOUT, payload: false });
      const el = createUnmounted();
      el.onStoreUpdate();
      expect(stackOf(el)).toBe('<el-timeline-stack></el-timeline-stack>');

      appStore.dispatch({ type: SET_DESKTOP_LAYOUT, payload: true });
      el.onStoreUpdate();

      expect(stackOf(el)).toBe('<el-horizontal-timeline-stack></el-horizontal-timeline-stack>');
    });

    it('does not re-render the stack container on an update where isDesktopLayout is unchanged', () => {
      appStore.dispatch({ type: SET_DESKTOP_LAYOUT, payload: false });
      const el = createUnmounted();
      el.onStoreUpdate();
      el.stackContainer.innerHTML = '<div data-sentinel="untouched"></div>'; // simulate live stack state

      appStore.dispatch({ type: SHOW_PANEL, payload: 'details' }); // unrelated update
      el.onStoreUpdate();

      expect(el.stackContainer.querySelector('[data-sentinel]')).not.toBeNull();
    });
  });

  // #207: with server accounts on, nothing is shown until the Respondent logs in
  describe('server accounts', () => {
    const FUTURE = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    let originalGeneral;

    const withAccounts = (on) => {
      GLOBALS.DATA.general = on
        ? { ...originalGeneral, server_accounts: true, backend_url: 'https://diary.example.org' }
        : { ...originalGeneral };
    };
    const create = () => {
      const el = document.createElement('el-dynamic-timeline');
      el.render();
      el.onboardingDialogActions = { open: vi.fn(), close: vi.fn() };
      el.dateDialogActions = { open: vi.fn(), close: vi.fn() };
      el.resetDialogActions = { open: vi.fn(), close: vi.fn() };
      el.shortcutsDialogActions = { open: vi.fn(), close: vi.fn() };
      el.loginDialogActions = { open: vi.fn(), close: vi.fn() };
      el.stackContainer = document.createElement('div');
      return el;
    };

    beforeEach(() => {
      originalGeneral = GLOBALS.DATA.general;
      appSession.end('logout');
    });

    afterEach(() => {
      GLOBALS.DATA.general = originalGeneral;
      appSession.end('logout');
    });

    it('adds no login dialog, and nothing else, when accounts are off', () => {
      withAccounts(false);
      const el = create();

      expect(el.innerHTML).not.toContain('login-dialog');
      expect(el.hasAttribute('data-login-required')).toBe(false);
    });

    it('renders a login dialog when accounts are on', () => {
      withAccounts(true);
      const el = create();

      const dialog = el.querySelector('#login-dialog');
      expect(dialog).not.toBeNull();
      // the dialog's own markup only exists once it is connected, so check what it was given
      const props = getProps(dialog.getAttribute('key'));
      expect(props.content).toBe('<el-login></el-login>');
      expect(props.dismissible).toBe(false);
    });

    it('opens the login dialog and hides the diary while nobody is logged in', () => {
      withAccounts(true);
      const el = create();

      el.onStoreUpdate();

      expect(el.loginDialogActions.open).toHaveBeenCalled();
      expect(el.loginDialogActions.close).not.toHaveBeenCalled();
      expect(el.hasAttribute('data-login-required')).toBe(true);
    });

    it('holds back the onboarding until the Respondent has logged in', () => {
      withAccounts(true);
      appStore.dispatch({ type: RESET_ONBOARDING }); // onboarding: true
      const el = create();

      el.onStoreUpdate();

      expect(el.onboardingDialogActions.open).not.toHaveBeenCalled();
      expect(el.onboardingDialogActions.close).toHaveBeenCalled();
    });

    it('closes the login dialog, shows the diary and then the onboarding once logged in', () => {
      withAccounts(true);
      appStore.dispatch({ type: RESET_ONBOARDING });
      const el = create();
      appSession.start({ token: 't', respondentId: 'r-1', expiresAt: FUTURE });

      el.onStoreUpdate();

      expect(el.loginDialogActions.close).toHaveBeenCalled();
      expect(el.loginDialogActions.open).not.toHaveBeenCalled();
      expect(el.hasAttribute('data-login-required')).toBe(false);
      expect(el.onboardingDialogActions.open).toHaveBeenCalled();
    });

    it('goes back to the login dialog when the login ends', () => {
      withAccounts(true);
      const el = create();
      appSession.start({ token: 't', respondentId: 'r-1', expiresAt: FUTURE });
      el.onStoreUpdate();

      appSession.end('logout');
      el.onStoreUpdate();

      expect(el.hasAttribute('data-login-required')).toBe(true);
      expect(el.loginDialogActions.open).toHaveBeenCalled();
    });

    // ADR 0012: with a questionnaire, only its dialog shows until it is submitted
    describe('questionnaire gate', () => {
      const withQuestionnaire = (on) => {
        GLOBALS.DATA.general = {
          ...GLOBALS.DATA.general,
          ...(on ? { questionnaire: { url: 'https://q.example.org/app/' } } : {}),
        };
      };
      const createGated = () => {
        const el = create();
        el.questionnaireDialogActions = { open: vi.fn(), close: vi.fn() };
        return el;
      };
      afterEach(() => appGateStatus.set(GATE.IDLE));

      it('renders no questionnaire dialog without the setting', () => {
        withAccounts(true);
        expect(create().innerHTML).not.toContain('questionnaire-dialog');
      });

      it('renders a questionnaire dialog that cannot be dismissed', () => {
        withAccounts(true);
        withQuestionnaire(true);
        const el = create();
        const props = getProps(el.querySelector('#questionnaire-dialog').getAttribute('key'));
        expect(props.content).toBe('<el-questionnaire-gate></el-questionnaire-gate>');
        expect(props.dismissible).toBe(false);
      });

      it.each([
        GATE.CHECKING,
        GATE.CHECK_FAILED,
        GATE.NOT_STARTED,
        GATE.IN_PROGRESS,
        GATE.INELIGIBLE,
      ])(
        'hides the diary and onboarding and shows only the questionnaire dialog when %s',
        (state) => {
          withAccounts(true);
          withQuestionnaire(true);
          appStore.dispatch({ type: RESET_ONBOARDING });
          const el = createGated();
          appSession.start({ token: 't', respondentId: 'r-1', expiresAt: FUTURE });
          appGateStatus.set(state);

          el.onStoreUpdate();

          expect(el.hasAttribute('data-login-required')).toBe(true);
          expect(el.questionnaireDialogActions.open).toHaveBeenCalled();
          expect(el.loginDialogActions.open).not.toHaveBeenCalled();
          expect(el.onboardingDialogActions.open).not.toHaveBeenCalled();
        }
      );

      it('lets a Respondent who has submitted into the diary', () => {
        withAccounts(true);
        withQuestionnaire(true);
        appStore.dispatch({ type: RESET_ONBOARDING });
        const el = createGated();
        appSession.start({ token: 't', respondentId: 'r-1', expiresAt: FUTURE });
        appGateStatus.set(GATE.SUBMITTED);

        el.onStoreUpdate();

        expect(el.hasAttribute('data-login-required')).toBe(false);
        expect(el.questionnaireDialogActions.close).toHaveBeenCalled();
        expect(el.onboardingDialogActions.open).toHaveBeenCalled();
      });

      it('shows the login dialog, not the questionnaire, when nobody is logged in', () => {
        withAccounts(true);
        withQuestionnaire(true);
        const el = createGated();

        el.onStoreUpdate();

        expect(el.loginDialogActions.open).toHaveBeenCalled();
        expect(el.questionnaireDialogActions.open).not.toHaveBeenCalled();
      });

      it('ignores a gate state when the study has no questionnaire', () => {
        withAccounts(true);
        const el = create();
        appSession.start({ token: 't', respondentId: 'r-1', expiresAt: FUTURE });
        appGateStatus.set(GATE.NOT_STARTED);

        el.onStoreUpdate();

        expect(el.hasAttribute('data-login-required')).toBe(false);
      });
    });

    // #208: the diary is not shown until the Respondent's own copy has arrived
    it.each([SYNC_STATUS.LOADING, SYNC_STATUS.LOAD_FAILED, SYNC_STATUS.OUTDATED])(
      'keeps the diary hidden and the dialog up while the diary is %s, though logged in',
      (status) => {
        withAccounts(true);
        appStore.dispatch({ type: RESET_ONBOARDING });
        const el = create();
        appSession.start({ token: 't', respondentId: 'r-1', expiresAt: FUTURE });
        appSyncStatus.set(status);

        el.onStoreUpdate();

        expect(el.hasAttribute('data-login-required')).toBe(true);
        expect(el.loginDialogActions.open).toHaveBeenCalled();
        expect(el.onboardingDialogActions.open).not.toHaveBeenCalled();
        appSyncStatus.set(SYNC_STATUS.IDLE);
      }
    );

    it('shows the diary once it has loaded, whether it is saved or still sending', () => {
      withAccounts(true);
      const el = create();
      appSession.start({ token: 't', respondentId: 'r-1', expiresAt: FUTURE });

      [SYNC_STATUS.SAVED, SYNC_STATUS.SAVING, SYNC_STATUS.UNSAVED, SYNC_STATUS.REJECTED].forEach(
        (status) => {
          appSyncStatus.set(status);
          el.onStoreUpdate();
          expect(el.hasAttribute('data-login-required')).toBe(false);
        }
      );
      appSyncStatus.set(SYNC_STATUS.IDLE);
    });

    it('does not touch the login dialog when accounts are off', () => {
      withAccounts(false);
      const el = create();

      el.onStoreUpdate();

      expect(el.loginDialogActions.open).not.toHaveBeenCalled();
      expect(el.loginDialogActions.close).not.toHaveBeenCalled();
    });
  });

  // #318, epic #294: a completed Diary under a weekday_weekend day restriction
  // is view-only; the page says so above the timelines, and Reset cannot clear it
  describe('a completed Diary under a weekday_weekend restriction', () => {
    const realGlobals = globalThis.GLOBALS;
    const DAY = '2020-01-01';

    function restrict(restriction) {
      globalThis.GLOBALS = {
        DATA: {
          ...realGlobals.DATA,
          general: { ...realGlobals.DATA.general, day_restriction: restriction },
        },
      };
    }

    function rendered() {
      const el = document.createElement('el-dynamic-timeline');
      el.render();
      el.renderStack();
      return el;
    }

    beforeEach(() => {
      appStore.dispatch({ type: SWITCH_DATE, payload: DAY });
      appStore.dispatch({ type: CLEAR_DIARY, payload: { date: DAY } });
      appStore.dispatch({
        type: ADD_ENTRY,
        payload: {
          date: DAY,
          dimensionIndex: 0,
          id: 1,
          startOffsetMins: 0,
          endOffsetMins: 10,
          activity: 'x',
        },
      });
      appStore.dispatch({ type: SET_COMPLETE, payload: { date: DAY } });
    });

    afterEach(() => {
      globalThis.GLOBALS = realGlobals; // first: CLEAR_DIARY is refused while view-only
      appStore.dispatch({ type: CLEAR_DIARY, payload: { date: DAY } });
    });

    it('says so above the timelines', () => {
      restrict({ mode: 'weekday_weekend' });
      const el = rendered();

      el.syncViewOnlyNote();

      const note = el.querySelector('#view-only-note');
      expect(note.hidden).toBe(false);
      expect(note.textContent).toBe('This day is complete, so it cannot be changed.');
      expect(note.parentElement.lastElementChild.localName).toBe('el-timeline-stack');
    });

    it('says nothing for a day that can be changed, or without a restriction', () => {
      restrict({ mode: 'any' });
      const el = rendered();

      el.syncViewOnlyNote();

      expect(el.querySelector('#view-only-note').hidden).toBe(true);
      expect(el.querySelector('#view-only-note').textContent).toBe('');
    });

    it('clears the note when the Respondent moves to a day that can be changed', () => {
      restrict({ mode: 'weekday_weekend' });
      const el = rendered();
      el.syncViewOnlyNote();

      appStore.dispatch({ type: SWITCH_DATE, payload: '2020-01-02' });
      el.syncViewOnlyNote();

      expect(el.querySelector('#view-only-note').hidden).toBe(true);
    });

    it('does not clear the Diary on Reset, closes the dialog and says why', () => {
      restrict({ mode: 'weekday_weekend' });
      appStore.dispatch({ type: SHOW_PANEL, payload: 'reset' });
      const el = rendered();

      el.clearCurrentDiary();

      expect(appStore.getState().diaries[DAY].timelines[0]).toHaveLength(1);
      expect(appStore.getState().uipanel).toBeUndefined();
      expect(document.querySelector('.announcer').textContent).toContain(
        'This day is complete, so it cannot be reset.'
      );
    });
  });

  // #308, epic #294: on opening, say which started days will be deleted at
  // their deadline unless completed
  describe('the deadline warning on opening', () => {
    const realGlobals = globalThis.GLOBALS;
    const NOW = new Date(2026, 2, 11, 12, 0); // Wednesday 11 March 2026, noon
    const key = (day) => `2026-03-${String(day).padStart(2, '0')}`;

    function restrict(restriction) {
      globalThis.GLOBALS = {
        DATA: {
          ...realGlobals.DATA,
          general: { ...realGlobals.DATA.general, day_restriction: restriction },
        },
      };
    }

    function start(day) {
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
    }

    function opened() {
      const el = document.createElement('el-dynamic-timeline');
      el.render();
      el.onboardingDialogActions = { open: vi.fn(), close: vi.fn() };
      el.dateDialogActions = { open: vi.fn(), close: vi.fn() };
      el.resetDialogActions = { open: vi.fn(), close: vi.fn() };
      el.shortcutsDialogActions = { open: vi.fn(), close: vi.fn() };
      el.onStoreUpdate();
      return el;
    }

    const said = () => document.querySelector('.announcer')?.textContent ?? '';
    const notice = (el) => el.querySelector('#deadline-notice');

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
      [9, 10, 11].forEach((day) =>
        appStore.dispatch({ type: CLEAR_DIARY, payload: { date: key(day) } })
      );
      document.body.innerHTML = '';
    });

    afterEach(() => {
      globalThis.GLOBALS = realGlobals;
      vi.useRealTimers();
      [9, 10, 11].forEach((day) =>
        appStore.dispatch({ type: CLEAR_DIARY, payload: { date: key(day) } })
      );
    });

    it('names a started day and the exact moment it will be deleted, aloud and in a notice', () => {
      restrict({ mode: 'weekday_weekend' });
      start(10);

      const el = opened();

      const message =
        'Tuesday 10 March will be deleted at 04:00 on Friday 13 March unless you complete it.';
      expect(said()).toContain(message);
      expect(notice(el).hidden).toBe(false);
      expect(notice(el).textContent).toContain(message);
    });

    it('names every started day, soonest deadline first', () => {
      restrict({ mode: 'weekday_weekend' });
      start(11);
      start(9);

      const el = opened();

      const lines = [...notice(el).querySelectorAll('p')].map((p) => p.textContent);
      expect(lines).toEqual([
        'Monday 9 March will be deleted at 04:00 on Thursday 12 March unless you complete it.',
        'Wednesday 11 March will be deleted at 04:00 on Saturday 14 March unless you complete it.',
      ]);
    });

    it('says nothing for a day that is complete, a day with nothing in it, or an empty diary', () => {
      restrict({ mode: 'weekday_weekend' });
      start(9);
      appStore.dispatch({ type: SET_COMPLETE, payload: { date: key(9) } });
      appStore.dispatch({ type: ADD_TIMELINE, payload: { dimensionIndex: 0, date: key(10) } });

      const el = opened();

      expect(notice(el).hidden).toBe(true);
      // (the page does say there is no weekday left to fill in, which is #310's message)
      expect(said()).not.toContain('deleted');
    });

    it.each([
      ['fixed', { mode: 'fixed', fixed_days: [key(10), key(14)] }],
      ['any', { mode: 'any' }],
      ['no restriction', undefined],
    ])('says nothing under %s', (_name, restriction) => {
      restrict(restriction);
      start(10);

      const el = opened();

      expect(notice(el).hidden).toBe(true);
      expect(said()).toBe('');
    });

    it('does not say it again on later updates for the days it has already named', () => {
      restrict({ mode: 'weekday_weekend' });
      start(10);
      const el = opened();
      document.querySelector('.announcer').textContent = '';

      el.onStoreUpdate();
      el.onStoreUpdate();

      expect(said()).toBe('');
      expect(notice(el).querySelectorAll('p')).toHaveLength(1);
    });

    it('takes a day off the notice once it is completed', () => {
      restrict({ mode: 'weekday_weekend' });
      start(10);
      start(11);
      const el = opened();

      appStore.dispatch({ type: SET_COMPLETE, payload: { date: key(10) } });
      el.onStoreUpdate();

      const lines = [...notice(el).querySelectorAll('p')].map((p) => p.textContent);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain('Wednesday 11 March');
    });

    it('goes when dismissed, and stays away on later updates', () => {
      restrict({ mode: 'weekday_weekend' });
      start(10);
      const el = opened();

      el.onClick({ target: el.querySelector('[data-dismiss-deadline]') });
      el.onStoreUpdate();

      expect(notice(el).hidden).toBe(true);
    });

    it('does not take focus', () => {
      restrict({ mode: 'weekday_weekend' });
      start(10);
      const before = document.activeElement;

      opened();

      expect(document.activeElement).toBe(before);
    });

    // #309: a day started while the diary is open is told its deadline when its
    // first Entry is saved
    describe('when the first Entry of a day is saved', () => {
      const line = (el) => el.querySelector('#deadline-line');
      const started =
        'You have started Wednesday 11 March. Complete it by 04:00 on Saturday 14 March, or it will be deleted.';

      it('says the deadline aloud and in the notice, without taking focus', () => {
        restrict({ mode: 'weekday_weekend' });
        const el = opened();
        const before = document.activeElement;

        start(11);
        el.onStoreUpdate();

        expect(said()).toContain(started);
        expect(notice(el).hidden).toBe(false);
        expect(notice(el).textContent).toContain(started);
        expect(document.activeElement).toBe(before);
      });

      it('says nothing more for a second Entry on the same day', () => {
        restrict({ mode: 'weekday_weekend' });
        const el = opened();
        start(11);
        el.onStoreUpdate();
        document.querySelector('.announcer').textContent = '';

        appStore.dispatch({
          type: ADD_ENTRY,
          payload: {
            date: key(11),
            dimensionIndex: 0,
            id: 1,
            startOffsetMins: 10,
            endOffsetMins: 20,
            activity: 'y',
          },
        });
        el.onStoreUpdate();

        expect(said()).toBe('');
      });

      it('brings the notice back if it had been dismissed, for a day started since', () => {
        restrict({ mode: 'weekday_weekend' });
        start(10);
        const el = opened();
        el.onClick({ target: el.querySelector('[data-dismiss-deadline]') });
        expect(notice(el).hidden).toBe(true);

        start(11);
        el.onStoreUpdate();

        expect(notice(el).hidden).toBe(false);
        expect(notice(el).textContent).toContain(started);
      });

      it('says nothing under fixed, any or no restriction', () => {
        restrict({ mode: 'fixed', fixed_days: [key(10), key(11)] });
        const el = opened();

        start(11);
        el.onStoreUpdate();

        expect(said()).toBe('');
        expect(notice(el).hidden).toBe(true);
      });

      it('keeps one line above the timelines for the day showing, which dismissing cannot remove', () => {
        restrict({ mode: 'weekday_weekend' });
        appStore.dispatch({ type: SWITCH_DATE, payload: key(11) });
        const el = opened();
        expect(line(el).hidden).toBe(true);

        start(11);
        el.onStoreUpdate();
        el.onClick({ target: el.querySelector('[data-dismiss-deadline]') });

        expect(notice(el).hidden).toBe(true);
        expect(line(el).hidden).toBe(false);
        expect(line(el).textContent).toBe('Complete this day by 04:00 on Saturday 14 March');
      });

      it('shows that line for the day showing only, and not once the day is complete', () => {
        restrict({ mode: 'weekday_weekend' });
        start(10);
        start(11);
        appStore.dispatch({ type: SWITCH_DATE, payload: key(10) });
        const el = opened();
        expect(line(el).textContent).toBe('Complete this day by 04:00 on Friday 13 March');

        appStore.dispatch({ type: SWITCH_DATE, payload: key(11) });
        el.onStoreUpdate();
        expect(line(el).textContent).toBe('Complete this day by 04:00 on Saturday 14 March');

        appStore.dispatch({ type: SET_COMPLETE, payload: { date: key(11) } });
        el.onStoreUpdate();
        expect(line(el).hidden).toBe(true);
      });

      it('shows no line for a day with nothing in it', () => {
        restrict({ mode: 'weekday_weekend' });
        appStore.dispatch({ type: SWITCH_DATE, payload: key(11) });

        const el = opened();

        expect(line(el).hidden).toBe(true);
      });
    });

    it('says it again for the next Respondent, when the login dialog has been up between', () => {
      restrict({ mode: 'weekday_weekend' });
      start(10);
      const el = opened();
      el.accounts = { enabled: true, backendUrl: 'x' };
      el.loginDialogActions = { open: vi.fn(), close: vi.fn() };
      el.isLoginRequired = () => true;
      el.onStoreUpdate();
      document.querySelector('.announcer').textContent = '';

      el.isLoginRequired = () => false;
      el.onStoreUpdate();

      expect(said()).toContain('Tuesday 10 March will be deleted');
    });
  });

  // #310, epic #294: when there is no day to fill in, the page says why
  describe('when there is no day to fill in', () => {
    const realGlobals = globalThis.GLOBALS;
    const key = (day) => `2026-03-${String(day).padStart(2, '0')}`;
    const DAYS = [9, 10, 11, 13, 14, 15];

    function restrict(restriction) {
      globalThis.GLOBALS = {
        DATA: {
          ...realGlobals.DATA,
          general: { ...realGlobals.DATA.general, day_restriction: restriction },
        },
      };
    }

    function completeDays(...days) {
      days.forEach((day) => {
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
    }

    function rendered() {
      const el = document.createElement('el-dynamic-timeline');
      el.render();
      el.renderStack();
      return el;
    }

    const message = (el) => el.querySelector('#restriction-message');
    const said = () => document.querySelector('.announcer')?.textContent ?? '';

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 2, 15, 12, 0)); // Sunday 15 March
      document.body.innerHTML = '';
    });

    afterEach(() => {
      globalThis.GLOBALS = realGlobals;
      vi.useRealTimers();
      DAYS.forEach((day) => appStore.dispatch({ type: CLEAR_DIARY, payload: { date: key(day) } }));
    });

    it('says the study is finished once both days are complete, above the timelines', () => {
      restrict({ mode: 'weekday_weekend' });
      completeDays(13, 14);
      const el = rendered();

      el.syncRestrictionMessage();

      expect(message(el).hidden).toBe(false);
      expect(message(el).textContent).toBe(
        'You have completed both days. Thank you. You can still look at them.'
      );
      expect(message(el).parentElement.lastElementChild.localName).toBe('el-timeline-stack');
    });

    it('says it aloud once, and again only if it changes', () => {
      restrict({ mode: 'weekday_weekend' });
      completeDays(13, 14);
      const el = rendered();

      el.syncRestrictionMessage();
      expect(said()).toContain('You have completed both days.');
      document.querySelector('.announcer').textContent = '';
      el.syncRestrictionMessage();
      expect(said()).toBe('');
    });

    it('says when the next fixed day opens', () => {
      restrict({ mode: 'fixed', fixed_days: [key(20), key(25)] });
      const el = rendered();

      el.syncRestrictionMessage();

      expect(message(el).textContent).toBe(
        'There is nothing to fill in yet. Your next day opens on Friday 20 March.'
      );
    });

    it('says nothing when there is a day to fill in, and clears the message when one opens', () => {
      restrict({ mode: 'fixed', fixed_days: [key(20), key(25)] });
      const el = rendered();
      el.syncRestrictionMessage();
      expect(message(el).hidden).toBe(false);

      vi.setSystemTime(new Date(2026, 2, 20, 12, 0));
      el.syncRestrictionMessage();

      expect(message(el).hidden).toBe(true);
      expect(message(el).textContent).toBe('');
    });

    it.each([
      ['any', { mode: 'any' }],
      ['no restriction', undefined],
    ])('says nothing under %s', (_name, restriction) => {
      restrict(restriction);
      const el = rendered();

      el.syncRestrictionMessage();

      expect(message(el).hidden).toBe(true);
    });
  });

  // #554: under a restriction that limits the days, the date dialog opens by
  // itself once each time the diary opens, after onboarding
  describe('the day choice on opening', () => {
    const realGlobals = globalThis.GLOBALS;
    const NOW = new Date(2026, 2, 11, 12, 0); // Wednesday 11 March 2026, noon

    function restrict(restriction) {
      globalThis.GLOBALS = {
        DATA: {
          ...realGlobals.DATA,
          general: { ...realGlobals.DATA.general, day_restriction: restriction },
        },
      };
    }

    // a fresh page load: a new element, which has not offered the day choice yet
    function opened() {
      const el = document.createElement('el-dynamic-timeline');
      el.onboardingDialogActions = { open: vi.fn(), close: vi.fn() };
      el.dateDialogActions = { open: vi.fn(), close: vi.fn() };
      el.resetDialogActions = { open: vi.fn(), close: vi.fn() };
      el.shortcutsDialogActions = { open: vi.fn(), close: vi.fn() };
      el.stackContainer = document.createElement('div');
      return el;
    }

    const panel = () => appStore.getState().uipanel;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
      document.body.innerHTML = '';
    });

    afterEach(() => {
      globalThis.GLOBALS = realGlobals;
      vi.useRealTimers();
    });

    it.each([
      ['weekday_weekend', { mode: 'weekday_weekend' }],
      ['fixed', { mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-14'] }],
    ])(
      'opens the date dialog at once for a returning Respondent under %s',
      (_name, restriction) => {
        restrict(restriction);
        appStore.dispatch({ type: DISMISS_ONBOARDING });
        const el = opened();

        el.onStoreUpdate();

        expect(panel()).toBe('date');
        expect(el.dateDialogActions.open).toHaveBeenCalled();
      }
    );

    it('waits for onboarding, then opens it when onboarding is dismissed', () => {
      restrict({ mode: 'weekday_weekend' });
      appStore.dispatch({ type: RESET_ONBOARDING });
      const el = opened();

      el.onStoreUpdate();
      expect(panel()).toBeUndefined();
      expect(el.onboardingDialogActions.open).toHaveBeenCalled();

      appStore.dispatch({ type: DISMISS_ONBOARDING });
      el.onStoreUpdate();
      expect(panel()).toBe('date');
      expect(el.dateDialogActions.open).toHaveBeenCalled();
    });

    it('does not open it again in the same page load, even after onboarding is shown and dismissed again', () => {
      restrict({ mode: 'weekday_weekend' });
      appStore.dispatch({ type: DISMISS_ONBOARDING });
      const el = opened();
      el.onStoreUpdate();
      appStore.dispatch({ type: HIDE_PANEL });
      el.onStoreUpdate();
      expect(panel()).toBeUndefined();

      appStore.dispatch({ type: RESET_ONBOARDING });
      el.onStoreUpdate();
      appStore.dispatch({ type: DISMISS_ONBOARDING });
      el.onStoreUpdate();

      expect(panel()).toBeUndefined();
    });

    it('opens it again on the next page load', () => {
      restrict({ mode: 'weekday_weekend' });
      appStore.dispatch({ type: DISMISS_ONBOARDING });
      opened().onStoreUpdate();
      appStore.dispatch({ type: HIDE_PANEL });

      opened().onStoreUpdate();

      expect(panel()).toBe('date');
    });

    it.each([
      ['any', { mode: 'any' }],
      ['no restriction', undefined],
    ])('does not open it under %s', (_name, restriction) => {
      restrict(restriction);
      appStore.dispatch({ type: DISMISS_ONBOARDING });
      const el = opened();

      el.onStoreUpdate();

      expect(panel()).toBeUndefined();
    });
  });
});
