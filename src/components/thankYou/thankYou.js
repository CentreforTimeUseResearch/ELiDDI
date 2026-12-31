import { TinyBase } from '../base';
import { HIDE_PANEL } from '../../store/actionTypes';
import { accounts, diaryDays } from '../../config/appConfig';
import { daysRemaining, daysShown } from '../../utils/completedDays';
import { requestLogout } from '../../sync/appSync';
import { announce } from '../../utils/announce';
import { t } from '../../i18n/i18n';
import './thankYou.css';

// the store's `uipanel` value that shows this view (dispatched by the validation panel after
// a submission when the study's redirect_after_day says so)
export const THANK_YOU_PANEL = 'thank-you';

// The diary's own thank-you view (docs/design/flows/submit-redirect.md, ADR 0013): shown
// once, straight after a day is submitted, in place of the timelines. It says how many of
// the study's days are done and, while some remain, offers the way back. It keeps no state
// of its own: `uipanel` is not saved, so a reload shows the diary.
export class ThankYou extends TinyBase {
  static renderOnce = true;

  store = super.getStore();
  wasOpen = false;

  connectedCallback() {
    super.connectedCallback();
    this.registerCleanup(this.store.subscribe(() => this.update()));
    this.update();
  }

  update() {
    const open = this.store.getState().uipanel === THANK_YOU_PANEL;
    this.hidden = !open;
    if (open && !this.wasOpen) {
      this.show();
    }
    this.wasOpen = open;
  }

  show() {
    const { diaries } = this.store.getState();
    const total = diaryDays();
    const done = daysShown(diaries, total);
    const remaining = daysRemaining(diaries, total);

    const status =
      remaining === 0
        ? total === 1
          ? t('thankYou.all.one')
          : t('thankYou.all.other', { total })
        : t('thankYou.progress', { done, total });
    const left =
      remaining === 0
        ? ''
        : remaining === 1
          ? t('thankYou.remaining.one')
          : t('thankYou.remaining.other', { count: remaining });

    this.querySelector('[data-thank-you-status]').textContent = status;
    this.querySelector('[data-thank-you-left]').textContent = left;

    const back = this.querySelector('[data-thank-you-back]');
    back.hidden = remaining === 0;
    // with accounts, a Respondent who has finished can leave; nothing else is left to do
    this.querySelector('[data-thank-you-logout]').hidden = !(remaining === 0 && accounts().enabled);

    announce(`${t('thankYou.title')}. ${status} ${left}`.trim());
    this.querySelector('[data-thank-you-title]').focus();
  }

  backToDiary() {
    this.store.dispatch({ type: HIDE_PANEL });
    // the nav bar is showing again: focus goes back to where the Respondent was
    document.querySelector('.change-date-button')?.focus();
  }

  render() {
    this.hidden = true;
    this.setAttribute('role', 'region');
    this.setAttribute('aria-labelledby', 'thank-you-title');
    this.innerHTML = `
      <h2 id="thank-you-title" tabindex="-1" data-thank-you-title>${t('thankYou.title')}</h2>
      <p class="thank-you-status" data-thank-you-status></p>
      <p class="thank-you-left" data-thank-you-left></p>
      <div class="thank-you-buttons">
        <button type="button" class="thank-you-primary" data-thank-you-back>${t('thankYou.back')}</button>
        <button type="button" class="thank-you-secondary" data-thank-you-logout hidden>${t('thankYou.logout')}</button>
      </div>
    `;
    this.querySelector('[data-thank-you-back]').addEventListener('click', () => this.backToDiary());
    this.querySelector('[data-thank-you-logout]').addEventListener('click', () => requestLogout());
  }
}

customElements.define('el-thank-you', ThankYou);
