import { TinyBase } from '../base';
import { ADD_TIMELINE, HIDE_PANEL } from '../../store/actionTypes';
import { EntryResizeController } from './entryResizeController';
import { EntryCreateController } from './entryCreateController';
import { CreatePreview } from './createPreview';
import { DRAFT_ENTRY_ID } from './draftSpan';
import { TimelineKeyboard } from './timelineKeyboard';
import { isDayOutsideRestriction, stepDay, goToToday, stepDimension } from '../../utils/navigation';
import { clampCreateSpan, getNowLimitOffsetMins, limitReason, noRoomReason } from './createSpan';
import { newEntryMessage, noRoomMessage } from './createAnnouncement';
import { endKeyboardStatus } from './keyboardStatus';
import { EntryCommands, formatOverlapMessage } from './entryCommands';
import { assignLanes, laneBox } from './entryLanes';
import { SVGNS, MINUTES_PER_DAY, MIN_ENTRY_DURATION_MINS } from './timelineConstants';
import { guardUnsavedEdits } from '../../utils/unsavedEdits';
import { dimension, dimensions } from '../../config/appConfig';
import { isDiaryViewOnly } from '../../utils/viewOnly';
import { announce } from '../../utils/announce';
import { t } from '../../i18n/i18n';

const INDEX = 'index';

// a stable shared reference, so a not-yet-touched Dimension/date compares
// === equal to itself across store updates
export const EMPTY_ENTRIES = [];

// Everything one Dimension's Timeline does regardless of layout: reading its
// Entries from the store, click routing (select an Entry / start a new one),
// long-press-to-resize via EntryResizeController, press-and-drag to create via
// EntryCreateController, and saving/deleting via EntryCommands. See docs/adr/0003-one-timeline-base-for-both-layouts.md.
//
// A subclass supplies the layout:
//   static templateId       the <template> its SVG is cloned from
//   static axis             Y_AXIS or X_AXIS (entryResizeController.js)
//   static crossAxisCenter  where resize handles sit across the time axis
//   static crossAxisBox     { start, size }: where an Entry block sits across it
//   getPxPerMinute()        time-axis scale
//   drawEntries()           draws this.entries (see entryBlocks.js); callers use
//                           renderEntries(), which keeps keyboard focus across it
//   updateState()           what a store update redraws
// and may extend connectedCallback and getChildElementReferences. Its
// panelActions are always injected as props by the stack that owns the one
// shared details panel (DetailsPanelCoordinator, ADR 0005).
export class BaseTimeline extends TinyBase {
  // the SVG and (for Timeline) the details panel are built once and kept
  // across a DOM move - see TinyBase.connectedCallback
  static renderOnce = true;

  store = super.getStore();
  fragment;
  timeLineElement;
  entriesLayer;
  handlesLayer;
  entries = [];
  panelActions; // openEntry / openNewEntry / close / reportSaveConflict
  selectedID; // the Entry open in the details panel, if any
  dimensionIndex;
  currentDate;
  resizeController; // owns the long-press/drag/resize-handle pipeline
  createController; // owns the press-and-drag-to-create gesture
  createPreview; // the provisional block shown while a new Entry is open
  draft; // { startOffsetMins, endOffsetMins } of that block once painted: it has handles and can be moved
  keyboard; // keyboard access: roving focus, names, Enter (timelineKeyboard.js)
  entryCommands;

  constructor() {
    super();
    this.fragment = document.getElementById(this.constructor.templateId).content.cloneNode(true);
    this.entryCommands = new EntryCommands({
      store: this.store,
      getDimensionIndex: () => this.dimensionIndex,
      getCurrentDate: () => this.currentDate,
      getEntries: () => this.entries,
    });
  }

