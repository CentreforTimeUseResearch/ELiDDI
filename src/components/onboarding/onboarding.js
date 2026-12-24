import { TinyBase } from '../base';
import {
  DISMISS_ONBOARDING,
  PREVIOUS_INSTRUCTION,
  NEXT_INSTRUCTION,
  SHOW_PANEL,
  HIDE_PANEL,
} from '../../store/actionTypes';
import './onboarding.css';
import { escapeHtml } from '../../utils/html';
import { onboardingSteps } from '../../config/appConfig';
import { t } from '../../i18n/i18n';

export class Onboarding extends TinyBase {
  store = super.getStore();
  back;
  next;

  constructor() {
    super();
  }

  connectedCallback() {
    super.connectedCallback();
    this.registerCleanup(this.store.subscribe(this.render.bind(this)));
  }

  assignEventHandlers(isLastStep) {
    this.back = this.querySelector('[data-back]');
    this.back?.addEventListener('click', () => this.onBackClick());

    if (!isLastStep) {
      this.next = this.querySelector('[data-next]');
      this.next?.addEventListener('click', () => this.onNextClick());
    } else {
      //assign event handler to button that moves on from onboarding
      this.next = this.querySelector('[data-next]');
      this.next?.addEventListener('click', () => {
        this.store.dispatch({
          type: DISMISS_ONBOARDING,
        });
      });
    }
    this.ready = true;
  }

  onBackClick() {
    this.store.dispatch({
      type: PREVIOUS_INSTRUCTION,
    });
  }

  onNextClick() {
    this.store.dispatch({
      type: NEXT_INSTRUCTION,
    });
  }

  onOpenPanel(payload) {
    this.store.dispatch({
      type: SHOW_PANEL,
      payload,
    });
  }

  onClosePanel() {
    this.store.dispatch({
      type: HIDE_PANEL,
    });
  }

  render() {
    const { onboarding, onboardingStep: storedStep, uipanel } = this.store.getState();
    if (!onboarding) {
      return;
    }
    const steps = onboardingSteps();
    if (steps.length === 0) {
      return;
    }
    // a saved step past the end (an edited study config, a damaged save) shows
    // the last screen rather than throwing
    const onboardingStep = Math.min(storedStep, steps.length - 1);
    const isLastStep = onboardingStep === steps.length - 1; // index is zero indexed so last index is one less than the step count;
    const { title, text, spotlight, modalTop, showPanel } = steps[onboardingStep];

    if (showPanel && showPanel !== uipanel) {
      this.onOpenPanel(showPanel);
    } else if (showPanel === undefined && uipanel !== undefined) {
      this.onClosePanel();
    }

    if (Array.isArray(spotlight)) {
      this.props.moveSpotlight(...spotlight);
    }
    this.props.moveModalTop(modalTop || 0);

    // the markup below is replaced on every render, which destroys the button
    // that has focus; note which one it was so focus can go back to its twin
    const hadFocus = this.contains(document.activeElement);
    const hadBackFocus = hadFocus && document.activeElement.matches('[data-back]');

    const progressText = t('onboarding.progress', {
      step: onboardingStep + 1,
      total: steps.length,
    });

    // title is plain text; text is deliberately HTML (e.g. <strong>), written
    // by whoever authors the study config - trusted, like DialogWidget's
    // content (#117)
    this.innerHTML = `
            <div class="content spotlight">
              <h4>${escapeHtml(title)}</h4>            
              <!--<img class="onboarding-card-image" src="/src/assets/images/dummy_timeline.png" />-->
              <div>${text}</div> 
            </div>
            <div class="navigation">
              <progress id="onboarding-progress" max="${steps.length}" value="${onboardingStep + 1}" aria-label="${escapeHtml(t('onboarding.progressLabel'))}" aria-valuetext="${escapeHtml(progressText)}">${escapeHtml(progressText)}</progress>
              <div class="button-bar">
                ${onboardingStep > 0 ? `<button data-back>${t('onboarding.back')}</button>` : ''}
                <button data-next autofocus ${isLastStep ? `class="last"` : ''} >${isLastStep ? t('onboarding.start') : t('onboarding.next')}</button>
              </div>
            </div>
        `;
    this.assignEventHandlers(isLastStep);

    // `autofocus` above puts focus on "next" when the dialog opens; this keeps
    // it in the dialog afterwards ("back" is gone on the first screen)
    if (hadFocus) {
      (hadBackFocus && this.back ? this.back : this.next)?.focus();
    }
  }
}

customElements.define('el-onboarding', Onboarding);
