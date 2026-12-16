import { TinyBase } from '../base';
import { appSession } from '../../auth/session';
import { requestLogout } from '../../sync/appSync';
import { questionnaire } from '../../config/appConfig';
import { appGateStatus, GATE, questionnaireLink } from '../../questionnaire/gate';
import { t } from '../../i18n/i18n';
import './questionnaireGate.css';

// What each blocking state says and offers (docs/design/flows/questionnaire-gate.md).
// Catalogue keys, not strings (ADR 0008): t() runs at use time.
const STATES = {
  [GATE.CHECKING]: { text: 'questionnaire.gate.checking', button: null },
  [GATE.CHECK_FAILED]: {
    text: 'questionnaire.gate.checkFailed',
    button: { action: 'retry', label: 'questionnaire.gate.retry' },
  },
  [GATE.NOT_STARTED]: {
    text: 'questionnaire.gate.required',
    button: { action: 'open', label: 'questionnaire.gate.start' },
  },
  [GATE.IN_PROGRESS]: {
    text: 'questionnaire.gate.required',
    button: { action: 'open', label: 'questionnaire.gate.continue' },
  },
  [GATE.INELIGIBLE]: { text: 'questionnaire.gate.ineligible', button: null },
};

// The content of the dialog DynamicTimelineUI opens while the Respondent has
// not yet submitted the study's questionnaire. It reads appGateStatus only.
export class QuestionnaireGate extends TinyBase {
  static renderOnce = true;

  text;
  buttons;

  connectedCallback() {
    super.connectedCallback();
    this.registerCleanup(appGateStatus.subscribe(() => this.showState()));
    this.showState();
  }

  showState() {
    const state = STATES[appGateStatus.get()];
    if (!state) {
      return;
    }
    this.text.textContent = t(state.text);
    const main = state.button
      ? `<button type="button" class="qgate-primary" data-gate="${state.button.action}">${t(state.button.label)}</button>`
      : '';
    this.buttons.innerHTML = `${main}<button type="button" class="qgate-secondary" data-gate="logout">${t('questionnaire.gate.logout')}</button>`;
  }

  onClick(event) {
    const action = event.target.closest('[data-gate]')?.dataset.gate;
    if (action === 'retry') {
      appGateStatus.retry();
    } else if (action === 'open') {
      const token = appSession.getToken();
      const config = questionnaire();
      if (token && config) {
        // same tab; the token goes in the fragment only, never in the markup
        globalThis.location.assign(questionnaireLink(config.url, token));
      }
    } else if (action === 'logout') {
      requestLogout();
    }
  }

  render() {
    this.innerHTML = `
      <h4 id="qgate-title">${t('questionnaire.gate.title')}</h4>
      <p class="qgate-text" data-qgate-text role="status"></p>
      <div class="qgate-buttons" data-qgate-buttons></div>
    `;
    this.text = this.querySelector('[data-qgate-text]');
    this.buttons = this.querySelector('[data-qgate-buttons]');
    this.addEventListener('click', (event) => this.onClick(event));
  }
}

customElements.define('el-questionnaire-gate', QuestionnaireGate);