  connectedCallback() {
    const state = this.store.getState();
    this.dimensionIndex = Number(this.getAttribute(INDEX));
    this.currentDate = state.currentDate;
    const timeline = state.diaries[this.currentDate]?.timelines[this.dimensionIndex];
    if (!Array.isArray(timeline)) {
      this.store.dispatch({
        type: ADD_TIMELINE,
        payload: { dimensionIndex: this.dimensionIndex, date: this.currentDate },
      });
    } else {
      this.entries = timeline;
    }
    super.connectedCallback();
    // injected by the stack, whose one shared panel (ADR 0005) it opens
    this.panelActions = this.props;
    // one subscription, calling the three reactions in this order - their
    // relative order matters (the preview and keyboard focus read what
    // updateState has just redrawn), so it is stated here rather than left
    // to the store's notify order of three separate subscriptions
    this.registerCleanup(
      this.store.subscribe(() => {
        this.updateState();
        this.syncCreatePreview();
        this.syncKeyboardFocus();
      })
    );
    this.getChildElementReferences();

    this.listen(document, 'keydown', (e) => this.onGlobalKeyDown(e));
    // first, before the panel's own Escape (focus may be in the panel): an
    // Escape in the middle of a drag is for the drag alone
    this.listen(document, 'keydown', (e) => this.onEscapeDuringDrag(e), true);
    this.resizeController = this.createResizeController();
    this.registerCleanup(() => this.resizeController.destroy());
    this.createPreview = new CreatePreview({
      container: this.entriesLayer?.parentNode ?? this.timeLineElement,
      axis: this.constructor.axis,
      getPxPerMinute: () => this.getPxPerMinute(),
      crossBox: this.constructor.crossAxisBox,
      onHide: () => this.clearDraft(),
    });
    this.createController = this.createCreateController();
    this.registerCleanup(() => this.createController.destroy());
    this.keyboard = this.createKeyboard();
    this.registerCleanup(() => this.keyboard.destroy());
    this.assignEventHandlers();
    this.renderEntries();
  }

  // no attributeChangedCallback: `index` is read once, in connectedCallback
  // (into dimensionIndex) - a Timeline never changes Dimension after
  // creation, and nothing reads a mirrored property (TimelineStack reads the
  // attribute itself, see its scrollsnapchange handler)

  render() {
    this.appendChild(this.fragment);
  }

  // The SVG's parts are named with data-part, not id: one Timeline is
  // mounted per Dimension, each cloning the same template, so an id would be
  // repeated in the document (#170)
  getChildElementReferences() {
    this.timeLineElement = this.querySelector('svg');
    this.entriesLayer = this.part('events');
    // real markup (index.html) always has this above #events; test fixtures
    // that build a minimal <svg> don't, so fall back to creating it -
    // appended last so it renders above entries either way
    this.handlesLayer = this.part('drag-handles');
    if (!this.handlesLayer) {
      this.handlesLayer = document.createElementNS(SVGNS, 'g');
      this.handlesLayer.setAttribute('data-part', 'drag-handles');
      (this.entriesLayer?.parentNode ?? this.timeLineElement).appendChild(this.handlesLayer);
    }
  }

  // the element named data-part="<name>" in this Timeline's SVG
  part(name) {
    return this.timeLineElement.querySelector(`[data-part="${name}"]`);
  }

  createResizeController() {
    return new EntryResizeController({
      svg: this.timeLineElement,
      entriesLayer: this.entriesLayer,
      handlesLayer: this.handlesLayer,
      getEntries: () => this.entries,
      getDraft: () => this.draft,
      onCommitDraft: (span) => this.commitDraft(span),
      onDraftFeedback: (span) => this.createPreview.show(span),
      isSingleChoiceDimension: () => this.isSingleChoiceDimension,
      getCurrentDate: () => this.currentDate,
      isPanelOpen: () => this.store.getState().uipanel === 'details',
      clientToSvgCoord: (clientX, clientY) => this.clientToSvgCoord(clientX, clientY),
      calculateTheTimeSlotClicked: (coord) => this.calculateTheTimeSlotClicked(coord),
      axis: this.constructor.axis,
      getPxPerMinute: () => this.getPxPerMinute(),
      crossAxisCenter: this.constructor.crossAxisCenter,
      getEntryCrossBox: (id) => this.entryCrossBox(id),
      onCommitResize: (entryId, span, neighbourChanges) =>
        this.commitEntryChange(entryId, span, neighbourChanges),
      onHandledChange: () => this.markSelectedEntry(),
      onAnnounce: (text) => endKeyboardStatus(text),
    });
  }

