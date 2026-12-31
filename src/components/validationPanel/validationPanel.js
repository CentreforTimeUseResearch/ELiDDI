import doneIconSource from '../../assets/icons/check-252.svg?raw';
import crossIconSource from '../../assets/icons/cross-252.svg?raw';

import '../dialogWidget/dialogWidget';

import { TinyBase } from '../base';
import { HIDE_PANEL, REMOVE_DIARIES, SET_COMPLETE, SHOW_PANEL } from '../../store/actionTypes';
import { DIARY_STATUS } from '../../store/diaryStatus';
import { canSubmit, validateDiary } from '../../validation/validateDiary';
import { getSubmitTarget, submitDiary } from '../../submission/submitDiary';
import { dayRestriction, studyConfig, diaryDays } from '../../config/appConfig';
import { chooseDestination } from '../../submission/redirect';
import { THANK_YOU_PANEL } from '../thankYou/thankYou';
import { appSession } from '../../auth/session';
import { dayKind, daysDiscardedByCompleting } from '../../utils/permittedDays';
import { formatDateKeyAsLongDate } from '../../utils/time';
import { t } from '../../i18n/i18n';
import { escapeHtml } from '../../utils/html';

import './validationPanel.css';

const PANEL_NAME = 'validation';

// what the Respondent is told when a submission fails
function describeFailure({ reason, status }) {
  switch (reason) {
    case 'unauthorized':
      return t('validationPanel.failure.unauthorized');
    case 'network':
      return t('validationPanel.failure.network');
    case 'http':
      return t('validationPanel.failure.http', { status });
    default:
      return t('validationPanel.failure.noDiary');
  }
}

// The right-hand panel listing the study's active Validation rules for the
// viewed day's Diary, each passed or failed. Opened by the help button in
// el-submission-status through the store's `uipanel` ('validation'); closed by
// the same button, Escape, its close button or a click outside.
//
// At the bottom is the "Diary complete" button, when the study has somewhere
// to submit to. It is disabled while a hard check fails; failing soft checks
// are listed in a confirm dialog first ("are you sure?"). A successful
// submission marks the Diary complete (and redirects, if the study has a
// primary_redirect_url); a failed one says so and leaves it in progress so the
// Respondent can try again.
//
// Under a weekday_weekend day restriction, completing a day also deletes the
// other days of its kind that were started but not finished. The Respondent is
// told which first, in a second dialog whose focus starts on Go back; nothing is
// deleted unless the submission succeeds (#305).
export class ValidationPanel extends TinyBase {
  // render() builds the shell once; the list is redrawn as the Diary changes
  static renderOnce = true;

  store = super.getStore();
  isOpen = false;
  confirmDialogActions;
  discardDialogActions;
  discardPending = []; // the days the dialog is asking about
  discardOnSubmit = []; // the days confirmed, to be deleted once the submission succeeds
  isConfirming = false;
  isSending = false;
  submitError; // { date, text } of the last failed submission
  renderedResults;

  connectedCallback() {
    super.connectedCallback();
    this.panel = this.querySelector('.validation-panel');
    this.list = this.querySelector('.validation-list');
    this.completeButton = this.querySelector('.validation-complete');
    this.completeHint = this.querySelector('.validation-complete-hint');
    this.submitStatus = this.querySelector('.validation-submit-status');
    this.softFailures = this.querySelector('.validation-soft-failures');

    // via listen(), not a raw addEventListener: renderOnce keeps this markup
    // across a disconnect/reconnect (a DOM move), so a listener bound here
    // every connect would stack - one move, two submits (#251). listen() is
    // torn down on disconnect, per the lifecycle rule in base.js.
    this.listen(this.querySelector('.validation-header [data-close]'), 'click', () =>
      this.requestClose()
    );
    this.listen(this.completeButton, 'click', () => this.onCompleteClick());
    this.listen(this.querySelector('el-dialog'), 'click', (event) => {
      if (event.target.closest('[data-confirm-submit]')) {
        this.confirmDialogActions.close();
        this.isConfirming = false;
        this.submit();
      }
    });
    this.listen(this.querySelector('#discard-dialog'), 'click', (event) => {
      if (event.target.closest('[data-confirm-discard]')) {
        this.discardDialogActions.close();
        this.isConfirming = false;
        this.discardOnSubmit = this.discardPending;
        this.discardPending = [];
        this.confirmSoftChecksThenSubmit(this.getResults());
      }
    });
    this.listen(document, 'keydown', (event) => {
      // Escape in the confirm dialog only cancels that dialog
      if (this.isOpen && !this.isConfirming && event.key === 'Escape') this.requestClose();
    });
    this.listen(document, 'click', (event) => {
      // the help button toggles the panel itself, so is not an "outside" click
      if (this.isOpen && !event.target.closest('.validation-panel, el-submission-status')) {
        this.requestClose();
      }
    });
    this.registerCleanup(this.store.subscribe(() => this.onStoreUpdate()));
    this.onStoreUpdate();
  }

