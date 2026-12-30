# Flow: Move and resize

## Trigger

The Respondent drags an Entry block's body to move it in time, or drags one of its two edges (start or end) to change its length. Touch: long-press (~500 ms) arms the block, then drag. Keyboard: see [keyboard-interaction](keyboard-interaction.md).

## States

1. **Idle / selected**: selected Entry shows start and end handles. ![Selected](../screens/move-resize/01-selected.png)
2. **Armed (touch)**: after long-press the block lifts visibly and haptic/aria feedback confirms. ![Armed](../screens/move-resize/02-armed.png)
3. **Moving**: dragging the body shifts the whole Entry, keeping its duration, snapped to 10 minutes, with a live start-end readout. Adjoining Entries on single-choice Dimensions adjust live (see rules). ![Moving](../screens/move-resize/03-moving.png)
4. **Resizing**: dragging an edge changes that boundary only; the adjoining Entry's facing boundary moves with it so there is no gap and no overlap. Dragging into a gap simply extends into the gap. ![Resizing](../screens/move-resize/04-resizing.png)
5. **Limit reached**: the drag stops where a neighbour would fall under 10 minutes, where the dragged Entry would fall under 10 minutes, at the day edges, or at "now" on the current day. Signalled visibly and by text. ![Limit](../screens/move-resize/05-limit.png)
6. **Committed**: release applies the change as one step, and the handles stay up at the new position. ![Committed](../screens/move-resize/06-committed.png)
7. **Cancelled**: Escape or pointer cancel during a drag restores every affected Entry exactly. ![Cancelled](../screens/move-resize/07-cancelled.png)

## Rules (single-choice Dimensions)

- Resize edge: the neighbour that shares the boundary is trimmed or extended to match; a neighbour is never shrunk below 10 minutes and never deleted. If no neighbour touches the edge (a gap), nothing else changes: the edge can be dragged across the gap, and stops where the next Entry starts (it is not trimmed, because it does not share the boundary).
- Move: when the block slides over a neighbour, the neighbour is trimmed on the facing side down to 10 minutes; beyond that the move stops. Whole Entries are never swapped, hidden or deleted.
- Multiple-choice Dimensions: Entries may overlap, so neighbours are not adjusted and only day edges, 10-minute minimum and "now" limit the drag.
- Past only: nothing may extend past "now" on the current day.

## Baseline behaviour without JavaScript

Not available as a gesture. The Respondent edits the card controls: set the new Activity on the earlier or later card, using "continued until next entry" to move where one Activity ends.

## Enhanced behaviour with JavaScript

- Pointer events with pointer capture; handles have an enlarged invisible hit area on touch; `touch-action` prevents scroll fighting once armed.
- Pointer-move updates a draft; only release dispatches. A move or resize that changes a neighbour is committed as a **batched dispatch** of one `UPDATE_ENTRY` per affected Entry, folded into one committed state with a single notification (see Decisions in the [README](../README.md)).
- A move or resize does not start while the details panel is open (the same rule as the handle drags): a typed, unsaved edit and a live drag are never in flight together. The Respondent finishes with Save or Cancel first; the panel's own time fields are the way to change times while it is open.
  - Exception: the provisional block of a new Entry (see [create-entry](create-entry.md), state 6) can be dragged by its handles and body while the panel is open. Its drag changes only the draft's start and end, which the panel shows, so nothing typed is overwritten; no saved Entry is trimmed.
- A handle's hit area is 44px across but reaches past its Entry's edge only as far as the visible grip (a few pixels, none on touch), so the empty slot beside a selected Entry is still empty time: a click or tap there creates a block (#522). The Entry's side keeps the full target.
- Handles stay up while the Respondent presses their own Entry, one of its handles, or the details panel. Any other press (another Entry, empty time, another Timeline, the navbar, the page background) dismisses them, as does Escape.
- Auto-scroll: on the horizontal timeline, holding a dragging pointer near the left or right edge of the visible timeline area (after the Dimension label gutter) scrolls it that way, faster the closer to the edge, after a short dwell, so a time that is off screen can be reached in one drag. The dragged time keeps updating while it scrolls. Scrolling stops when the pointer leaves the edge zone or the drag ends or is cancelled. Under `prefers-reduced-motion` the speed is lower. Scrolling the timeline by any other means during a drag (wheel, trackpad, scrollbar) also keeps the dragged time current without the pointer moving.
- The horizontal timeline leaves a little room after the last line of the day, so a pointer can pass the end of the day from inside the window; a pointer past either end of the day is a request the drag refuses, and the readout says it is at a limit.
- Diary status becomes in-progress on commit.

## Accessibility

- The handles are for the pointer: they are not tab stops. The keyboard moves and resizes an Entry in grab mode (see [keyboard-interaction](keyboard-interaction.md)), where the Entry is the tab stop, so a stray Shift+arrow never changes one. A screen reader user finds the same change in the Entry's name ("Eating, 12:30 to 13:00, Primary activity") and in the grab mode's announcements.
- Drag progress and limits are announced through a polite live region (the status bar the keyboard grab uses): when a limit is reached ("Limit reached: an entry must last at least 10 minutes.") and once on release ("Moved to 12:40 to 13:10. The next entry now starts at 13:10." or "Resized to ..."), not on every pixel.
- Pointer drag is never the only way: the keyboard grab mode and the panel's time fields both change times.
- Reduced motion: no animated snapping or lift effect when `prefers-reduced-motion` is set.

## Acceptance criteria

- [ ] Body drag moves an Entry keeping its duration, snapped to 10 minutes.
- [ ] Edge drag changes only that edge of the Entry and the adjoining boundary of its neighbour.
- [ ] Single-choice Timelines never end up with an overlap or an Entry under 10 minutes.
- [ ] No Entry is deleted or swapped by a drag.
- [ ] Day edges and "now" stop the drag.
- [ ] Escape or pointer cancel restores all affected Entries exactly.
- [ ] Release commits all changes together.
- [ ] Holding a drag near the edge of the horizontal timeline scrolls it, the dragged time keeps updating, and scrolling stops on release, cancel or leaving the edge.
- [ ] Scrolling the timeline by wheel, trackpad or scrollbar mid-drag keeps the dragged time current without moving the pointer.
- [ ] Touch requires long-press, so scrolling still works.
- [ ] A press anywhere except the handled Entry, its handles or the details panel hides the handles.
- [ ] The keyboard grab mode reaches and announces every change a drag can make, without a pointer.
