import { TinyBase } from '../base';
import { HIDE_PANEL, SWITCH_DATE } from '../../store/actionTypes';
import {
  getCurrentDiaryDateKey,
  formatDateKeyAsDDMMYYYY,
  formatDateKeyAsLongDate,
} from '../../utils/time';
import { getDayStatus } from '../../utils/dayStatus';
import { isDateReachable, restrictedDays, restrictionOutcome } from '../../utils/navigation';
import { restrictionMessage } from '../../utils/restrictionMessage';
import { escapeHtml } from '../../utils/html';
import { DAY_STATE } from '../../utils/permittedDays';
import { daysToWarnAbout, deadlineParts } from '../../utils/deadlineWarning';
import { guardUnsavedEdits } from '../../utils/unsavedEdits';
import { t } from '../../i18n/i18n';
import './datePicker.css';

export class DatePicker extends TinyBase {
  store = super.getStore();
  currentDate;
  dateInput;

  constructor() {
    super();
    this.currentDate = this.store.getState().currentDate;
    this.registerCleanup(this.store.subscribe(() => this.update()));
  }

  connectedCallback() {
    super.connectedCallback();
  }

  assignEventHandlers() {
    this.dateInput = this.querySelector('[data-date-picker]');
    this.dateInput?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.switchDate(e.target.value);
    });
    this.querySelectorAll('[data-day]').forEach((button) =>
      button.addEventListener('click', () => this.switchDate(button.dataset.day))
    );
  }

  update() {
    const { currentDate } = this.store.getState();
    // a day's status changes as entries are made, so the list is redrawn as
    // well as when the day changes (unless a native date input is being used)
    const daysShown = this.daysMarkup();
    if (this.currentDate !== currentDate || this.daysShown !== daysShown) {
      this.currentDate = currentDate;
      this.render();
    }
  }

  // the days this diary has (any entered, plus today), newest last, each with
  // its status - a native date input cannot show that
  daysMarkup() {
    const restricted = restrictedDays(this.store);
    if (restricted !== null) {
      return this.restrictedDaysMarkup(restricted);
    }
    const { diaries } = this.store.getState();
    const today = getCurrentDiaryDateKey();
    const days = [...new Set([...Object.keys(diaries ?? {}), today, this.currentDate])]
      .filter((day) => day <= today)
      .sort();
    return days
      .map((day) => {
        const status = getDayStatus(diaries?.[day]);
        const label = t('datePicker.dayStatus', {
          date: formatDateKeyAsDDMMYYYY(day),
          status,
        });
        return `<li><button type="button" class="reset-to-div day-choice" data-day="${day}"${day === this.currentDate ? ' aria-current="date"' : ''}>${label}</button></li>`;
      })
      .join('');
  }

  // under a day restriction: exactly the days the study allows, each with its
  // status. A fixed day that has not arrived is listed, but as text saying when
  // it opens, not as a button
  restrictedDaysMarkup(days) {
    const { diaries } = this.store.getState();
    // a started day also says when it must be completed by (weekday_weekend)
    const deadlines = new Map(
      daysToWarnAbout(this.store).map((day) => [day.dateKey, day.deadline])
    );
    return days
      .map(({ dateKey, state }) => {
        const date = formatDateKeyAsDDMMYYYY(dateKey);
        if (state === DAY_STATE.UPCOMING) {
          const label = t('datePicker.dayUpcoming', {
            date,
            day: formatDateKeyAsLongDate(dateKey),
          });
          return `<li><span class="day-choice day-upcoming">${label}</span></li>`;
        }
        const status = getDayStatus(diaries?.[dateKey]);
        const label = deadlines.has(dateKey)
          ? t('datePicker.dayDeadline', { date, status, ...deadlineParts(deadlines.get(dateKey)) })
          : t('datePicker.dayStatus', { date, status });
        return `<li><button type="button" class="reset-to-div day-choice" data-day="${dateKey}"${dateKey === this.currentDate ? ' aria-current="date"' : ''}>${label}</button></li>`;
      })
      .join('');
  }

  // when no day can be filled in, the dialog says why rather than showing a list
  // with nothing to choose (#310)
  restrictionNote() {
    const message = restrictionMessage(restrictionOutcome(this.store));
    return message === '' ? '' : `<p class="restriction-note">${escapeHtml(message)}</p>`;
  }

  switchDate(dateKey) {
    if (typeof dateKey !== 'string' || !dateKey) {
      console.error('Problem with date picker value');
      return;
    }

    if (!isDateReachable(this.store, dateKey)) {
      // the max attribute keeps the native picker UI from offering future
      // dates, but a typed/scripted value can still get through - reject
      // it and reset the input back to the last valid date. Under a day
      // restriction the same goes for any day the study does not allow
      console.error(
        restrictedDays(this.store) === null
          ? 'Cannot select a future date'
          : 'Cannot select a day the study does not allow'
      );
      this.render();
      return;
    }

    // unsaved edits go with the day, so the Respondent is asked first; if they
    // keep editing the picker goes back to the day still showing
    guardUnsavedEdits(
      { all: true },
      () => {
        this.store.dispatch({
          type: HIDE_PANEL,
        });

        this.store.dispatch({
          type: SWITCH_DATE,
          payload: dateKey,
        });
      },
      () => {
        if (this.dateInput) this.dateInput.value = this.currentDate;
      }
    );
  }

  render() {
    this.daysShown = this.daysMarkup();
    // a native date input cannot offer just a set of days, so under a day
    // restriction the list below is the only way to choose
    const dateInput =
      restrictedDays(this.store) === null
        ? `<div class="el-form-group width-adjust">
                <label class="el-label" for="date-picker">${t('datePicker.label')}</label>
                <input
                  type="date"
                  id="date-picker"
                  class="el-input"
                  data-date-picker
                  name="date-picker"
                  value="${this.currentDate}"
                  max="${getCurrentDiaryDateKey()}"
                />
            </div>`
        : '';
    const intro =
      restrictedDays(this.store) === null
        ? ''
        : `<p class="day-choice-intro">${t('datePicker.intro')}</p>`;
    this.innerHTML = `
            ${dateInput}
            ${intro}
            ${this.restrictionNote()}
            <ul class="day-choices" aria-label="${t('datePicker.daysLabel')}">${this.daysShown}</ul>
        `;
    this.assignEventHandlers();
  }
}

customElements.define('el-date-picker', DatePicker);