  // stores a drag or a keyboard grab of an Entry: its new span, and the
  // Entries that gave way to it ([{ entryId, startOffsetMins, endOffsetMins }]),
  // as one change -> the Entry as stored afterwards, or undefined if it is gone
  commitEntryChange(entryId, { startOffsetMins, endOffsetMins }, neighbourChanges = []) {
    const entry = this.entries.find((entry) => entry.id === entryId);
    if (!entry) {
      return undefined;
    }
    // the neighbours that gave way, still present in this Timeline
    const neighbours = neighbourChanges
      .map((change) => ({
        change,
        neighbour: this.entries.find((other) => other.id === change.entryId),
      }))
      .filter(({ neighbour }) => neighbour);
    this.selectedID = entryId;
    if (neighbours.length > 0) {
      // the Entry and the ones that gave way change together
      this.entryCommands.updateMany([
        { id: entryId, entry: { ...entry, startOffsetMins, endOffsetMins } },
        ...neighbours.map(({ change, neighbour }) => ({
          id: neighbour.id,
          entry: {
            ...neighbour,
            startOffsetMins: change.startOffsetMins,
            endOffsetMins: change.endOffsetMins,
          },
        })),
      ]);
      this.selectedID = undefined;
    } else {
      this.updateEntry({ ...entry, startOffsetMins, endOffsetMins });
    }
    this.renderEntries();
    return this.entries.find((entry) => entry.id === entryId);
  }

  createCreateController() {
    return new EntryCreateController({
      svg: this.timeLineElement,
      preview: this.createPreview,
      getEntries: () => this.entries,
      isSingleChoiceDimension: () => this.isSingleChoiceDimension,
      getCurrentDate: () => this.currentDate,
      clientToSvgCoord: (clientX, clientY) => this.clientToSvgCoord(clientX, clientY),
      calculateTheTimeSlotClicked: (coord) => this.calculateTheTimeSlotClicked(coord),
      onCreate: (span, anchorMins, pointerType) =>
        this.startNewEntry(span, anchorMins, pointerType),
      onPaintStart: () => this.clearDraft(),
      isOnDraft: (e) => this.resizeController.isDraftBodyPress(e),
    });
  }

  createKeyboard() {
    const keyboard = new TimelineKeyboard({
      svg: this.timeLineElement,
      entriesLayer: this.entriesLayer,
      slotContainer: this.entriesLayer?.parentNode ?? this.timeLineElement,
      axis: this.constructor.axis,
      getPxPerMinute: () => this.getPxPerMinute(),
      crossBox: this.constructor.crossAxisBox,
      getEntries: () => this.entries,
      getDimensionName: () => dimension(this.dimensionIndex)?.name ?? '',
      isPanelOpen: () => this.store.getState().uipanel === 'details',
      getEntryCrossBox: (id) => this.entryCrossBox(id),
      isSingleChoice: () => this.isSingleChoiceDimension,
      getNowLimitMins: () => getNowLimitOffsetMins(this.currentDate),
      isViewOnly: () => this.viewOnly,
      onViewOnly: () => this.refuseIfViewOnly(),
      onOpenEntry: (entry) => this.openEntryFromKeyboard(entry),
      onDeleteEntry: (entry) => this.deleteEntryFromKeyboard(entry),
      onCreateAt: (anchorMins) => this.createAtFromKeyboard(anchorMins),
      onShortcut: (shortcut) => this.onShortcut(shortcut),
      // a grab draws its blocks live, as a handle drag does, and stores nothing until confirmed
      onPreview: (spans) =>
        spans.forEach(({ id, startOffsetMins, endOffsetMins }) =>
          this.resizeController.updateEntryRectLive({
            entryId: id,
            currentStart: startOffsetMins,
            currentEnd: endOffsetMins,
          })
        ),
      onRestore: () => this.renderEntries(),
      onCommit: (entryId, span, neighbourChanges) =>
        this.commitEntryChange(entryId, span, neighbourChanges),
    });
    keyboard.connect();
    return keyboard;
  }

  // a shortcut key on this Timeline: the same as the control it is a shortcut
  // for (utils/navigation.js is what both call)
  onShortcut(shortcut) {
    switch (shortcut) {
      case 'previous-dimension':
        this.goToDimension(-1);
        break;
      case 'next-dimension':
        this.goToDimension(1);
        break;
      case 'previous-day':
        stepDay(this.store, -1);
        break;
      case 'next-day':
        stepDay(this.store, 1);
        break;
      case 'today':
        goToToday(this.store);
        break;
    }
  }

  // the previous or next Dimension from this Timeline's, with focus on its
  // Timeline: focus left on this one would be off-screen on a phone, whose
  // strip scrolls to the new Dimension
  goToDimension(direction) {
    const next = stepDimension(this.store, direction, dimensions().length, this.dimensionIndex);
    document.querySelector(`${this.localName}[index="${next}"]`)?.focusTimeline?.();
  }

