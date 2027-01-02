import '../detailsPanel/detailsPanel';
import '../navbar/navbar';
import '../dialogWidget/dialogWidget';
import '../timelineStack/timelineStack';
import '../horizontalTimelineStack/horizontalTimelineStack';
import '../onboarding/onboarding';
import '../datePicker/datePicker';
import '../keyboardHelp/keyboardHelp';
import '../validationPanel/validationPanel';
import '../thankYou/thankYou';
import '../login/login';
import '../syncNotice/syncNotice';

import { TinyBase } from '../base';
import {
  CLEAR_DIARY,
  DISMISS_ONBOARDING,
  HIDE_PANEL,
  SET_DESKTOP_LAYOUT,
  SHOW_PANEL,
} from '../../store/actionTypes';
import { watchDesktopBreakpoint } from '../../utils/breakpoint';
import { keepOnReachableDay, restrictionOutcome } from '../../utils/navigation';
import { restrictionMessage } from '../../utils/restrictionMessage';
import { onHalfMinuteTick } from '../../utils/nowTicker';
import { keepExpiryCurrent } from '../../utils/expiry';
import {
  daysToWarnAbout,
  deadlineLine,
  deadlineMessage,
  startedMessage,
} from '../../utils/deadlineWarning';
import { escapeHtml } from '../../utils/html';
import { isDiaryViewOnly } from '../../utils/viewOnly';
import { announce } from '../../utils/announce';
import { accounts as serverAccounts, dayRestriction, questionnaire } from '../../config/appConfig';
import { shouldOfferDayChoice } from '../../utils/permittedDays';
import '../questionnaireGate/questionnaireGate';
import '../../questionnaire/appGate';
import { appGateStatus, BLOCKS_DIARY as GATE_BLOCKS } from '../../questionnaire/gate';
import { appSession } from '../../auth/session';
import { THANK_YOU_PANEL } from '../thankYou/thankYou';
import { appSyncStatus, BLOCKS_DIARY } from '../../sync/syncStatus';
import { t } from '../../i18n/i18n';

import './dynamicTimelineUI.css';

export class DynamicTimelineUI extends TinyBase {
  store = super.getStore();
  onboardingDialogActions;
  dateDialogActions;
  shortcutsDialogActions;
  resetDialogActions;
  loginDialogActions;
  accounts = serverAccounts();
  questionnaireDialogActions;
  hasQuestionnaire = questionnaire() !== null;
  stackContainer;
  isDesktopLayout;
  // the deadline notice (#308, #309): the days it names, each with why - 'open'
  // (started before the diary opened) or 'started' (its first Entry was saved
  // just now) - and which days were started when it last looked
  lastRestrictionMessage = ''; // what the page last said about there being no day to fill in
  warnedOnOpen = false;
  dayChoiceOffered = false; // the date dialog has been opened for this open of the diary (#554)
  deadlineNotices = new Map();
  startedDays = new Set();
  deadlineDismissed = false;

  constructor() {
    super();
  }

  connectedCallback() {
    super.connectedCallback();
    this.registerCleanup(this.store.subscribe(this.onStoreUpdate.bind(this)));
    // under a weekday_weekend restriction an incomplete day past its deadline is
    // deleted from this device, now and as the clock passes it; then, under any
    // day restriction, never stay on a day that cannot be opened
    this.registerCleanup(keepExpiryCurrent(this.store));
    this.registerCleanup(keepOnReachableDay(this.store));
    // a fixed day arrives, or a window moves on, with no change to the store
    this.registerCleanup(onHalfMinuteTick(() => this.syncRestrictionMessage()));
    this.registerCleanup(
      watchDesktopBreakpoint((matches) =>
        this.store.dispatch({ type: SET_DESKTOP_LAYOUT, payload: matches })
      )
    );
    if (this.accounts.enabled) {
      this.registerCleanup(appSession.subscribe(() => this.onStoreUpdate()));
      this.registerCleanup(appSyncStatus.subscribe(() => this.onStoreUpdate()));
      this.registerCleanup(appGateStatus.subscribe(() => this.onStoreUpdate()));
      // a tablet left asleep can wake after its login has run out
      this.listen(document, 'visibilitychange', () => appSession.check());
    }
    // the dismiss button of the deadline notice, which renderStack() remakes
    this.listen(this, 'click', (event) => this.onClick(event));
    this.onStoreUpdate();
  }

