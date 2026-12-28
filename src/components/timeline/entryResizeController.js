import { formatOffsetAsClockTime } from '../../utils/time';
import { t } from '../../i18n/i18n';
import { SVGNS } from './timelineConstants';
import { LongPressRecognizer } from './longPressRecognizer';
import { DragSession } from './dragSession';
import { DRAFT_ENTRY_ID } from './draftSpan';
import { dragDoneMessage, dragLimitMessage } from './dragAnnouncement';

// Phase 10.6: which SVG attributes carry "position along the timeline axis"
// vs "fixed cross-axis center" - everything else in this controller already
// operates in minutes, not pixels, so this is the only axis-specific
// knowledge it needs. Timeline (vertical) injects Y_AXIS, HorizontalTimeline
// injects X_AXIS.
const HANDLE_HIT_RADIUS = 22; // ~44px hit target (WCAG target-size guidance), independent of the visible grip size
const HANDLE_GRIP_RADIUS = 6;

// readoutCrossOffset: where the clock-time readout sits across the axis,
// relative to the handle's centre. The vertical Timeline has free space beside
// the handle, so the text starts there. A horizontal row is only ~60px tall,
// so below the handle it would be clipped by the row's SVG: it goes above,
// centred on the handle (text-anchor middle).
export const Y_AXIS = {
  positionAttr: 'y', // rect/foreignObject
  crossAttr: 'x', // rect/foreignObject readout
  sizeAttr: 'height',
  positionCoordAttr: 'cy', // handle circles
  crossCoordAttr: 'cx',
  readoutCrossOffset: HANDLE_HIT_RADIUS + 6,
  readoutAnchor: 'start',
  previousKey: 'ArrowUp', // keyboard: back along the time axis
  nextKey: 'ArrowDown',
};
export const X_AXIS = {
  positionAttr: 'x',
  crossAttr: 'y',
  sizeAttr: 'width',
  positionCoordAttr: 'cx',
  crossCoordAttr: 'cy',
  readoutCrossOffset: -(HANDLE_GRIP_RADIUS + 9),
  readoutAnchor: 'middle',
  previousKey: 'ArrowLeft',
  nextKey: 'ArrowRight',
};

const LIMIT_FLASH_MS = 300;

// Owns the long-press -> reveal handles -> drag -> live-resize -> commit/cancel
// pipeline for a Timeline's entries, and the drag of a whole Entry by its body
// (a move: an edge drag with `edge: 'body'`). Pulled out of Timeline because
// this pipeline runs almost entirely on its own state and only needs to reach
// back into its host Timeline at the one point a resize becomes a real store
// update - see onCommitResize.
//
// The pipeline's two state machines live beside it, each in its own file:
//   - LongPressRecognizer: a press becomes a long-press (reveal handles) or
//     the start of a move - pointers, distance and time, nothing else
//   - DragSession: one drag from start to commit/cancel - its state, pointer
//     capture and the span computation on every tick
// What stays here is everything they report into: the SVG work (handles,
// readouts, live feedback, the limit flash), the store commit, and the
// click suppression that keeps a drag's trailing click from opening the panel.
export class EntryResizeController {
  activeHandleEntryId;
  suppressNextClick = false; // set when a long-press fires, so the click it also triggers doesn't open the panel
  limitFlashTimer;
  suppressClickResetTimer;
  ignoredPointerId; // a move cancelled with Escape: its pointer is ignored until it is released