  // puts keyboard focus on this Timeline's current stop
  focusTimeline() {
    this.keyboard?.focusCursor();
  }

  // A completed Diary under a weekday_weekend day restriction can be looked at
  // but not changed (utils/viewOnly.js). The store refuses the changes anyway;
  // this is what stops a gesture starting and tells the Respondent why
  get viewOnly() {
    return this.isComplete || this.isOutsideRestriction;
  }

  get isComplete() {
    return isDiaryViewOnly(this.store.getState().diaries?.[this.currentDate]);
  }

  // The Respondent can be left showing a day the study does not allow, when no
  // day can be opened (the cut-off has passed, a fixed day has not arrived). It
  // is shown but cannot be changed (#310)
  get isOutsideRestriction() {
    return isDayOutsideRestriction(this.store, this.currentDate);
  }

  // -> whether the Diary cannot be changed, saying why (politely, in words) when so
  refuseIfViewOnly() {
    if (!this.viewOnly) {
      return false;
    }
    announce(t(this.isComplete ? 'timeline.viewOnly' : 'timeline.notPermitted'));
    return true;
  }

  // Enter on an Entry: the same as clicking it, then focus goes into the panel
  openEntryFromKeyboard(entry) {
    this.openEntryGuarded(entry, () => this.panelActions.focus?.());
  }

  // Delete or Backspace on an Entry: it opens in the panel and the panel asks
  // "Delete this entry?" with Keep it focused, as its Delete button does
  deleteEntryFromKeyboard(entry) {
    this.openEntryGuarded(entry, () => this.panelActions.askToDelete?.());
  }

  // opens an Entry in the panel once nothing unsaved would be lost by it (the
  // Respondent is asked first if it would): the Timeline's own selection and
  // block change only then
  openEntryGuarded(entry, afterOpen) {
    if (this.refuseIfViewOnly()) {
      return;
    }
    guardUnsavedEdits({ dimensionIndex: this.dimensionIndex }, () => {
      this.createPreview.hide(); // opening an Entry ends any new-Entry block
      this.keyboard?.clearReturn(); // (Enter arms it again, once this has returned)
      this.selectedID = entry.id;
      this.panelActions.openEntry(entry);
      this.resizeController.showHandles(entry);
      afterOpen?.();
    });
  }

  // what follows opening an Entry with a pointer (#421), the same as for a new
  // block (startNewEntry): focus moves into the panel, without opening the
  // Activity list, and comes back to the Entry when it closes, with no focus
  // ring. A tap (pointerType 'touch') leaves focus alone: it would raise the
  // on-screen keyboard -> a function for openEntryGuarded, or undefined
  focusAfterPointerOpen(entry, pointerType) {
    if (pointerType === 'touch') {
      return undefined;
    }
    return () => {
      this.panelActions.focus?.({ openList: false });
      this.keyboard?.armReturn(entry.startOffsetMins, { pointer: true });
    };
  }

  // Enter on an empty slot: the same as clicking it -> whether anything opened
  createAtFromKeyboard(anchorMins) {
    if (this.refuseIfViewOnly()) {
      return false;
    }
    const span = this.defaultSpanAt(anchorMins);
    if (!span) {
      this.refuseNewEntry(anchorMins);
      return false;
    }
    this.startNewEntry(span, anchorMins);
    this.panelActions.focus?.();
    return true;
  }

  // the block a plain click or Enter makes at a slot: the default length, as
  // much of it as fits -> a span, or null when there is no room at all
  defaultSpanAt(anchorMins) {
    return clampCreateSpan({
      anchorMins,
      entries: this.entries,
      singleChoice: this.isSingleChoiceDimension,
      nowLimitMins: getNowLimitOffsetMins(this.currentDate),
    });
  }

  // the panel closing hands keyboard focus back to the Timeline (if it was a
  // keyboard that opened it)
  syncKeyboardFocus() {
    if (this.store.getState().uipanel !== 'details') {
      this.keyboard?.panelClosed();
    }
  }

