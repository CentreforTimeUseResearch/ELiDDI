import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { installSvgTemplates } from '../../testing/svgTemplates';
import { stubPanelActionsKey } from '../../testing/panelActions';
import { Timeline } from './timeline';
import { HorizontalTimeline } from '../horizontalTimeline/horizontalTimeline';
import { appStore } from '../../store/appStore';
import {
  ADD_TIMELINE,
  ADD_ENTRY,
  CLEAR_DIARY,
  SET_COMPLETE,
  SWITCH_DATE,
  HIDE_PANEL,
  SET_HORIZONTAL_ZOOM,
} from '../../store/actionTypes';

// #318 (epic #294): under a weekday_weekend day restriction a completed Diary
// can be looked at but not changed (docs/design/flows/navigate.md). Nothing a
// Respondent does on its Timeline - a click, a drag, a key - may start a change,
// and each says why in words.
const PAST_DATE = '2020-01-01';
const LOCATION = 2;
const WHY = 'This day is complete, so it cannot be changed.';

const LAYOUTS = [
  {
    name: 'vertical Timeline',
    tag: 'el-timeline',
    Component: Timeline,
    next: 'ArrowDown',
    at: (mins) => ({ clientX: 0, clientY: mins * 2 }),
  },
  {
    name: 'horizontal Timeline',
    tag: 'el-horizontal-timeline',
    Component: HorizontalTimeline,
    next: 'ArrowRight',
    at: (mins, el) => ({ clientX: mins * el.getPxPerMinute(), clientY: 0 }),
  },
];

const A = { id: 1, startOffsetMins: 60, endOffsetMins: 90, activity: 'Walking' };
const B = { id: 2, startOffsetMins: 90, endOffsetMins: 120, activity: 'Eating' };