  constructor({
    svg,
    entriesLayer,
    handlesLayer,
    getEntries,
    getDraft,
    onCommitDraft,
    onDraftFeedback,
    isSingleChoiceDimension,
    getCurrentDate,
    isPanelOpen,
    clientToSvgCoord,
    calculateTheTimeSlotClicked,
    onCommitResize,
    axis,
    getPxPerMinute,
    crossAxisCenter,
    getEntryCrossBox,
    onHandledChange = () => {},
    onAnnounce = () => {},
  }) {
    this.getEntryCrossBox = getEntryCrossBox;
    this.onHandledChange = onHandledChange;
    this.onAnnounce = onAnnounce; // (text) => the words, for a screen reader and the status bar
    this.svg = svg;
    this.entriesLayer = entriesLayer;
    this.handlesLayer = handlesLayer;
    this.getEntries = getEntries;
    this.isPanelOpen = isPanelOpen;
    this.clientToSvgCoord = clientToSvgCoord;
    this.onCommitResize = onCommitResize;
    // the provisional block of a new Entry: () => { startOffsetMins, endOffsetMins } | undefined,
    // what to do with its span when a drag of it is released, and how to draw it live
    this.getDraft = getDraft;
    this.onCommitDraft = onCommitDraft;
    this.onDraftFeedback = onDraftFeedback;
    this.calculateTheTimeSlotClicked = calculateTheTimeSlotClicked;
    this.axis = axis;
    this.getPxPerMinute = getPxPerMinute;
    this.crossAxisCenter = crossAxisCenter;
    this.recognizer = new LongPressRecognizer({
      onFired: (candidate) => this.onLongPressFired(candidate),
      onMoveStart: (e, source) => this.onMoveStart(e, source),
    });
    this.session = new DragSession({
      svg,
      getEntries,
      getDraft,
      isSingleChoiceDimension,
      getCurrentDate,
      clientToSvgCoord,
      calculateTheTimeSlotClicked,
      onFeedback: (drag) => this.renderDragFeedback(drag),
      onLimit: (drag) => this.onDragLimit(drag),
      onCommit: (drag, neighbourChanges) => this.onDragCommit(drag, neighbourChanges),
      onCancelled: (drag) => this.cancelDragVisuals(drag),
    });
  }

  // the live drag's state, if any - also what the host (and the tests)
  // observe through BaseTimeline's activeDrag getter
  get activeDrag() {
    return this.session.drag;
  }

  // a live Entry by id, or the provisional block of a new Entry (as an
  // Entry-shaped object) for DRAFT_ENTRY_ID
  findEntry(entryId) {
    if (entryId === DRAFT_ENTRY_ID) {
      const draft = this.getDraft?.();
      return draft && { id: DRAFT_ENTRY_ID, ...draft };
    }
    return this.getEntries().find((entry) => entry.id === entryId);
  }

  // whether a pointer event is on empty time inside the provisional block of
  // a new Entry (its body: the layer it is drawn in ignores the pointer, so
  // the press lands on the timeline behind it)
  isDraftBodyPress(e) {
    const draft = this.getDraft?.();
    if (!draft || e.target?.dataset?.part !== 'gridline-zone') {
      return false;
    }
    const coord = this.clientToSvgCoord(e.clientX, e.clientY);
    const slot = this.calculateTheTimeSlotClicked(coord >= 0 ? coord : 0);
    return slot >= draft.startOffsetMins && slot < draft.endOffsetMins;
  }

