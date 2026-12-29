import { TinyBase } from '../base';
import { PX_PER_MINUTE, MINUTES_PER_DAY, SVGNS } from '../timeline/timelineConstants';
import {
  getCurrentOffsetMins,
  getCurrentDiaryDateKey,
  formatOffsetAsClockTime,
} from '../../utils/time';
import { SET_HORIZONTAL_ZOOM } from '../../store/actionTypes';
import { announce, ensureAnnouncer } from '../../utils/announce';
import { NATIVE_ZOOM, MAX_ZOOM, ZOOM_STEP, getEffectivePxPerMinute } from './zoomConstants';
import { renderGridLines } from './gridLines';
import { scrollToKeepCentre } from './zoomCentre';
import { onHalfMinuteTick } from '../../utils/nowTicker';
import { t } from '../../i18n/i18n';
import './horizontalTimelineAxis.css';
const AXIS_HEIGHT = 40; // matches #svg-horizontal-timeline-axis's viewBox height in index.html
const GRID_TICK_TOP = 28;
const HOUR_LABEL_Y = 14;

// Phase 10.5: the shared, rendered-once time axis (grid ticks, hour labels,
// time-of-day gradient bar, live future-overlay, +/- zoom control) that sits
// above all six HorizontalTimeline rows. Grid/hour-label markup used to be
// static (Phase 10.3) but is now generated here, at 10-minute resolution,
// and regenerated on every zoom change - see zoomConstants.js for the zoom
// range/step, and the Phase 10.5 plan for why re-rendering SVG geometry was
// chosen over a CSS transform:scaleX() approach.
export class HorizontalTimelineAxis extends TinyBase {
  store = super.getStore();
  fragment;
  svgElement;
  gridLinesElement;
  hourLabelsElement;
  gradientBarElement;
  futureOverlayElement;
  zoomInButton;
  zoomOutButton;
  currentDate;
  zoomLevel = NATIVE_ZOOM;

  constructor() {
    super();
    this.fragment = document.getElementById('svg-horizontal-timeline-axis').content.cloneNode(true);
  }

  connectedCallback() {
    const state = this.store.getState();
    this.currentDate = state.currentDate;
    this.zoomLevel = state.horizontalZoomLevel;
    super.connectedCallback();
    ensureAnnouncer(); // before its first message, so a screen reader is already listening
    this.getChildElementReferences();
    this.assignEventHandlers();
    this.registerCleanup(this.store.subscribe(() => this.updateState()));
    this.renderAxis();
    this.updateFutureOverlay();
    this.updateButtonDisabledState();
    this.watchStackWidth();
    this.registerCleanup(onHalfMinuteTick(() => this.updateFutureOverlay()));
  }

  // the minimum zoom depends on the stack's width, which is not known when
  // the axis is built while the diary is hidden (behind the login dialog) and
  // changes whenever the window is resized: the buttons are re-checked then,
  // not only when the zoom changes
  watchStackWidth() {
    if (typeof ResizeObserver === 'undefined' || !this.parentElement) {
      return; // no layout to watch (e.g. a test environment)
    }
    const observer = new ResizeObserver(() => this.updateButtonDisabledState());
    observer.observe(this.parentElement);
    this.registerCleanup(() => observer.disconnect());
  }

  getChildElementReferences() {
    this.svgElement = this.querySelector('svg');
    // parts named with data-part, like the Timelines' templates (#170)
    this.gridLinesElement = this.svgElement.querySelector('[data-part="grid-lines"]');
    this.hourLabelsElement = this.svgElement.querySelector('[data-part="hour-labels"]');
    this.gradientBarElement = this.svgElement.querySelector('[data-part="gradient-bar"]');
    this.futureOverlayElement = this.svgElement.querySelector('[data-part="future-overlay"]');
    this.zoomInButton = this.querySelector('.zoom-in');
    this.zoomOutButton = this.querySelector('.zoom-out');
  }