  // opens the details panel for a new Entry spanning `span`, and keeps a
  // provisional block on the Timeline until the panel closes (saved or not)
  // anchorMins: the slot the gesture began on, so a limit can be named.
  // pointerType: what made it - 'mouse', 'pen' or '' (a click with no pointer
  // behind it, as assistive technology sends) move focus into the panel, like
  // Enter on a slot does, and bring it back to the Timeline when the panel
  // closes; 'touch' does not (it would raise the on-screen keyboard);
  // undefined is the keyboard path, which looks after focus itself
  startNewEntry({ startOffsetMins, endOffsetMins, atLimit }, anchorMins, pointerType) {
    if (this.refuseIfViewOnly()) {
      return;
    }
    // only once nothing unsaved would be lost by it: the block and the
    // selection change then, not before
    guardUnsavedEdits({ dimensionIndex: this.dimensionIndex }, () => {
      // clear anything left over from an edit opened but never saved/deleted
      this.selectedID = undefined;
      this.panelActions.openNewEntry(startOffsetMins, endOffsetMins);
      // after opening: the panel's own store updates run first, and
      // syncCreatePreview hides the block unless the panel is showing
      this.createPreview.show({ startOffsetMins, endOffsetMins, atLimit });
      this.setDraft({ startOffsetMins, endOffsetMins });
      this.announceNewEntry({ startOffsetMins, endOffsetMins, atLimit }, anchorMins);
      if (pointerType !== undefined && pointerType !== 'touch') {
        this.panelActions.focus?.({ openList: false });
        this.keyboard?.armReturn(startOffsetMins, { pointer: true });
      }
    });
  }

  // says the new block ("New entry 09:10 to 09:40, 30 minutes."), and what cut
  // it short, in the polite status bar (create-entry flow, Accessibility)
  announceNewEntry(span, anchorMins) {
    const limit =
      anchorMins === undefined
        ? undefined
        : limitReason({
            anchorMins,
            span,
            entries: this.entries,
            singleChoice: this.isSingleChoiceDimension,
            nowLimitMins: getNowLimitOffsetMins(this.currentDate),
          });
    endKeyboardStatus(newEntryMessage(span, limit));
  }

  // a click or Enter on a slot that cannot hold a block: the flash on the
  // Timeline, and the reason said
  refuseNewEntry(anchorMins) {
    this.createPreview.flashNoRoom(anchorMins);
    endKeyboardStatus(
      noRoomMessage(
        noRoomReason({ anchorMins, nowLimitMins: getNowLimitOffsetMins(this.currentDate) })
      )
    );
  }

  // the provisional block is now this span, with handles: the Respondent can
  // go on adjusting it by pointer while the panel is open
  setDraft({ startOffsetMins, endOffsetMins }) {
    this.draft = { startOffsetMins, endOffsetMins };
    this.keyboard?.moveReturn(startOffsetMins);
    this.resizeController.showHandles({ id: DRAFT_ENTRY_ID, ...this.draft });
  }

  // the provisional block is gone (replaced, saved, or the panel closed)
  clearDraft() {
    this.draft = undefined;
    this.resizeController.hideHandlesIfActiveFor(DRAFT_ENTRY_ID);
  }

  // a drag of the provisional block was released: the panel takes the new times
  commitDraft(span) {
    this.createPreview.show({ ...span, atLimit: false });
    this.setDraft(span);
    this.panelActions.setNewEntryTimes?.(span.startOffsetMins, span.endOffsetMins);
    this.announceNewEntry(span);
  }

  // the panel's start or end field changed: the block follows (when the times
  // make a block at all)
  syncDraftFromPanel(startOffsetMins, endOffsetMins) {
    if (!this.draft || this.resizeController.activeDrag) {
      return;
    }
    const valid =
      Number.isFinite(startOffsetMins) &&
      Number.isFinite(endOffsetMins) &&
      startOffsetMins >= 0 &&
      endOffsetMins <= MINUTES_PER_DAY &&
      endOffsetMins - startOffsetMins >= MIN_ENTRY_DURATION_MINS;
    if (!valid) {
      return;
    }
    this.createPreview.show({ startOffsetMins, endOffsetMins, atLimit: false });
    this.setDraft({ startOffsetMins, endOffsetMins });
  }

  // the provisional block belongs to the new-Entry panel session: it goes
  // when the panel closes, moves to another Dimension or Diary date, or
  // opens something else. Never while the Respondent is still painting it.
  syncCreatePreview() {
    if (!this.createPreview?.isShowing || this.createController?.activeDrag) {
      return;
    }
    const state = this.store.getState();
    const stillOpen =
      state.uipanel === 'details' &&
      state.currentDimensionIndex === this.dimensionIndex &&
      state.currentDate === this.currentDate;
    if (!stillOpen) {
      this.createPreview.hide();
    }
  }