  onStoreUpdate() {
    const { uipanel, onboarding } = this.store.getState();
    if (uipanel === PANEL_NAME && onboarding) {
      // the onboarding dialog is modal; do not leave the panel open behind it
      this.requestClose();
      return;
    }
    const shouldBeOpen = uipanel === PANEL_NAME;
    if (shouldBeOpen !== this.isOpen) {
      shouldBeOpen ? this.open() : this.close();
    }
    if (this.isOpen) {
      this.renderResults();
    }
  }

  requestClose() {
    this.store.dispatch({ type: HIDE_PANEL });
  }

  open() {
    this.isOpen = true;
    this.panel.classList.add('open');
    this.panel.removeAttribute('inert');
    this.renderResults();
    this.panel.focus();
  }

  close() {
    this.isOpen = false;
    // focus goes back to the help button, unless it already moved elsewhere
    // (e.g. into another panel that replaced this one)
    const focusWasHere = this.panel.contains(document.activeElement);
    this.panel.classList.remove('open');
    this.panel.setAttribute('inert', '');
    if (focusWasHere || document.activeElement === document.body) {
      document.querySelector('el-submission-status button')?.focus();
    }
  }

  // the viewed day's Diary, checked against the rules the study has on
  getResults() {
    const { diaries, currentDate } = this.store.getState();
    return validateDiary(diaries[currentDate], studyConfig());
  }

  renderResults() {
    const results = this.getResults();
    // the Diary changes on every Entry edit, the results rarely: leave the
    // markup alone unless they changed
    this.updateActions(results);
    const serialized = JSON.stringify(results);
    if (serialized === this.renderedResults) return;
    this.renderedResults = serialized;

    this.list.innerHTML =
      results.length === 0
        ? `<li class="validation-empty">${t('validationPanel.empty')}</li>`
        : results.map((result) => this.renderResult(result)).join('');
  }

  // the button is shown only when the study has a submit URL (the rules above
  // work either way), and is disabled while a hard check fails or a request
  // is in flight. Below it, what happened to the viewed day's submission.
  updateActions(results) {
    const { diaries, currentDate } = this.store.getState();
    const hasSubmitUrl = getSubmitTarget(studyConfig()) !== null;
    const blocked = !canSubmit(results);
    this.completeButton.hidden = !hasSubmitUrl;
    this.completeButton.disabled = blocked || this.isSending;
    this.completeButton.textContent = this.isSending
      ? t('validationPanel.sending')
      : t('validationPanel.complete');
    this.completeHint.hidden = !hasSubmitUrl || !blocked;

    const failed = this.submitError?.date === currentDate;
    const complete = diaries[currentDate]?.status === DIARY_STATUS.COMPLETE;
    const [text, state] = failed
      ? [this.submitError.text, 'error']
      : complete && hasSubmitUrl
        ? [t('validationPanel.submitted'), 'success']
        : ['', ''];
    // only touched when it changes, so a screen reader announces it once
    if (this.submitStatus.textContent !== text) {
      this.submitStatus.textContent = text;
      this.submitStatus.dataset.state = state;
    }
  }

  onCompleteClick() {
    const results = this.getResults();
    if (!canSubmit(results)) return;
    this.discardOnSubmit = [];
    const { diaries, currentDate } = this.store.getState();
    const discards = daysDiscardedByCompleting(dayRestriction(), diaries, currentDate);
    if (discards.length > 0) {
      this.askAboutDiscard(discards, currentDate);
      return;
    }
    this.confirmSoftChecksThenSubmit(results);
  }

  // names the days that completing this one would delete, and waits. Their
  // dates go in as text, not markup
  askAboutDiscard(dates, currentDate) {
    this.discardPending = dates;
    const kind = t(`dayKind.${dayKind(currentDate)}`);
    this.querySelector('.validation-discard-intro').textContent = t(
      'validationPanel.discard.intro',
      { kind }
    );
    const list = this.querySelector('.validation-discard-days');
    list.replaceChildren(
      ...dates.map((date) => {
        const item = document.createElement('li');
        item.textContent = formatDateKeyAsLongDate(date);
        return item;
      })
    );
    this.isConfirming = true;
    this.discardDialogActions.open();
  }

  confirmSoftChecksThenSubmit(results) {
    const failedSoft = results.filter((result) => result.level === 'soft' && !result.passed);
    if (failedSoft.length === 0) {
      this.submit();
      return;
    }
    this.softFailures.innerHTML = failedSoft
      .map(
        ({ title, message }) =>
          `<li><strong>${escapeHtml(title)}</strong> ${escapeHtml(message)}</li>`
      )
      .join('');
    this.isConfirming = true;
    this.confirmDialogActions.open();
  }