  // With server accounts on, nobody sees the diary (or its onboarding) until
  // they have logged in: on a shared device what is behind the dialog would be
  // somebody else's. The dialog also stays up while their own diary is being
  // fetched from the server (or cannot be used), so a Respondent never sees an
  // empty diary that is about to be replaced.
  isLoginRequired() {
    return (
      this.accounts.enabled && (appSession.get() === null || BLOCKS_DIARY.has(appSyncStatus.get()))
    );
  }

  // A Respondent who is logged in but has not submitted the study's
  // questionnaire sees only the questionnaire dialog (ADR 0012)
  isQuestionnaireBlocking() {
    return (
      this.hasQuestionnaire && appSession.get() !== null && GATE_BLOCKS.has(appGateStatus.get())
    );
  }

  onStoreUpdate() {
    const questionnaireBlocking = this.isQuestionnaireBlocking();
    const loginRequired = this.isLoginRequired() || questionnaireBlocking;
    // "when the diary opens": the first time it can be seen, which with server
    // accounts is when the Respondent's own diary has arrived after login
    if (loginRequired) {
      this.warnedOnOpen = false;
      this.dayChoiceOffered = false;
      this.deadlineNotices.clear();
      this.startedDays.clear();
    } else if (!this.warnedOnOpen) {
      this.warnedOnOpen = true;
      this.showDeadlineWarnings();
    } else {
      this.noteNewlyStartedDays();
    }
    this.offerDayChoice(loginRequired);
    const { onboarding, uipanel, isDesktopLayout } = this.store.getState();
    this.toggleAttribute('data-login-required', loginRequired);
    // after a submitted day the thank-you view stands in for the timelines (see thankYou.js)
    this.toggleAttribute('data-thank-you', uipanel === THANK_YOU_PANEL);
    if (this.accounts.enabled) {
      if (loginRequired && !questionnaireBlocking) {
        this.loginDialogActions?.open();
      } else {
        this.loginDialogActions?.close();
      }
      if (questionnaireBlocking) {
        this.questionnaireDialogActions?.open();
      } else {
        this.questionnaireDialogActions?.close();
      }
    }

    if (onboarding && !loginRequired) {
      this.onboardingDialogActions.open();
    } else {
      this.onboardingDialogActions.close();
    }

    if (uipanel === 'date') {
      this.dateDialogActions.open();
    } else {
      this.dateDialogActions.close();
    }

    if (uipanel === 'shortcuts') {
      this.shortcutsDialogActions.open();
    } else {
      this.shortcutsDialogActions.close();
    }

    if (uipanel === 'reset') {
      this.resetDialogActions.open();
    } else {
      this.resetDialogActions.close();
    }

    // only swap (and so only tear down/rebuild) the stack on an actual
    // breakpoint crossing, never on an unrelated store update (e.g. adding
    // an entry anywhere in the app) - mirrors the dateChanged-style guard
    // Timeline.updateState uses for its own conditional re-render
    if (isDesktopLayout !== this.isDesktopLayout) {
      this.isDesktopLayout = isDesktopLayout;
      this.renderStack();
    }
    this.syncViewOnlyNote();
    this.syncDeadlineNotice();
    this.syncDeadlineLine();
    this.syncRestrictionMessage();
  }

  // Under a day restriction that limits the days, the date dialog opens by
  // itself once each time the diary opens, after login, the questionnaire gate
  // and onboarding, so the Respondent sees which days they may fill in before
  // they start (#554; docs/design/flows/navigate.md). Closing it does not bring
  // it back; only the next open does
  offerDayChoice(loginRequired) {
    if (loginRequired || this.dayChoiceOffered || this.store.getState().onboarding) {
      return;
    }
    this.dayChoiceOffered = true;
    if (shouldOfferDayChoice(dayRestriction())) {
      this.store.dispatch({ type: SHOW_PANEL, payload: 'date' });
    }
  }

  onClick(event) {
    if (event.target.closest?.('[data-dismiss-deadline]')) {
      this.deadlineDismissed = true;
      this.syncDeadlineNotice();
    }
  }

  // On opening, says which started days will be deleted at their deadline
  // unless completed (utils/deadlineWarning.js): aloud, politely, and in the
  // notice above the timelines until it is dismissed. Nothing moves focus
  showDeadlineWarnings() {
    const days = daysToWarnAbout(this.store);
    this.deadlineNotices = new Map(days.map(({ dateKey }) => [dateKey, 'open']));
    this.startedDays = new Set(days.map(({ dateKey }) => dateKey));
    this.deadlineDismissed = false;
    if (days.length > 0) {
      announce(days.map(({ dateKey, deadline }) => deadlineMessage(dateKey, deadline)).join(' '));
    }
  }