  // redraws the Entries, keeping keyboard focus where it was (a redraw
  // replaces every block, and focus on a removed element is lost)
  renderEntries() {
    this.keyboard?.beforeRender();
    this.lanes = assignLanes(this.entries);
    this.drawEntries();
    this.markSelectedEntry();
    this.keyboard?.afterRender();
  }

  // where an Entry's block sits across the time axis: its lane, when it
  // overlaps others on a multiple-choice Dimension (#424), else the whole row
  entryCrossBox(id) {
    return laneBox(this.constructor.crossAxisBox, this.lanes?.get(id));
  }

  // the selected Entry is the one with its edge handles showing: opened in the
  // panel, or just saved or moved (edit-entry flow, state 3 and 5). Marked for
  // assistive technology (aria-current) and for sight (the "selected" class)
  // on its block; a redraw replaces every block, so this follows each one (#422)
  markSelectedEntry() {
    const handled = this.resizeController?.activeHandleEntryId;
    const selected = handled === DRAFT_ENTRY_ID ? undefined : handled;
    this.entriesLayer?.querySelectorAll('rect[data-id]').forEach((rect) => {
      const isSelected = selected !== undefined && Number(rect.dataset.id) === selected;
      rect.classList.toggle('selected', isSelected);
      if (isSelected) {
        rect.setAttribute('aria-current', 'true');
      } else {
        rect.removeAttribute('aria-current');
      }
    });
  }

  // reads this Timeline's Entries for the current Diary date from the store
  // -> whether the date changed since the last read
  syncEntriesFromStore(state) {
    const dateChanged = state.currentDate !== this.currentDate;
    this.currentDate = state.currentDate;
    this.entries = state.diaries[this.currentDate]?.timelines[this.dimensionIndex] ?? EMPTY_ENTRIES;
    if (dateChanged) {
      this.keyboard?.dateChanged(); // keeps the place in the day on the new day's Entries
    }
    return dateChanged;
  }

  // Entry ids are only unique within one date's Timeline - every date has
  // an entry 0 - so a selection carried across a date switch would point
  // Save/Delete at a different date's entry that happens to share its id
  dropSelectionFromPreviousDate() {
    if (this.selectedID === undefined) {
      return;
    }
    this.selectedID = undefined;
    this.panelActions?.close();
  }

  // the 10-minute slot a time-axis position (in SVG user units) falls in
  calculateTheTimeSlotClicked(coord) {
    return Math.floor(coord / (this.getPxPerMinute() * 10)) * 10;
  }

  // converts a pointer's screen coordinates into this SVG's own user
  // coordinate along the time axis, accounting for the viewBox and any CSS
  // transforms on ancestors (e.g. the wrapper part's translateX), rather than
  // assuming 1 CSS px === 1 viewBox unit - which breaks whenever the SVG
  // renders narrower than its viewBox (seen on a real device, Chrome, under
  // zoom/text-scaling)
  clientToSvgCoord(clientX, clientY) {
    const coord = this.constructor.axis.positionAttr; // 'x' or 'y'
    const client = { x: clientX, y: clientY };
    const svg = this.timeLineElement;
    if (typeof svg?.createSVGPoint !== 'function' || typeof svg.getScreenCTM !== 'function') {
      return client[coord]; // no SVG geometry support (e.g. a test environment)
    }
    const ctm = svg.getScreenCTM();
    if (!ctm) {
      return client[coord];
    }
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    return point.matrixTransform(ctm.inverse())[coord];
  }