  async submit() {
    if (this.isSending) return;
    // the day being viewed can change while the request is out
    const { diaries, currentDate: date } = this.store.getState();
    const discard = this.discardOnSubmit;
    this.discardOnSubmit = [];
    this.isSending = true;
    this.submitError = undefined;
    this.updateActions(this.getResults());

    const result = await submitDiary({ diary: diaries[date], date, config: studyConfig() });

    this.isSending = false;
    if (result.ok) {
      this.store.dispatch({ type: SET_COMPLETE, payload: { date } });
      if (discard.length > 0) {
        // the days confirmed: gone from this device (the server keeps its copy)
        this.store.dispatch({ type: REMOVE_DIARIES, payload: { dates: discard } });
      }
      this.goAfterSubmit();
    } else {
      this.submitError = { date, text: describeFailure(result) };
    }
    this.updateActions(this.getResults());
  }

  // where the Respondent goes now the day is submitted (redirect_after_day, ADR 0013).
  // 'thank-you' shows the diary's own view (thankYou.js), which also closes this panel
  goAfterSubmit() {
    const destination = chooseDestination({
      general: studyConfig()?.general,
      token: appSession.getToken(),
      diaries: this.store.getState().diaries,
      total: diaryDays(),
      location: window.location,
    });
    if (destination.kind === 'redirect') {
      this.redirect(destination.url);
    } else if (destination.kind === 'thank-you') {
      this.store.dispatch({ type: SHOW_PANEL, payload: THANK_YOU_PANEL });
    }
  }

  redirect(url) {
    window.location.assign(url);
  }

  renderResult({ title, level, passed, message }) {
    const advice =
      level === 'soft'
        ? ` <span class="validation-advice">${t('validationPanel.advice')}</span>`
        : '';
    return `<li class="validation-result ${passed ? 'passed' : 'failed'}">
        <span class="validation-icon" aria-hidden="true">${passed ? doneIconSource : crossIconSource}</span>
        <span class="validation-text">
          <span class="validation-title">${escapeHtml(title)}${advice}
            <span class="sr-only">${passed ? t('validationPanel.passed') : t('validationPanel.failed')}</span></span>
          ${passed ? '' : `<span class="validation-message">${escapeHtml(message)}</span>`}
        </span>
      </li>`;
  }

  render() {
    this.innerHTML = `
      <section id="validation-panel" class="validation-panel" aria-labelledby="validation-panel-title" tabindex="-1" inert>
        <header class="validation-header">
          <h2 id="validation-panel-title">${t('validationPanel.title')}</h2>
          <button type="button" class="reset-to-div" data-close aria-label="${t('validationPanel.close')}">&times;</button>
        </header>
        <ul class="validation-list"></ul>
        <div class="validation-actions">
          <p class="validation-complete-hint" id="validation-complete-hint" hidden>
            ${t('validationPanel.hint')}
          </p>
          <p class="validation-submit-status" role="status"></p>
          <button type="button" class="validation-complete" aria-describedby="validation-complete-hint" hidden>
            ${t('validationPanel.complete')}
          </button>
        </div>
        <el-dialog ${this.setProps({
          registerDialogActions: (actions) => {
            this.confirmDialogActions = actions;
          },
          content: `<h4>${t('validationPanel.confirm.title')}</h4>
            <p>${t('validationPanel.confirm.intro')}</p>
            <ul class="validation-soft-failures"></ul>
            <button type="button" class="validation-confirm" data-confirm-submit>${t('validationPanel.confirm.submitAnyway')}</button>`,
          label: t('validationPanel.confirm.title'),
          closeLabel: t('validationPanel.confirm.goBack'),
          onRequestClose: () => {
            this.isConfirming = false;
            this.confirmDialogActions.close();
          },
        })}></el-dialog>
        <el-dialog id="discard-dialog" ${this.setProps({
          registerDialogActions: (actions) => {
            this.discardDialogActions = actions;
          },
          content: `<h4>${t('validationPanel.discard.title')}</h4>
            <p class="validation-discard-intro"></p>
            <ul class="validation-discard-days"></ul>
            <button type="button" class="validation-confirm" data-confirm-discard>${t('validationPanel.discard.confirm')}</button>`,
          label: t('validationPanel.discard.title'),
          closeLabel: t('validationPanel.discard.goBack'),
          autofocusClose: true,
          onRequestClose: () => {
            this.isConfirming = false;
            this.discardPending = [];
            this.discardDialogActions.close();
          },
        })}></el-dialog>
      </section>`;
  }
}

customElements.define('el-validation-panel', ValidationPanel);
