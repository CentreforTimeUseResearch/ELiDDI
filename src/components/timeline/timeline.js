import { getCurrentOffsetMins, getCurrentDiaryDateKey } from '../../utils/time';
import { onHalfMinuteTick } from '../../utils/nowTicker';
import { BaseTimeline, EMPTY_ENTRIES } from './baseTimeline';
import { renderEntryBlocks, visibleLength } from './entryBlocks';
import { laneBox } from './entryLanes';
import { Y_AXIS } from './entryResizeController';
import { PX_PER_MINUTE, MINUTES_PER_DAY } from './timelineConstants';
import './timeline.css';

// One Dimension's Timeline in the mobile (vertical) layout. What's its own,
// on top of BaseTimeline: the Primary activity mirror strip (the "shadow"
// layer - Primary activity Entries drawn alongside every other Dimension)
// and the future overlay greying out the rest of today. Its details panel
// is the stack's one shared panel (ADR 0005).
export class Timeline extends BaseTimeline {
  static templateId = 'svg-timeline';
  static axis = Y_AXIS;
  static crossAxisBox = { start: 100, size: 220 }; // the entriesLayer block's x="100" width="220"
  static crossAxisCenter = this.crossAxisBox.start + this.crossAxisBox.size / 2;

  shadowIndex = 0; // the Dimension mirrored onto every other one: Primary activity
  shadowEntriesLayer;
  shadowDimensionEntries;
  futureOverlayElement;

  connectedCallback() {
    super.connectedCallback();
    this.updateFutureOverlay();
    this.registerCleanup(onHalfMinuteTick(() => this.updateFutureOverlay()));
    if (this.dimensionIndex !== this.shadowIndex) {
      this.renderShadowDimension();
    }
  }

  getChildElementReferences() {
    super.getChildElementReferences();
    this.shadowEntriesLayer = this.part('timeline-shadow');
    this.futureOverlayElement = this.part('future-overlay');
  }

  getPxPerMinute() {
    return PX_PER_MINUTE;
  }

  updateFutureOverlay() {
    if (!this.futureOverlayElement) {
      return;
    }
    if (this.currentDate !== getCurrentDiaryDateKey()) {
      // "future" only means anything on the actual current diary day -
      // a past (or future) diary date has nothing left to grey out
      this.futureOverlayElement.setAttributeNS(null, 'height', 0);
      return;
    }
    const nowOffsetPx = getCurrentOffsetMins() * PX_PER_MINUTE;
    const totalHeightPx = MINUTES_PER_DAY * PX_PER_MINUTE;
    this.futureOverlayElement.setAttributeNS(null, 'y', nowOffsetPx);
    this.futureOverlayElement.setAttributeNS(null, 'height', totalHeightPx - nowOffsetPx);
  }

  updateState() {
    const state = this.store.getState();
    if (this.syncEntriesFromStore(state)) {
      // every mounted dimension's entries potentially changed wholesale -
      // unlike an edit (which the acting Timeline instance already
      // re-renders itself after), nothing else triggers a re-render here
      this.renderEntries();
      this.updateFutureOverlay();
      this.resizeController.hideHandles(); // the entry any showing handles belonged to may no longer exist on the new date
      this.dropSelectionFromPreviousDate();
    }
    if (
      this.dimensionIndex !== this.shadowIndex &&
      state.currentDimensionIndex === this.dimensionIndex
    ) {
      // this is not primary activity timeline and we're currently viewing this timeline
      this.renderShadowDimension(); // render primary activity entries as shadow timeline
    }
  }

  // Shared renderer for both the primary entries layer and the mirror
  // (shadow) layer - they only differ in which entries/layer they draw into
  // and how wide each block is, since the mirror is a narrower strip
  // alongside the full-width entries. Doesn't touch `this`.
  renderEntriesInto({
    layer,
    entries,
    dimensionIndex,
    blockWidth,
    labelX,
    labelWidth,
    lanes,
    decorate,
  }) {
    renderEntryBlocks(
      layer,
      entries,
      dimensionIndex,
      (entry) => {
        const y = (entry.startOffsetMins || 0) * PX_PER_MINUTE;
        const height = visibleLength((entry.endOffsetMins || 0) * PX_PER_MINUTE - y);
        const placement = lanes?.get(entry.id);
        if (placement && placement.laneCount > 1) {
          // side by side with the Entries it overlaps: the label keeps the
          // same 10px of padding each side inside its lane
          const lane = laneBox(Timeline.crossAxisBox, placement);
          return {
            block: { x: lane.start, y, width: lane.size, height },
            label: { x: lane.start + 10, y, width: Math.max(lane.size - 20, 0), height },
          };
        }
        return {
          block: { x: '100', y, width: blockWidth, height },
          label: { x: labelX, y, width: labelWidth, height },
        };
      },
      { decorate }
    );
  }

  // what renderEntries() (BaseTimeline) draws between its keyboard focus bookkeeping
  drawEntries() {
    this.renderEntriesInto({
      layer: this.entriesLayer,
      entries: this.entries,
      dimensionIndex: this.dimensionIndex,
      blockWidth: '220',
      labelX: 110,
      labelWidth: 200,
      lanes: this.lanes,
      decorate: (rect, entry, group) => this.keyboard.decorateEntry(rect, entry, group),
    });
  }

  renderShadowDimension() {
    const dimensionIndex = this.shadowIndex;
    const state = this.store.getState();
    const nextShadowDimensionEntries =
      state.diaries[state.currentDate]?.timelines[dimensionIndex] ?? EMPTY_ENTRIES;
    if (this.shadowDimensionEntries === nextShadowDimensionEntries) {
      return; // do not rerender if nothing changed
    }
    this.shadowDimensionEntries = nextShadowDimensionEntries;

    this.renderEntriesInto({
      layer: this.shadowEntriesLayer,
      entries: this.shadowDimensionEntries,
      dimensionIndex,
      blockWidth: '50',
      labelX: 100,
      labelWidth: 50,
    });
  }
}

customElements.define('el-timeline', Timeline);