  // once per connection: the SVG outlives a disconnect (renderOnce), so its
  // listeners are removed on disconnect and added again on reconnect
  assignEventHandlers() {
    const svg = this.timeLineElement;
    this.listen(svg, 'click', (e) => this.onTimelineClick(e));
    this.listen(svg, 'keydown', (e) => this.keyboard.onKeyDown(e));
    this.listen(svg, 'focusin', (e) => this.keyboard.onFocusIn(e));
    this.listen(svg, 'focusout', (e) => this.keyboard.onFocusOut(e));
    // the focus ring is for keyboard users: any key says that's who this is,
    // any press says it is a pointer (capture: before anything else reacts)
    this.listen(document, 'keydown', () => this.keyboard.noteInput(true), true);
    this.listen(document, 'pointerdown', () => this.keyboard.noteInput(false), true);
    // a press outside the handled Entry, its handles and the details panel
    // dismisses the handles - including a press on another Timeline or the
    // page, which the SVG's own listeners never see
    this.listen(
      document,
      'pointerdown',
      (e) => this.resizeController.dismissHandlesOnOutsidePress(e),
      true
    );
    // each controller acts only on its own kind of press (an Entry or a
    // handle -> resize; empty time -> create)
    this.listen(svg, 'pointerdown', (e) => {
      // a press only starts a drag (create, move, resize) on a Diary that can be
      // changed; on a view-only one a click still says why (onTimelineClick)
      if (this.viewOnly) {
        return;
      }
      this.resizeController.onEntryPointerDown(e);
      this.createController.onPointerDown(e);
    });
    this.listen(svg, 'pointermove', (e) => {
      this.resizeController.onEntryPointerMove(e);
      this.createController.onPointerMove(e);
    });
    this.listen(svg, 'pointerup', (e) => {
      this.resizeController.handlePointerUp(e);
      this.createController.handlePointerUp(e);
    });
    this.listen(svg, 'pointercancel', (e) => {
      this.resizeController.handlePointerCancel(e);
      this.createController.handlePointerCancel(e);
    });
    // belt-and-braces against the scrollable stack panning during a touch
    // drag. touch-action:none (on the handle, and for the drag's duration
    // the whole SVG - see startHandleDrag/timeline.css) is the primary
    // defense, but Chromium sometimes doesn't honour it on the very first
    // touch on a freshly-inserted SVG shape (its touch-action hit regions
    // can be a frame stale right after a DOM insert). A non-passive
    // touchstart/touchmove preventDefault() forces main-thread arbitration
    // and is honoured regardless - Pointer Events alone weren't enough (a
    // pointercancel fired on the first drag after a fresh long-press)
    this.listen(
      svg,
      'touchstart',
      (e) => {
        if (!this.viewOnly) {
          this.resizeController.handleTouchStart(e);
        }
      },
      { passive: false }
    );
    this.listen(
      svg,
      'touchmove',
      (e) => {
        this.resizeController.handleTouchMove(e);
        this.createController.handleTouchMove(e);
      },
      { passive: false }
    );
  }

  // thin delegating wrappers onto EntryResizeController, kept so the
  // element stays the single entry point callers (and tests) use
  onEntryPointerDown(e) {
    this.resizeController.onEntryPointerDown(e);
  }

  onEntryPointerMove(e) {
    this.resizeController.onEntryPointerMove(e);
  }

  commitDrag() {
    this.resizeController.commitDrag();
  }

  cancelDrag() {
    this.resizeController.cancelDrag();
  }

  get activeDrag() {
    return this.resizeController.activeDrag;
  }

  get activeHandleEntryId() {
    return this.resizeController.activeHandleEntryId;
  }

  onEscapeDuringDrag(e) {
    if (
      e.key !== 'Escape' ||
      !(this.resizeController.activeDrag || this.createController.activeDrag)
    ) {
      return;
    }
    this.resizeController.handleGlobalKeyDown(e);
    this.createController.handleGlobalKeyDown(e);
    e.preventDefault();
    e.stopPropagation();
  }

  onGlobalKeyDown(e) {
    // (not `||`: both controllers get to see the key)
    const cancelledDrag = [
      this.resizeController.handleGlobalKeyDown(e),
      this.createController.handleGlobalKeyDown(e),
    ].includes(true);
    if (!cancelledDrag && this.isEscapeForDraft(e)) {
      e.preventDefault();
      this.panelActions.requestClose?.();
    }
  }

  // Escape with the new-entry block showing cancels it, wherever focus is on
  // the page (create-entry flow, state 8). Not when something else took the
  // key (a grab, a drag, an open dialog) and not from inside the panel, which
  // has its own Escape rules (the activity list, the unsaved-changes question).
  isEscapeForDraft(e) {
    return (
      e.key === 'Escape' &&
      this.draft !== undefined &&
      !e.defaultPrevented &&
      !e.target?.closest?.('el-details-panel, dialog')
    );
  }