  assignEventHandlers() {
    this.zoomInButton?.addEventListener('click', () => this.changeZoom(ZOOM_STEP));
    this.zoomOutButton?.addEventListener('click', () => this.changeZoom(-ZOOM_STEP));
  }

  updateState() {
    const state = this.store.getState();
    const dateChanged = state.currentDate !== this.currentDate;
    const zoomChanged = state.horizontalZoomLevel !== this.zoomLevel;
    this.currentDate = state.currentDate;
    this.zoomLevel = state.horizontalZoomLevel;
    if (zoomChanged) {
      this.renderAxis();
      this.updateButtonDisabledState();
      announce(this.describeZoom());
    }
    if (dateChanged || zoomChanged) {
      this.updateFutureOverlay();
    }
  }

  // the stack (HorizontalTimelineStack, this element's direct parent) is the
  // overflow-x: auto scroll container - "zoomed all the way out" means the
  // native-scale content (2880px) shrunk to exactly fit its current visible
  // width, so the whole day shows with no horizontal scrollbar
  computeMinZoom() {
    const stack = this.parentElement;
    if (!stack?.clientWidth) {
      return NATIVE_ZOOM; // no real layout (e.g. a test environment) - a sane fallback
    }
    // the stack's Dimension label gutter, and the margin after the last line, are not room for the day
    const style = getComputedStyle(stack);
    const gutterPx = parseFloat(style.getPropertyValue('--hz-label-width')) || 0;
    const endMarginPx = parseFloat(style.getPropertyValue('--hz-end-margin')) || 0;
    const nativeWidthPx = MINUTES_PER_DAY * PX_PER_MINUTE;
    return Math.min((stack.clientWidth - gutterPx - endMarginPx) / nativeWidthPx, MAX_ZOOM);
  }

  changeZoom(delta) {
    const minZoom = this.computeMinZoom();
    const nextZoom = Math.min(Math.max(this.zoomLevel + delta, minZoom), MAX_ZOOM);
    if (nextZoom === this.zoomLevel) {
      return;
    }
    // the Timelines are widened (or narrowed) by this dispatch, in the same call; the
    // scroll position is read before and set after, so the time at the centre of what
    // is showing stays at the centre
    const stack = this.parentElement;
    const scrollLeft = stack?.scrollLeft ?? 0;
    const widthBefore = MINUTES_PER_DAY * getEffectivePxPerMinute(this.zoomLevel);
    this.store.dispatch({ type: SET_HORIZONTAL_ZOOM, payload: nextZoom });
    if (stack?.clientWidth) {
      const gutterPx =
        parseFloat(getComputedStyle(stack).getPropertyValue('--hz-label-width')) || 0;
      stack.scrollLeft = scrollToKeepCentre({
        scrollLeft,
        visiblePx: stack.clientWidth - gutterPx,
        widthBefore,
        widthAfter: MINUTES_PER_DAY * getEffectivePxPerMinute(nextZoom),
      });
    }
  }

  // "Zoom 125%", and when it can go no further, which way that is
  describeZoom() {
    const percent = Math.round(this.zoomLevel * 100);
    if (this.zoomLevel >= MAX_ZOOM) {
      return t('horizontalTimelineAxis.zoomClosest', { percent });
    }
    if (this.zoomLevel <= this.computeMinZoom()) {
      return t('horizontalTimelineAxis.zoomWholeDay', { percent });
    }
    return t('horizontalTimelineAxis.zoom', { percent });
  }

  updateButtonDisabledState() {
    const zoomIn = this.zoomInButton;
    const zoomOut = this.zoomOutButton;
    // a button that has focus cannot keep it once disabled: hand it to the
    // other, so the keyboard can carry on (zoomed all the way in, zooming out
    // is what comes next)
    const hadFocus = document.activeElement;
    if (zoomIn) {
      zoomIn.disabled = this.zoomLevel >= MAX_ZOOM;
    }
    if (zoomOut) {
      zoomOut.disabled = this.zoomLevel <= this.computeMinZoom();
    }
    if (hadFocus === zoomIn && zoomIn?.disabled && !zoomOut?.disabled) {
      zoomOut.focus();
    } else if (hadFocus === zoomOut && zoomOut?.disabled && !zoomIn?.disabled) {
      zoomIn.focus();
    }
  }