  // A day that has just been started (its first Entry saved) is told the
  // deadline then: aloud, and in the notice, which comes back if it had been
  // dismissed. Never moves focus or blocks the next Entry (#309)
  noteNewlyStartedDays() {
    const days = daysToWarnAbout(this.store);
    const fresh = days.filter(({ dateKey }) => !this.startedDays.has(dateKey));
    this.startedDays = new Set(days.map(({ dateKey }) => dateKey));
    if (fresh.length === 0) {
      return;
    }
    fresh.forEach(({ dateKey }) => this.deadlineNotices.set(dateKey, 'started'));
    this.deadlineDismissed = false;
    announce(fresh.map(({ dateKey, deadline }) => startedMessage(dateKey, deadline)).join(' '));
  }

  // The line above the timelines for the day showing: when it must be completed
  // by. Always there for a started day (the notice can be dismissed, this
  // cannot), one line, so it costs little room on a small screen
  syncDeadlineLine() {
    const line = this.querySelector('#deadline-line');
    if (!line) {
      return;
    }
    const { currentDate } = this.store.getState();
    const day = daysToWarnAbout(this.store).find(({ dateKey }) => dateKey === currentDate);
    line.hidden = !day;
    line.textContent = day ? deadlineLine(day.deadline) : '';
  }

  // the notice above the timelines: the days it named that are still
  // incomplete and still there (a day completed or deleted since is no longer
  // at risk, so it goes from the notice)
  syncDeadlineNotice() {
    const notice = this.querySelector('#deadline-notice');
    if (!notice) {
      return;
    }
    const days = this.deadlineDismissed
      ? []
      : daysToWarnAbout(this.store).filter(({ dateKey }) => this.deadlineNotices.has(dateKey));
    notice.hidden = days.length === 0;
    notice.innerHTML =
      days.length === 0
        ? ''
        : `${days
            .map(({ dateKey, deadline }) => {
              const message =
                this.deadlineNotices.get(dateKey) === 'started' ? startedMessage : deadlineMessage;
              return `<p>${escapeHtml(message(dateKey, deadline))}</p>`;
            })
            .join('')}
           <button type="button" class="reset-to-div deadline-dismiss" data-dismiss-deadline>${escapeHtml(t('deadline.dismiss'))}</button>`;
  }

  // When no day can be filled in (both days complete, a fixed day not here yet,
  // the cut-off passed ...) the page says why, above the timelines, and says it
  // aloud once when it changes (#310)
  syncRestrictionMessage() {
    const note = this.querySelector('#restriction-message');
    if (!note) {
      return;
    }
    const message = restrictionMessage(restrictionOutcome(this.store));
    note.hidden = message === '';
    note.textContent = message;
    if (message !== '' && message !== this.lastRestrictionMessage) {
      announce(message);
    }
    this.lastRestrictionMessage = message;
  }

  // A completed Diary under a weekday_weekend day restriction is view-only
  // (utils/viewOnly.js). Said in words above the timelines, not only by the
  // controls being inert. The note is part of what renderStack() mounts, so it
  // is looked for each time rather than kept
  syncViewOnlyNote() {
    const note = this.querySelector('#view-only-note');
    if (!note) {
      return;
    }
    const { diaries, currentDate } = this.store.getState();
    const viewOnly = isDiaryViewOnly(diaries?.[currentDate]);
    note.hidden = !viewOnly;
    note.textContent = viewOnly ? t('timeline.viewOnly') : '';
  }

  // the Respondent confirmed the Navbar's Reset: empty the viewed day's Diary
  clearCurrentDiary() {
    const { diaries, currentDate } = this.store.getState();
    if (isDiaryViewOnly(diaries?.[currentDate])) {
      // the store would refuse it; say so rather than close the dialog as if it had worked
      this.store.dispatch({ type: HIDE_PANEL });
      announce(t('resetDialog.viewOnly'));
      return;
    }
    this.store.dispatch({
      type: CLEAR_DIARY,
      payload: { date: this.store.getState().currentDate },
    });
    this.store.dispatch({ type: HIDE_PANEL });
  }

