import { SWITCH_DIMENSION, SHOW_PANEL } from '../../store/actionTypes';
import { registerUnsavedEditsGuard } from '../../utils/unsavedEdits';
import { dimension } from '../../config/appConfig';

// The app has ONE <el-details-panel>, in both layouts (ADR 0005). Each stack
// (TimelineStack on mobile, HorizontalTimelineStack on desktop) owns one of
// these, which:
//   - creates the panel and wires its props to whichever Timeline belongs
//     to the current Dimension
//   - gives each Timeline its panelActions (open an Entry, start one, close,
//     report a save conflict)
//   - follows the current Dimension, however it changes (a swipe, the
//     Timeline picker, a click on another row): the panel is retargeted to
//     the new Dimension and stays open or closed as it was
//   - keeps an unsaved draft per Dimension: switching away parks the
//     panel's draft, switching back restores it. A draft ends when it's
//     saved or deleted (the panel resets), or when the Diary date changes.
// Plain class, no element of its own; the stack subscribes onStoreUpdate.
export class DetailsPanelCoordinator {
  panel;
  panelActions; // what the panel registers: openEntry / openNewEntry / close / reportSaveConflict
  dimensionIndex;
  currentDate;
  drafts = new Map(); // Dimension index -> the panel's draft (its state, and what it was opened with) when it was switched away from

  // getTimeline(dimensionIndex) -> that Dimension's Timeline element
  constructor({ store, getTimeline }) {
    this.store = store;
    this.getTimeline = getTimeline;
    const { currentDimensionIndex, currentDate } = store.getState();
    this.dimensionIndex = currentDimensionIndex ?? 0;
    this.currentDate = currentDate;
  }

  // the one panel, for the current Dimension. setProps is the owning
  // stack's, so the props keys are released with it
  createPanel(setProps) {
    this.panel = document.createElement('el-details-panel');
    this.applyDimension(this.dimensionIndex);
    this.panel.setAttribute(
      'key',
      setProps(
        {
          registerPanelActions: (actions) => {
            this.panelActions = actions;
          },
          saveEntry: (entry) => this.activeTimeline()?.saveEntry(entry),
          deleteEntry: (id) => this.activeTimeline()?.deleteEntry(id),
          findNextEntryAfter: (offsetMins) => this.activeTimeline()?.findNextEntryAfter(offsetMins),
          findOverlapMessage: (times) => this.activeTimeline()?.findOverlapMessage(times),
          onNewEntryTimesChanged: (startOffsetMins, endOffsetMins) =>
            this.activeTimeline()?.syncDraftFromPanel(startOffsetMins, endOffsetMins),
        },
        true
      )
    );
    return this.panel;
  }

  // the panelActions injected into the Timeline for `dimensionIndex`
  timelineProps(dimensionIndex) {
    return {
      openEntry: (entry) => this.openFor(dimensionIndex, (actions) => actions.openEntry(entry)),
      openNewEntry: (startOffsetMins, endOffsetMins) =>
        this.openFor(dimensionIndex, (actions) =>
          actions.openNewEntry(startOffsetMins, endOffsetMins)
        ),
      setNewEntryTimes: (startOffsetMins, endOffsetMins) =>
        this.panelActions?.setNewEntryTimes?.(startOffsetMins, endOffsetMins),
      close: () => this.panelActions?.close(),
      requestClose: () => this.panelActions?.requestClose?.(),
      hasUnsavedEdits: () => this.panelActions?.hasUnsavedEdits?.() ?? false,
      focus: (options) => this.panelActions?.focus?.(options),
      askToDelete: () => this.panelActions?.askToDelete?.(),
      reportSaveConflict: (message) => this.panelActions?.reportSaveConflict(message),
    };
  }

  // makes this the one place that is asked before anything unsaved is lost
  // -> a function that stops it (the stack calls it as it goes)
  registerGuard() {
    return registerUnsavedEditsGuard((scope, proceed, onCancel) =>
      this.guard(scope, proceed, onCancel)
    );
  }