  // updates the svg's own width/viewBox to match the new effective content
  // width and regenerates the grid/hour-labels at that scale - keeps 1
  // viewBox unit = 1 CSS px as an invariant at every zoom level, rather than
  // ever relying on implicit viewBox-stretching (see the Phase 10.5 plan).
  // Also sets this host element's own width to match: a too-wide replaced
  // element (the svg) only visually overflows a width:auto block parent, it
  // doesn't grow the parent's own layout box - without this, the sticky
  // .zoom-controls child's containing block (this element) stays narrower
  // than the real scrollable content and scrolls out of view before the
  // content's actual end is reached.
  renderAxis() {
    const effectivePxPerMinute = getEffectivePxPerMinute(this.zoomLevel);
    const totalWidthPx = MINUTES_PER_DAY * effectivePxPerMinute;
    this.svgElement.setAttribute('viewBox', `0 0 ${totalWidthPx} ${AXIS_HEIGHT}`);
    this.svgElement.setAttribute('width', totalWidthPx);
    this.style.width = `${totalWidthPx}px`;
    this.gradientBarElement.setAttributeNS(null, 'width', totalWidthPx);
    this.renderGrid(effectivePxPerMinute);
  }

  renderGrid(effectivePxPerMinute) {
    renderGridLines(this.gridLinesElement, effectivePxPerMinute, GRID_TICK_TOP, AXIS_HEIGHT);

    this.hourLabelsElement.innerHTML = '';
    for (let offset = 0; offset <= MINUTES_PER_DAY; offset += 60) {
      const text = document.createElementNS(SVGNS, 'text');
      text.setAttributeNS(null, 'x', offset * effectivePxPerMinute);
      text.setAttributeNS(null, 'y', HOUR_LABEL_Y);
      if (offset === 0) {
        text.setAttribute('text-anchor', 'start');
      } else if (offset === MINUTES_PER_DAY) {
        text.setAttribute('text-anchor', 'end');
      }
      text.textContent = formatOffsetAsClockTime(offset);
      this.hourLabelsElement.appendChild(text);
    }
  }

  updateFutureOverlay() {
    if (!this.futureOverlayElement) {
      return;
    }
    if (this.currentDate !== getCurrentDiaryDateKey()) {
      // "future" only means anything on the actual current diary day - a
      // past (or future) diary date has nothing left to grey out
      this.futureOverlayElement.setAttributeNS(null, 'width', 0);
      return;
    }
    const effectivePxPerMinute = getEffectivePxPerMinute(this.zoomLevel);
    const nowOffsetPx = getCurrentOffsetMins() * effectivePxPerMinute;
    const totalWidthPx = MINUTES_PER_DAY * effectivePxPerMinute;
    this.futureOverlayElement.setAttributeNS(null, 'x', nowOffsetPx);
    this.futureOverlayElement.setAttributeNS(null, 'width', totalWidthPx - nowOffsetPx);
  }

  render() {
    const controls = document.createElement('div');
    controls.className = 'zoom-controls';
    controls.innerHTML = `
      <button type="button" class="reset-to-div zoom-button zoom-out" aria-label="${t('horizontalTimelineAxis.zoomOut')}">−</button>
      <button type="button" class="reset-to-div zoom-button zoom-in" aria-label="${t('horizontalTimelineAxis.zoomIn')}">+</button>
    `;
    this.appendChild(controls);
    this.appendChild(this.fragment);
  }
}

customElements.define('el-horizontal-timeline-axis', HorizontalTimelineAxis);