  // long-press detection - a press held on an entry (never on the read-only
  // shadow/mirror strip) without moving far, for long enough, reveals resize
  // handles instead of the click that would otherwise open the details panel
  onEntryPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) {
      return;
    }
    const handleGroup = e.target?.closest?.('.resize-handle');
    if (handleGroup) {
      this.startHandleDrag(e, handleGroup);
      return;
    }
    if (this.isDraftBodyPress(e)) {
      // the body of the provisional block: a press that moves picks it up. It
      // is allowed with the details panel open (the draft is what the panel
      // is showing), unlike an Entry's
      this.recognizer.begin(e, DRAFT_ENTRY_ID);
      return;
    }
    const entryIdRaw = e.target?.dataset?.id;
    if (entryIdRaw === undefined || !this.entriesLayer?.contains(e.target)) {
      // no entry under the pointer, or it's on the shadow/mirror strip -
      // never a long-press candidate
      return;
    }
    if (this.isPanelOpen()) {
      // the details panel is open (for this entry or any other) - long-press
      // is a no-op while it is, to keep a typed edit and a live drag from
      // ever being in flight at the same time
      return;
    }
    this.recognizer.begin(e, Number(entryIdRaw));
  }

  onEntryPointerMove(e) {
    if (e.pointerId === this.ignoredPointerId) {
      return;
    }
    if (this.session.has(e.pointerId)) {
      // touch-action:none on the handle/SVG (see DragSession.startResize and
      // timeline.css) should already stop the scrollable timeline stack
      // from panning during this drag, but SVG shape elements have a long
      // history of unreliable touch-action support on their own - this is
      // the reliable fallback, independent of that CSS support level
      e.preventDefault?.();
      this.session.trackPointer(e.clientX, e.clientY);
      this.session.updateTo(this.clientToSvgCoord(e.clientX, e.clientY));
      return;
    }
    this.recognizer.onPointerMove(e);
  }

  handlePointerUp(e) {
    if (e.pointerId === this.ignoredPointerId) {
      // the click that ends an Escaped move must not open the Entry either
      this.ignoredPointerId = undefined;
      this.suppressClicks();
      return;
    }
    if (this.session.has(e.pointerId)) {
      this.commitDrag();
      return;
    }
    this.recognizer.release(e);
    if (this.suppressNextClick) {
      // normally consumed by the 'click' this same press also fires
      // right after this - fallback in case that click never arrives
      // (e.g. the element moves before it does), so a stuck flag can't
      // swallow an unrelated later click
      clearTimeout(this.suppressClickResetTimer);
      this.suppressClickResetTimer = setTimeout(() => {
        this.suppressNextClick = false;
      }, 0);
    }
  }

  handlePointerCancel(e) {
    if (this.session.has(e.pointerId)) {
      this.cancelDrag();
      return;
    }
    this.recognizer.release(e);
  }

  // belt-and-braces against the scrollable timeline stack panning during a
  // touch drag (see timelineStack.css's overflow-y: auto). touch-action:none
  // (on the handle, and for the drag's duration the whole SVG - see
  // DragSession.startResize/timeline.css) is the primary defense, but freshly-
  // inserted SVG shape elements have a documented history of Chromium
  // sometimes not honouring it on the very first touch that lands on them
  // (the compositor's touch-action hit regions can be a frame stale right
  // after a DOM insert) - a genuine non-passive touchstart/touchmove
  // preventDefault() forces main-thread arbitration and is honoured
  // unconditionally regardless of that
  handleTouchStart(e) {
    if (e.target?.closest?.('.resize-handle')) {
      e.preventDefault();
    }
  }

  handleTouchMove(e) {
    // a long-press that has armed a move must not scroll either, before the
    // finger has moved far enough to start it
    if (this.session.drag || this.recognizer.moveArmed) {
      e.preventDefault();
    }
  }

  // -> whether this Escape cancelled a drag (so nothing else should act on it)
  handleGlobalKeyDown(e) {
    if (e.key !== 'Escape') {
      return false;
    }
    const drag = this.session.drag;
    if (drag) {
      if (drag.edge === 'body') {
        // the pointer is still down: its release must not count as a click
        this.ignoredPointerId = drag.pointerId;
      }
      this.cancelDrag();
      return true;
    }
    if (this.activeHandleEntryId !== undefined && this.activeHandleEntryId !== DRAFT_ENTRY_ID) {
      // (the provisional block's handles go with the block, when the panel closes)
      this.hideHandles();
    }
    return false;
  }

  // the click that follows the pointerup of a press that just fired a
  // long-press should not also open the details panel - callers (Timeline's
  // click handler) check this once per click and it self-resets
  consumeSuppressedClick() {
    if (!this.suppressNextClick) {
      return false;
    }
    this.suppressNextClick = false;
    return true;
  }

  // called from the host's cleanup when it disconnects: clears every pending
  // timer, so none fires against the detached SVG, and abandons any
  // in-progress drag without committing it
  destroy() {
    this.recognizer.cancel();
    this.session.abandon();
    clearTimeout(this.limitFlashTimer);
    clearTimeout(this.suppressClickResetTimer);
    this.ignoredPointerId = undefined;
    this.suppressNextClick = false;
  }

  // the click that ends a press that moved an Entry must not also open it;
  // the timer is a fallback so a click that never arrives can't leave the
  // flag set and swallow an unrelated later one
  suppressClicks() {
    this.suppressNextClick = true;
    clearTimeout(this.suppressClickResetTimer);
    this.suppressClickResetTimer = setTimeout(() => {
      this.suppressNextClick = false;
    }, 0);
  }

  // the recognizer's long-press completed -> show the handles; true tells it
  // the press landed on a live Entry, so the still-down pointer arms a move
  onLongPressFired(candidate) {
    const entry = this.findEntry(candidate.entryId);
    if (!entry) {
      return false;
    }
    this.showHandles(entry);
    // the pointerup that ends this same press still fires a 'click' after
    // this - swallow that one click so it doesn't also open the panel
    this.suppressNextClick = true;
    return true;
  }

  // the recognizer saw a press travel far enough: pick the Entry up
  onMoveStart(e, source) {
    const entry = this.findEntry(source.entryId);
    if (!entry) {
      return;
    }
    if (this.activeHandleEntryId !== entry.id) {
      this.showHandles(entry);
    }
    this.session.startMove(e, source, entry);
  }

  // a press on a handle that's already visible (long-press already fired)
  startHandleDrag(e, handleGroup) {
    const entryId = Number(handleGroup.dataset.handleEntryId);
    const edge = handleGroup.dataset.handleEdge;
    const entry = this.findEntry(entryId);
    if (!entry) {
      return;
    }
    if (entryId !== DRAFT_ENTRY_ID && this.isPanelOpen()) {
      // the same rule as for a press on the body: an Entry's handles are showing
      // while the panel has it open (it is selected), but a typed, unsaved edit
      // and a live drag are never in flight together. The provisional block's
      // handles are the exception: the panel is showing that very draft
      return;
    }
    this.session.startResize(e, entry, edge);
  }

  // asks the host Timeline to turn this drag into a real store update -
  // onCommitResize looks up the entry, dispatches, re-renders the entries
  // layer, and hands back the post-dispatch entry (or undefined if it's
  // gone) so this controller knows whether to keep showing handles
  onDragCommit(drag, neighbourChanges) {
    if (drag.entryId === DRAFT_ENTRY_ID) {
      this.commitDraftDrag(drag);
      return;
    }
    if (drag.edge === 'body') {
      // the click that ends this press must not open the Entry
      this.suppressClicks();
      if (drag.currentStart === drag.originalStart && neighbourChanges.length === 0) {
        // carried away and brought back: nothing to store
        this.cancelDragVisuals(drag);
        return;
      }
    }
    this.onAnnounce(dragDoneMessage(drag, this.neighboursMoved(drag, neighbourChanges)));
    const updatedEntry = this.onCommitResize(
      drag.entryId,
      { startOffsetMins: drag.currentStart, endOffsetMins: drag.currentEnd },
      neighbourChanges
    );
    if (updatedEntry) {
      // handles stay up, re-draggable, at the just-committed position -
      // no need to re-trigger long-press for a follow-up adjustment
      this.showHandles(updatedEntry);
    } else {
      this.hideHandles();
    }
  }

  // the provisional block's drag is released: its span becomes the draft (the
  // host also tells the panel), and the handles stay up on it
  commitDraftDrag(drag) {
    if (drag.edge === 'body') {
      // the click that ends this press must not count as a click on the block
      this.suppressClicks();
    }
    this.onCommitDraft({ startOffsetMins: drag.currentStart, endOffsetMins: drag.currentEnd });
    const draft = this.findEntry(DRAFT_ENTRY_ID);
    if (draft) {
      this.showHandles(draft);
    } else {
      this.hideHandles();
    }
  }

  commitDrag() {
    this.session.commit();
  }

  cancelDrag() {
    this.session.cancel();
  }

  // a drag has run into a limit: the cue, and the words for it
  onDragLimit(drag) {
    this.flashLimitCue(drag.entryId);
    if (drag.entryId !== DRAFT_ENTRY_ID) {
      this.onAnnounce(dragLimitMessage(drag));
    }
  }

  // the neighbours a committed drag changed, with which boundary moved
  neighboursMoved(drag, neighbourChanges) {
    return neighbourChanges.map((change) => {
      const was = this.findEntry(change.entryId);
      return {
        ...change,
        startMoved: change.startOffsetMins !== was?.startOffsetMins,
        endMoved: change.endOffsetMins !== was?.endOffsetMins,
      };
    });
  }

  flashLimitCue(entryId) {
    const rect = this.entriesLayer?.querySelector(`rect[data-id="${entryId}"]`);
    if (!rect) {
      return;
    }
    rect.classList.remove('resize-limit-flash');
    void rect.offsetWidth; // force reflow so re-adding the class restarts the animation mid-flash
    rect.classList.add('resize-limit-flash');
    clearTimeout(this.limitFlashTimer);
    this.limitFlashTimer = setTimeout(() => {
      rect.classList.remove('resize-limit-flash');
    }, LIMIT_FLASH_MS);
  }

  // live visual feedback while a handle is being dragged: resizes the
  // entry's actual rect/label in place (no store dispatch yet - see
  // onDragCommit) and repositions the handles, with a clock-time readout on
  // the one currently being dragged. Updates the existing handle elements'
  // attributes rather than rebuilding them (unlike renderHandles) - this
  // runs on every pointermove, and the handle being dragged holds pointer
  // capture (see DragSession.startResize), which is silently lost the instant
  // its element is removed from the DOM, breaking the rest of the drag
  renderDragFeedback(drag) {
    if (!drag) {
      return;
    }
    if (drag.entryId === DRAFT_ENTRY_ID) {
      this.onDraftFeedback({
        startOffsetMins: drag.currentStart,
        endOffsetMins: drag.currentEnd,
        atLimit: drag.atLimit,
      });
    }
    if (drag.edge === 'body') {
      this.renderMoveFeedback(drag);
      return;
    }
    this.updateEntryRectLive(drag);
    this.updateNeighbourRects(drag);
    this.updateHandlePosition('start', drag.currentStart, drag.edge === 'start', drag.atLimit);
    this.updateHandlePosition('end', drag.currentEnd, drag.edge === 'end', drag.atLimit);
  }

  // the neighbours the drag is moving the boundary of
  updateNeighbourRects(drag) {
    drag.neighbours.forEach((neighbour) =>
      this.updateEntryRectLive({
        entryId: neighbour.id,
        currentStart: neighbour.startOffsetMins,
        currentEnd: neighbour.endOffsetMins,
      })
    );
  }

  // the Entry, the neighbours it is trimming, and its handles, with the
  // Entry's new times as one readout at its start edge
  renderMoveFeedback(drag) {
    this.updateEntryRectLive(drag);
    this.updateNeighbourRects(drag);
    const times = `${formatOffsetAsClockTime(drag.currentStart)}–${formatOffsetAsClockTime(drag.currentEnd)}`;
    this.updateHandlePosition(
      'start',
      drag.currentStart,
      true,
      false,
      drag.atLimit ? t('timeline.withLimit', { text: times }) : times
    );
    this.updateHandlePosition('end', drag.currentEnd, false);
  }

  // `atLimit` adds "limit" to the dragged handle's readout, so a limit is
  // never signalled only by the flash; `label` replaces the readout text
  updateHandlePosition(edge, offsetMins, showReadout, atLimit = false, label = undefined) {
    const group = this.handlesLayer?.querySelector(`.resize-handle[data-handle-edge="${edge}"]`);
    if (!group) {
      return;
    }
    const position = offsetMins * this.getPxPerMinute();
    group
      .querySelectorAll('circle')
      .forEach((circle) => circle.setAttributeNS(null, this.axis.positionCoordAttr, position));
    let readout = group.querySelector('.resize-handle-readout');
    if (!showReadout) {
      readout?.remove();
      return;
    }
    if (!readout) {
      const crossValue = group
        .querySelector('.resize-handle-hit-area')
        ?.getAttribute(this.axis.crossCoordAttr);
      readout = this.createReadout(Number(crossValue));
      group.appendChild(readout);
    }
    readout.setAttributeNS(null, this.axis.positionAttr, position);
    const time = formatOffsetAsClockTime(offsetMins);
    readout.textContent = label ?? (atLimit ? t('timeline.withLimit', { text: time }) : time);
  }

  // the clock-time text beside a handle; the caller sets its position along
  // the axis and its text
  createReadout(crossCenter) {
    const readout = document.createElementNS(SVGNS, 'text');
    readout.setAttribute('class', 'resize-handle-readout');
    readout.setAttributeNS(null, this.axis.crossAttr, crossCenter + this.axis.readoutCrossOffset);
    readout.setAttribute('text-anchor', this.axis.readoutAnchor);
    readout.setAttribute('dominant-baseline', 'middle');
    return readout;
  }

  updateEntryRectLive({ entryId, currentStart, currentEnd }) {
    const rect = this.entriesLayer?.querySelector(`rect[data-id="${entryId}"]`);
    if (!rect) {
      return;
    }
    const pxPerMinute = this.getPxPerMinute();
    const startOffsetPx = currentStart * pxPerMinute;
    const endOffsetPx = currentEnd * pxPerMinute;
    const size = endOffsetPx - startOffsetPx;
    rect.setAttributeNS(null, this.axis.positionAttr, startOffsetPx);
    rect.setAttributeNS(null, this.axis.sizeAttr, size > 0 ? size : 20);
    const foreignObject = rect.parentElement?.querySelector('foreignObject');
    if (foreignObject) {
      foreignObject.setAttributeNS(null, this.axis.positionAttr, startOffsetPx);
      foreignObject.setAttributeNS(null, this.axis.sizeAttr, size > 0 ? size : 20);
    }
  }

  // puts every block the drag touched back to what is stored, and the handles
  // back on the Entry
  cancelDragVisuals(drag) {
    const entry = this.findEntry(drag.entryId);
    if (!entry) {
      this.hideHandles();
      return;
    }
    if (drag.entryId === DRAFT_ENTRY_ID) {
      // the provisional block goes back to its span from before the drag
      this.onDraftFeedback({ ...entry, atLimit: false });
      this.showHandles(entry);
      return;
    }
    this.updateEntryRectLive({
      entryId: drag.entryId,
      currentStart: entry.startOffsetMins,
      currentEnd: entry.endOffsetMins,
    });
    (drag.neighbours ?? []).forEach((neighbour) => {
      const stored = this.getEntries().find((other) => other.id === neighbour.id);
      if (stored) {
        this.updateEntryRectLive({
          entryId: stored.id,
          currentStart: stored.startOffsetMins,
          currentEnd: stored.endOffsetMins,
        });
      }
    });
    this.showHandles(entry);
  }

  showHandles(entry) {
    this.activeHandleEntryId = entry.id;
    this.renderHandles(entry);
    this.onHandledChange(entry.id);
  }

  hideHandles() {
    this.activeHandleEntryId = undefined;
    this.session.abandon();
    if (this.handlesLayer) {
      this.handlesLayer.innerHTML = '';
    }
    this.onHandledChange(undefined);
  }

  // a press anywhere in the document: handles stay only for a press on their
  // own Entry, one of the handles, or the details panel (which is open for the
  // very Entry being edited); every other press dismisses them
  dismissHandlesOnOutsidePress(e) {
    if (this.activeHandleEntryId === undefined || this.session.drag) {
      return;
    }
    if (this.activeHandleEntryId === DRAFT_ENTRY_ID) {
      // the provisional block's handles stay for as long as the block does: it
      // is replaced or removed by the host, not by where the next press lands
      return;
    }
    const target = e.target;
    if (target?.closest?.('.resize-handle') || target?.closest?.('el-details-panel')) {
      return;
    }
    const onActiveEntry =
      this.entriesLayer?.contains(target) &&
      Number(target.dataset?.id) === this.activeHandleEntryId;
    if (!onActiveEntry) {
      this.hideHandles();
    }
  }

  hideHandlesIfActiveFor(entryId) {
    if (this.activeHandleEntryId === entryId) {
      this.hideHandles();
    }
  }

  renderHandles(entry, { activeEdge } = {}) {
    this.handlesLayer.innerHTML = '';
    if (entry.id === DRAFT_ENTRY_ID) {
      // the provisional block is drawn in a layer above everything (CreatePreview);
      // its handles go above that, or the block would cover them
      this.handlesLayer.parentNode?.appendChild(this.handlesLayer);
    }
    const pxPerMinute = this.getPxPerMinute();
    const startOffsetPx = (entry.startOffsetMins || 0) * pxPerMinute;
    const endOffsetPx = (entry.endOffsetMins || 0) * pxPerMinute;
    this.handlesLayer.appendChild(
      this.createHandle({
        edge: 'start',
        position: startOffsetPx,
        entryId: entry.id,
        showReadout: activeEdge === 'start',
        offsetMins: entry.startOffsetMins,
      })
    );
    this.handlesLayer.appendChild(
      this.createHandle({
        edge: 'end',
        position: endOffsetPx,
        entryId: entry.id,
        showReadout: activeEdge === 'end',
        offsetMins: entry.endOffsetMins,
      })
    );
  }

  // where across the time axis an Entry's handles sit: the middle of its lane
  // (the provisional block has no lane: the middle of the row)
  crossCenterFor(entryId) {
    const box = entryId === DRAFT_ENTRY_ID ? undefined : this.getEntryCrossBox?.(entryId);
    return box ? box.start + box.size / 2 : this.crossAxisCenter;
  }

  createHandle({ edge, position, entryId, showReadout, offsetMins }) {
    const crossCenter = this.crossCenterFor(entryId);
    const group = document.createElementNS(SVGNS, 'g');
    group.setAttribute('class', 'resize-handle');
    group.setAttribute('data-handle-edge', edge);
    group.setAttribute('data-handle-entry-id', entryId);

    const hitArea = document.createElementNS(SVGNS, 'circle');
    hitArea.setAttributeNS(null, this.axis.positionCoordAttr, position);
    hitArea.setAttributeNS(null, this.axis.crossCoordAttr, crossCenter);
    hitArea.setAttributeNS(null, 'r', HANDLE_HIT_RADIUS);
    hitArea.setAttribute('class', 'resize-handle-hit-area');
    group.appendChild(hitArea);

    const grip = document.createElementNS(SVGNS, 'circle');
    grip.setAttributeNS(null, this.axis.positionCoordAttr, position);
    grip.setAttributeNS(null, this.axis.crossCoordAttr, crossCenter);
    grip.setAttributeNS(null, 'r', HANDLE_GRIP_RADIUS);
    grip.setAttribute('class', 'resize-handle-grip');
    group.appendChild(grip);

    if (showReadout) {
      const readout = this.createReadout(crossCenter);
      readout.setAttributeNS(null, this.axis.positionAttr, position);
      readout.textContent = formatOffsetAsClockTime(offsetMins);
      group.appendChild(readout);
    }

    return group;
  }
}
