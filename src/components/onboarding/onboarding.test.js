import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Onboarding } from './onboarding';
import { TinyBase } from '../base';
import activities from '../../../config/config.json';
import { appStore } from '../../store/appStore';
import { RESET_ONBOARDING, NEXT_INSTRUCTION, PREVIOUS_INSTRUCTION } from '../../store/actionTypes';

class TestHarness extends TinyBase {}
if (!customElements.get('test-harness-onboarding')) {
  customElements.define('test-harness-onboarding', TestHarness);
}

describe('Onboarding', () => {
  beforeEach(() => {
    if (!customElements.get('el-onboarding')) {
      customElements.define('el-onboarding', Onboarding);
    }
    document.body.innerHTML = '';
  });

  it('renders the current instruction step title and text', () => {
    const harness = document.createElement('test-harness-onboarding');
    const key = harness.setProps({ moveSpotlight: vi.fn(), moveModalTop: vi.fn() }, true);
    const el = document.createElement('el-onboarding');
    el.setAttribute('key', key);
    document.body.appendChild(el);

    const { title, text } = activities.instructions[0];
    expect(el.querySelector('h4').textContent).toBe(title);
    expect(el.innerHTML).toContain(text);
  });

  // regression coverage (#146): a title is plain text, so it's escaped;
  // the step text is deliberately HTML (the real config uses <strong>)
  it('shows a title containing HTML special characters as text, and the step text as HTML', () => {
    const step = GLOBALS.DATA.instructions[0];
    const original = { ...step };
    step.title = `Let's "begin" <now>`;
    step.text = 'Use the <strong>timeline picker</strong>';
    try {
      const harness = document.createElement('test-harness-onboarding');
      const key = harness.setProps({ moveSpotlight: vi.fn(), moveModalTop: vi.fn() }, true);
      const el = document.createElement('el-onboarding');
      el.setAttribute('key', key);
      document.body.appendChild(el);

      expect(el.querySelector('h4').textContent).toBe(`Let's "begin" <now>`);
      expect(el.querySelector('strong').textContent).toBe('timeline picker');
    } finally {
      Object.assign(step, original);
    }
  });

  describe('walking through the screens', () => {
    const store = appStore;
    const total = activities.instructions.length;

    const mount = () => {
      const harness = document.createElement('test-harness-onboarding');
      const key = harness.setProps({ moveSpotlight: vi.fn(), moveModalTop: vi.fn() }, true);
      const el = document.createElement('el-onboarding');
      el.setAttribute('key', key);
      document.body.appendChild(el);
      return el;
    };

    beforeEach(() => {
      store.dispatch({ type: RESET_ONBOARDING });
    });

    it('counts the screens from 1 in the progress text', () => {
      const el = mount();
      const progress = el.querySelector('#onboarding-progress');
      expect(progress.textContent).toBe(`1 of ${total}`);
      expect(progress.value).toBe(1);

      store.dispatch({ type: NEXT_INSTRUCTION });
      expect(el.querySelector('#onboarding-progress').textContent).toBe(`2 of ${total}`);
    });

    it('names the progress bar and gives screen readers "N of total" as its value text', () => {
      const el = mount();
      let bar = el.querySelector('#onboarding-progress');
      expect(bar.getAttribute('aria-label')).toBe('Progress');
      expect(bar.getAttribute('aria-valuetext')).toBe(`1 of ${total}`);

      store.dispatch({ type: NEXT_INSTRUCTION });
      bar = el.querySelector('#onboarding-progress');
      expect(bar.getAttribute('aria-valuetext')).toBe(`2 of ${total}`);
    });

    it('shows the last screen, and does not throw, when the saved step is past the end', () => {
      for (let i = 0; i < total + 50; i++) {
        store.dispatch({ type: NEXT_INSTRUCTION });
      }
      let el;
      expect(() => {
        el = mount();
      }).not.toThrow();
      expect(el.querySelector('h4').textContent).toBe(activities.instructions[total - 1].title);
      expect(el.querySelector('[data-next]').classList.contains('last')).toBe(true);
      expect(el.querySelector('#onboarding-progress').textContent).toBe(`${total} of ${total}`);
    });

    it('asks for focus on "next" when the dialog opens', () => {
      const el = mount();
      expect(el.querySelector('[data-next]').hasAttribute('autofocus')).toBe(true);
    });

    it('keeps focus in the dialog after "next"', () => {
      const el = mount();
      el.querySelector('[data-next]').focus();
      el.querySelector('[data-next]').click();
      expect(document.activeElement).toBe(el.querySelector('[data-next]'));
    });

    it('keeps focus on "back" after "back", and moves it to "next" once "back" is gone', () => {
      store.dispatch({ type: NEXT_INSTRUCTION });
      store.dispatch({ type: NEXT_INSTRUCTION });
      const el = mount();
      el.querySelector('[data-back]').focus();

      el.querySelector('[data-back]').click();
      expect(el.querySelector('[data-back]')).not.toBeNull();
      expect(document.activeElement).toBe(el.querySelector('[data-back]'));

      el.querySelector('[data-back]').click(); // now on the first screen
      expect(el.querySelector('[data-back]')).toBeNull();
      expect(document.activeElement).toBe(el.querySelector('[data-next]'));
    });

    it('does not take focus from elsewhere on a re-render', () => {
      const el = mount();
      const outside = document.createElement('button');
      document.body.appendChild(outside);
      outside.focus();
      store.dispatch({ type: PREVIOUS_INSTRUCTION });
      expect(document.activeElement).toBe(outside);
      expect(el.isConnected).toBe(true);
    });
  });
});