  onTimelineClick(e) {
    if (e.target?.closest?.('.resize-handle')) {
      // a click landing on a handle itself is never a normal timeline click
      return;
    }
    if (this.resizeController.consumeSuppressedClick()) {
      return;
    }
    if (this.createController.consumeSuppressedClick()) {
      return; // the click that ended a drag-to-create
    }
    if (this.resizeController.isDraftBodyPress(e)) {
      return; // a click on the provisional block leaves it as it is
    }
    // handles are dismissed by the document-level pointerdown (see
    // assignEventHandlers), so a click on the handled Entry keeps them
    const elementId = e.target?.dataset?.id;
    if (elementId !== undefined) {
      const entryId = Number(elementId);
      // a miss covers both a malformed id (NaN never matches) and a stale
      // one - this.entries can change (another surface, a date switch)
      // between rendering a block and it being clicked
      const entry = this.entries.find((entry) => entry.id === entryId);
      if (!entry) {
        console.error('Problem with identifying entry from click', e.target);
        return;
      }
      this.openEntryGuarded(entry, this.focusAfterPointerOpen(entry, e.pointerType ?? ''));
    } else {
      // only a click in the gridline zone starts a new Entry
      if (e.target.dataset?.part !== 'gridline-zone') {
        return;
      }
      // a plain click or tap: a default-length block from the clicked slot,
      // as much of it as fits
      const svgCoord = this.clientToSvgCoord(e.clientX, e.clientY);
      const anchorMins = this.calculateTheTimeSlotClicked(svgCoord >= 0 ? svgCoord : 0);
      const span = this.defaultSpanAt(anchorMins);
      if (!span) {
        this.refuseNewEntry(anchorMins);
        return;
      }
      this.startNewEntry(span, anchorMins, e.pointerType ?? '');
    }
  }

  get isSingleChoiceDimension() {
    return this.entryCommands.isSingleChoiceDimension;
  }

  findNextEntryAfter(afterOffsetMins) {
    return this.entryCommands.findNextEntryAfter(afterOffsetMins, this.selectedID);
  }

  // what the times in the panel would overlap, in words, or undefined: the panel
  // asks as the times change, so Save is off while they do (#423); saveEntry
  // still checks, as the last line
  findOverlapMessage({ startOffsetMins, endOffsetMins }) {
    if (typeof startOffsetMins !== 'number' || typeof endOffsetMins !== 'number') {
      return undefined;
    }
    const conflict = this.entryCommands.findConflict(
      { startOffsetMins, endOffsetMins },
      this.selectedID
    );
    return conflict ? formatOverlapMessage(conflict) : undefined;
  }

  createEntry(entry) {
    return this.entryCommands.create(entry);
  }

  // updates the selected Entry, and clears the selection
  updateEntry(entry) {
    this.entryCommands.update(this.selectedID, entry);
    this.selectedID = undefined;
  }

  deleteEntry(id) {
    const start = this.entries.find((entry) => entry.id === id)?.startOffsetMins;
    this.resizeController.hideHandlesIfActiveFor(id);
    if (!this.entryCommands.remove(id)) {
      return;
    }
    this.store.dispatch({ type: HIDE_PANEL });
    this.selectedID = undefined;
    this.panelActions.close();
    this.renderEntries();
    // the panel (and the Delete button that was pressed) has gone, so focus
    // would be lost: it goes to the empty slot where the Entry was
    if (start !== undefined) {
      this.keyboard?.focusAt(start);
    }
  }

  saveEntry(entry) {
    // the details panel already keeps Save disabled for these (#162)
    const durationProblem = this.entryCommands.findDurationProblem(entry);
    if (durationProblem) {
      this.panelActions.reportSaveConflict(durationProblem);
      return;
    }
    const conflict = this.entryCommands.findConflict(entry, this.selectedID);
    if (conflict) {
      this.panelActions.reportSaveConflict(formatOverlapMessage(conflict));
      return;
    }
    let newEntryId;
    if (this.selectedID === undefined) {
      newEntryId = this.createEntry(entry);
    } else {
      this.updateEntry(entry);
    }
    this.store.dispatch({ type: HIDE_PANEL });
    this.panelActions.close();
    this.renderEntries();
    if (newEntryId !== undefined) {
      const createdEntry = this.entries.find((entry) => entry.id === newEntryId);
      if (createdEntry) {
        this.resizeController.showHandles(createdEntry);
      }
    }
  }
}