  // the Dimension whose unsaved draft `scope` would lose, if any: the one being
  // opened into (the panel's own, or one parked), or with `all`, any of them
  // (the one showing first)
  unsavedDimension({ dimensionIndex = this.dimensionIndex, all = false }) {
    const parked = (index) => this.panel?.isDraftUnsaved(this.drafts.get(index));
    if (all) {
      if (this.panel?.hasUnsavedEdits()) {
        return this.dimensionIndex;
      }
      return [...this.drafts.keys()].find(parked);
    }
    if (dimensionIndex === this.dimensionIndex) {
      return this.panel?.hasUnsavedEdits() ? dimensionIndex : undefined;
    }
    return parked(dimensionIndex) ? dimensionIndex : undefined;
  }

  // lets `proceed` go when nothing unsaved would be lost; otherwise shows the
  // draft that would be (its Dimension brought forward, the panel shown) and
  // asks, one draft at a time. Saving or discarding one goes on to the next;
  // keeping one stops the lot (`onCancel`)
  guard(scope, proceed, onCancel) {
    const index = this.unsavedDimension(scope);
    if (index === undefined) {
      proceed();
      return;
    }
    if (index !== this.dimensionIndex) {
      this.store.dispatch({ type: SWITCH_DIMENSION, payload: index }); // restores its draft
    }
    this.store.dispatch({ type: SHOW_PANEL, payload: 'details' });
    const goOn = () => this.guard(scope, proceed, onCancel);
    this.panel.showLeavePrompt({
      onSave: () => (this.panel.saveDraft() ? goOn() : onCancel?.()),
      onDiscard: () => {
        this.panel.reset();
        goOn();
      },
      onKeep: () => onCancel?.(),
    });
  }

  // makes `dimensionIndex` current (onStoreUpdate retargets the panel),
  // shows the panel, then opens what was clicked - which replaces any draft
  // that Dimension had parked
  openFor(dimensionIndex, open) {
    this.store.dispatch({ type: SWITCH_DIMENSION, payload: dimensionIndex });
    this.store.dispatch({ type: SHOW_PANEL, payload: 'details' });
    open(this.panelActions);
  }

  onStoreUpdate() {
    const { currentDimensionIndex, currentDate } = this.store.getState();
    if (currentDate !== this.currentDate) {
      // drafts belong to a date; each Timeline also drops its selection
      this.currentDate = currentDate;
      this.drafts.clear();
      this.panelActions?.close();
    }
    if (currentDimensionIndex !== undefined && currentDimensionIndex !== this.dimensionIndex) {
      this.switchTo(currentDimensionIndex);
    }
  }

  activeTimeline() {
    return this.getTimeline(this.dimensionIndex);
  }

  switchTo(dimensionIndex) {
    this.parkDraft();
    this.dimensionIndex = dimensionIndex;
    this.applyDimension(dimensionIndex);
    // ActivityPicker reads its Dimension once, at construction, so the
    // panel's content is rebuilt for the new one
    this.panel?.reset();
    this.restoreDraft();
  }

  applyDimension(dimensionIndex) {
    const dimensionData = dimension(dimensionIndex);
    this.panel?.setAttribute('dimensionindex', dimensionIndex);
    this.panel?.setAttribute('heading', dimensionData?.description ?? '');
    this.panel?.setAttribute('instruction', dimensionData?.instruction ?? '');
  }

  // the panel's draft is what it holds and what it was opened with (so a
  // restored draft is still known to be unsaved, or not)
  parkDraft() {
    const draft = this.panel?.getDraft();
    if (draft) {
      this.drafts.set(this.dimensionIndex, draft);
    } else {
      this.drafts.delete(this.dimensionIndex);
    }
  }

  restoreDraft() {
    const draft = this.drafts.get(this.dimensionIndex);
    if (!draft || !this.panel) {
      return;
    }
    this.drafts.delete(this.dimensionIndex);
    this.panel.restoreDraft(draft);
  }
}