describe.each(LAYOUTS)('a completed Diary - $name', (layout) => {
  const realGlobals = globalThis.GLOBALS;
  let el;

  const restrict = (restriction) => {
    globalThis.GLOBALS = {
      DATA: {
        ...realGlobals.DATA,
        general: { ...realGlobals.DATA.general, day_restriction: restriction },
      },
    };
  };

  beforeEach(() => {
    if (!customElements.get(layout.tag)) {
      customElements.define(layout.tag, layout.Component);
    }
    installSvgTemplates();
    document.body.innerHTML = '';
    appStore.dispatch({ type: HIDE_PANEL });
    appStore.dispatch({ type: SET_HORIZONTAL_ZOOM, payload: 1 });
    appStore.dispatch({ type: SWITCH_DATE, payload: PAST_DATE });
    appStore.dispatch({ type: CLEAR_DIARY, payload: { date: PAST_DATE } });
  });

  afterEach(() => {
    globalThis.GLOBALS = realGlobals; // first: CLEAR_DIARY is refused while view-only
    appStore.dispatch({ type: CLEAR_DIARY, payload: { date: PAST_DATE } });
    appStore.dispatch({ type: HIDE_PANEL });
    vi.restoreAllMocks();
  });

  function mount({ complete = true, restriction = { mode: 'weekday_weekend' } } = {}) {
    appStore.dispatch({
      type: ADD_TIMELINE,
      payload: { dimensionIndex: LOCATION, date: PAST_DATE },
    });
    [A, B].forEach((entry) =>
      appStore.dispatch({
        type: ADD_ENTRY,
        payload: { dimensionIndex: LOCATION, date: PAST_DATE, ...entry },
      })
    );
    if (complete) {
      appStore.dispatch({ type: SET_COMPLETE, payload: { date: PAST_DATE } });
    }
    restrict(restriction);
    el = document.createElement(layout.tag);
    el.setAttribute('key', stubPanelActionsKey());
    el.setAttribute('index', String(LOCATION));
    document.body.appendChild(el);
    el.panelActions.openEntry = vi.fn();
    el.panelActions.openNewEntry = vi.fn();
    el.panelActions.focus = vi.fn();
  }

  const rectOf = (id) => el.querySelector(`[data-part="events"] rect[data-id="${id}"]`);
  const diary = () => appStore.getState().diaries[PAST_DATE];
  const said = () => document.querySelector('.announcer')?.textContent ?? '';
  const press = (key) =>
    document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    );
  const pointerdownOn = (id, mins) =>
    rectOf(id).dispatchEvent(
      Object.assign(new Event('pointerdown', { bubbles: true, cancelable: true }), {
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        ...layout.at(mins, el),
      })
    );

  describe('under weekday_weekend', () => {
    it('does not open an Entry that is clicked, and says why', () => {
      mount();

      rectOf(1).dispatchEvent(new MouseEvent('click', { bubbles: true }));

      expect(el.panelActions.openEntry).not.toHaveBeenCalled();
      expect(said()).toContain(WHY);
    });

    it('does not open an Entry on Enter, and says why', () => {
      mount();
      rectOf(1).focus();

      press('Enter');

      expect(el.panelActions.openEntry).not.toHaveBeenCalled();
      expect(said()).toContain(WHY);
    });

    it('does not make a new block on Enter at an empty slot, and says why', () => {
      mount();
      el.querySelector('[tabindex="0"]').focus(); // the empty slot at the start of the day

      press('Enter');

      expect(el.panelActions.openNewEntry).not.toHaveBeenCalled();
      expect(said()).toContain(WHY);
    });

    it('does not pick an Entry up on Space, and says why', () => {
      mount();
      rectOf(1).focus();

      press(' ');
      press(layout.next);

      expect(document.querySelector('.keyboard-status')?.textContent ?? '').toBe('');
      expect(said()).toContain(WHY);
      expect(diary().timelines[LOCATION].find((e) => e.id === 1).startOffsetMins).toBe(60);
    });

    it('does not start a drag or show handles when an Entry is pressed', () => {
      mount();

      pointerdownOn(1, 70);

      expect(el.activeDrag).toBeUndefined();
      expect(el.querySelectorAll('.resize-handle')).toHaveLength(0);
    });

    it('changes nothing in the store, whatever is tried', () => {
      mount();
      const before = diary();

      rectOf(1).dispatchEvent(new MouseEvent('click', { bubbles: true }));
      pointerdownOn(2, 100);
      rectOf(1).focus();
      press('Enter');
      press(' ');

      expect(diary()).toBe(before);
    });

    it('can still be looked at: the arrow keys move along the Entries', () => {
      mount();
      rectOf(1).focus();

      press(layout.next);

      expect(document.activeElement).toBe(rectOf(2));
    });
  });

  describe('where it is not view-only', () => {
    it('is editable under fixed: an Entry opens on Enter', () => {
      mount({ restriction: { mode: 'fixed', fixed_days: ['2020-01-01', '2020-01-02'] } });
      rectOf(1).focus();

      press('Enter');

      expect(el.panelActions.openEntry).toHaveBeenCalled();
    });

    it('is editable with no restriction', () => {
      mount({ restriction: { mode: 'any' } });
      rectOf(1).focus();

      press('Enter');

      expect(el.panelActions.openEntry).toHaveBeenCalled();
    });

    it('is editable under weekday_weekend while still in progress', () => {
      // the day has to be one the study allows: inside the window
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2020, 0, 1, 12, 0));
      mount({ complete: false });
      rectOf(1).focus();

      press('Enter');

      expect(el.panelActions.openEntry).toHaveBeenCalled();
      vi.useRealTimers();
    });

    // #310: a day the study does not allow is shown but cannot be changed
    it('cannot be changed on a day outside the window, and says the study does not allow it', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2020, 0, 20, 12, 0)); // the 1st is long out of the window
      mount({ complete: false });
      rectOf(1).focus();

      press('Enter');

      expect(el.panelActions.openEntry).not.toHaveBeenCalled();
      expect(document.querySelector('.announcer').textContent).toContain(
        'The study does not allow entries on this day.'
      );
      vi.useRealTimers();
    });

    it('is still editable without a restriction, however old the day', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2020, 0, 20, 12, 0));
      mount({ complete: false, restriction: { mode: 'any' } });
      rectOf(1).focus();

      press('Enter');

      expect(el.panelActions.openEntry).toHaveBeenCalled();
      vi.useRealTimers();
    });
  });
});