  // swaps the single mounted stack component in #stack-container - never
  // touches the rest of the tree (el-nav-bar, the dialogs), unlike
  // re-running the whole render() would
  renderStack() {
    const note =
      '<p id="restriction-message" class="view-only-note" hidden></p>' +
      '<p id="view-only-note" class="view-only-note" role="status" hidden></p>' +
      '<div id="deadline-notice" class="deadline-notice" hidden></div>' +
      '<p id="deadline-line" class="deadline-line" hidden></p>';
    this.stackContainer.innerHTML =
      note +
      (this.isDesktopLayout
        ? '<el-horizontal-timeline-stack></el-horizontal-timeline-stack>'
        : '<el-timeline-stack></el-timeline-stack>');
  }

  // only present when the study turns on server accounts; the Respondent cannot
  // dismiss it, they have to log in
  renderLoginDialog() {
    if (!this.accounts.enabled) {
      return '';
    }
    return `<el-dialog id="login-dialog" ${this.setProps({
      registerDialogActions: (actions) => {
        this.loginDialogActions = actions;
      },
      content: '<el-login></el-login>',
      label: t('login.title'),
      dismissible: false,
    })}></el-dialog>`;
  }

  // only present when the study has a questionnaire; like the login dialog
  // the Respondent cannot dismiss it
  renderQuestionnaireDialog() {
    if (!this.hasQuestionnaire) {
      return '';
    }
    return `<el-dialog id="questionnaire-dialog" ${this.setProps({
      registerDialogActions: (actions) => {
        this.questionnaireDialogActions = actions;
      },
      content: '<el-questionnaire-gate></el-questionnaire-gate>',
      label: t('questionnaire.gate.title'),
      dismissible: false,
    })}></el-dialog>`;
  }

  render() {
    // this component is a work in progress
    const onboardingMarkup = `<el-onboarding ${this.setProps({
      moveSpotlight: (x, y, size) => this.onboardingDialogActions.moveSpotlight(x, y, size),
      moveModalTop: (y) => this.onboardingDialogActions.moveModalTop(y),
    })}></el-onboarding>`;

    this.innerHTML = `
            <h1 class="diary-heading sr-only">${t('diary.heading')}</h1>
            <el-nav-bar></el-nav-bar>
            ${this.accounts.enabled ? '<el-sync-notice></el-sync-notice>' : ''}
            <div id="stack-container"></div>
            <el-validation-panel></el-validation-panel>
            <el-thank-you></el-thank-you>
            <el-dialog id="dialog" ${this.setProps({
              registerDialogActions: (actions) => {
                this.onboardingDialogActions = actions;
              },
              content: onboardingMarkup,
              label: t('onboarding.dialogLabel'),
              closeLabel: t('dialog.skip'),
              onRequestClose: () => this.store.dispatch({ type: DISMISS_ONBOARDING }),
            })}></el-dialog>
            <el-dialog id="date-dialog" ${this.setProps({
              registerDialogActions: (actions) => {
                this.dateDialogActions = actions;
              },
              content: '<el-date-picker></el-date-picker>',
              label: t('datePicker.dialogLabel'),
              onRequestClose: () => this.store.dispatch({ type: HIDE_PANEL }),
            })}></el-dialog>
            <el-dialog id="shortcuts-dialog" ${this.setProps({
              registerDialogActions: (actions) => {
                this.shortcutsDialogActions = actions;
              },
              content: '<el-keyboard-help></el-keyboard-help>',
              label: t('keyboardHelp.title'),
              onRequestClose: () => this.store.dispatch({ type: HIDE_PANEL }),
            })}></el-dialog>
            ${this.renderLoginDialog()}
            ${this.renderQuestionnaireDialog()}
            <el-dialog id="reset-dialog" ${this.setProps({
              registerDialogActions: (actions) => {
                this.resetDialogActions = actions;
              },
              content: `<p>${t('resetDialog.message')}</p>
                <button type="button" data-confirm-reset>${t('resetDialog.confirm')}</button>`,
              label: t('resetDialog.label'),
              closeLabel: t('dialog.cancel'),
              onRequestClose: () => this.store.dispatch({ type: HIDE_PANEL }),
            })}></el-dialog>
            `;
    this.querySelector('#reset-dialog').addEventListener('click', (event) => {
      if (event.target.closest('[data-confirm-reset]')) {
        this.clearCurrentDiary();
      }
    });
    this.stackContainer = this.querySelector('#stack-container');
  }
}

customElements.define('el-dynamic-timeline', DynamicTimelineUI);
