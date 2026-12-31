# Flow: Create entry

## Trigger

The Respondent wants to record what they did in a period with no Entry on the current Dimension's Timeline: they click or tap empty time, or press-and-drag across it. (Keyboard: see [keyboard-interaction](keyboard-interaction.md).)

## States

1. **Idle**: Timeline shows existing Entries and empty time. ![Idle](../screens/create-entry/01-idle.png)
2. **Hover (pointer only)**: nothing is highlighted under the pointer; a slot is first marked when pressed (a deliberate simplification: the Timeline's slots are small and the block appears on the press itself, #512). ![Hover](../screens/create-entry/02-hover.png)
3. **Dragging**: pressing on empty time and moving paints a provisional block from the press slot to the current slot, snapped to 10 minutes, in either direction. A readout shows the start and end (the duration is shown in the details panel once the drag ends). ![Dragging](../screens/create-entry/03-dragging.png)
4. **Clamped**: the block stops at the nearest existing Entry on a single-choice Dimension, at the day edges, and at "now" on the current day. The limit is signalled visibly (as the resize limit flash today). ![Clamped](../screens/create-entry/04-clamped.png)
5. **Panel open (new)**: on release, the provisional block stays and the shared details panel opens with start and end filled in and the activity empty. ![Panel](../screens/create-entry/05-panel-open.png)
6. **Adjusting (new)**: while the panel is open, the provisional block can still be changed by pointer, like a saved Entry: it shows a start handle and an end handle, dragging one changes only that edge, and pressing the block's body and dragging moves it, keeping its length. The same limits apply as when painting it (neighbours on single-choice Dimensions, day edges, "now", 10-minute minimum), but no saved Entry is trimmed: a draft stops at its neighbours instead. The panel's start and end times follow on release; editing the panel's time fields moves the block likewise. A press on empty time away from the block paints a fresh block, replacing it. Escape or pointer cancel mid-drag puts the block back as it was before that drag.
7. **Saved**: Save is enabled once an Activity is chosen; saving turns the block into an Entry and closes the panel. ![Saved](../screens/create-entry/06-saved.png)
   In a `weekday_weekend` study, saving the first Entry of a day also tells the Respondent the deadline for completing that day (see [navigate](navigate.md#day-restriction-study-setting)). The notice is polite, does not take focus and does not block the next gesture.
8. **Cancelled**: Escape, the panel's chevron (its Cancel) or dismissing the panel removes the provisional block; the Diary is unchanged. ![Cancelled](../screens/create-entry/07-cancelled.png)

A plain click or tap (press and release without moving past one slot) creates a default-length block (30 minutes, proposed) starting at the clicked slot, clamped to free space, and goes straight to state 5. A plain click on the provisional block itself leaves it as it is. If less than 10 minutes is free there, nothing is created and the limit is signalled.

## Baseline behaviour without JavaScript

The no-JS diary is a form the ELiDDI backend serves ([ADR 0010](../../adr/0010-backend-serves-the-no-js-diary.md)), reached by a link in the page. It has one card per 10-minute slot, each with a control per Dimension (`<select>`, text input with datalist, or checkbox group). To record a period the Respondent sets the control on the first card of the period and ticks "continued until next entry" so the choice carries forward until another card changes it. Skip links move by 10 minutes and 1 hour. Nothing is saved until the form is submitted.

## Enhanced behaviour with JavaScript

- `<el-dynamic-timeline>` replaces the form; gestures operate on the Timeline for the current Dimension.
- Auto-scroll: as for [move-resize](move-resize.md), holding a painting pointer near the left or right edge of the horizontal timeline scrolls it after a short dwell, and the painted end follows. So does scrolling by wheel, trackpad or scrollbar mid-drag.
- Pointer events with pointer capture; on touch, a short press-and-drag on empty time creates, while a drag that starts as a scroll gesture scrolls the Timeline (create requires the slot to be pressed without scrolling for ~150 ms, so scrolling is never hijacked).
- Created Entries on single-choice Dimensions never overlap another Entry. On multiple-choice Dimensions the block may overlap and is not clamped by neighbours.
- Changes mark the Diary status in-progress.

## Accessibility

- Empty time is exposed as focusable slot buttons (roving tabindex), each labelled with its time, e.g. "Add entry at 09:10, Primary activity".
- Provisional block is announced via a polite live region, the status bar at the foot of the window, or at the top on a phone while the panel is open (text for everyone, `role=status` for a screen reader): "New entry 09:10 to 09:40, 30 minutes.", again after each adjustment by pointer.
- Focus moves to the panel's Activity field on open, whichever way the block was made; on save or cancel it returns to the new Entry's block (or the originating slot on cancel), where it now starts if the block was moved first. A pointer-made block puts focus in the field without opening the Activity list (a click on the field opens it) and leaves no focus ring behind; a touch leaves focus where it is, so the on-screen keyboard does not rise.
- The panel is a labelled dialog region; Escape closes it.
- Escape cancels the new block from wherever focus is, including the timeline after a pointer gesture. In the Activity field with its list open, the first Escape closes the list and the second cancels; with an unsaved change, cancelling asks first (Save, Discard, Keep editing).
- Clamp limits are announced in the same place, appended to the new-block message ("Limited by the next entry at 09:40.", "...by the previous entry, which ends at 09:10.", "...by the current time.", "...by the end of the day.", "...by the start of the day."), not by colour or flash alone. A click that makes nothing says why ("No room here: it is after the current time." or "...there is already an entry at this time.").
- Pointer targets: the controls that act on a block (the resize handles, 44x44; Save; the panel's chevron) are at least 24x24 CSS px (WCAG 2.2 AA, 2.5.8). **The slots are a deliberate exception**: 144 of them make one day, so they are 20px along the time axis at the default zoom, under the 24px. This is accepted rather than widened, because wider slots would cost horizontal space on the day view. What makes up for it: on the desktop rows the Respondent can zoom, and from 125% a slot is 25px or more; a press snaps to 10 minutes and a click or tap makes a 30-minute block that is then adjusted with the handles or the panel; and every action has a keyboard path. The phone's vertical Timeline has no zoom, so its slots stay 20px.

## Acceptance criteria

- [ ] Dragging across empty time paints a block snapped to 10-minute slots, in both directions.
- [ ] Block clamps to neighbours (single-choice), day edges, and "now" on the current day.
- [ ] A single click or tap creates a 30-minute (or shorter, if clamped) block and opens the panel.
- [ ] Release opens the panel with start and end pre-filled; Save needs an Activity.
- [ ] Release a created block, drag its start earlier, then drag its end later: both changes are kept, on the block and in the panel.
- [ ] Pressing the provisional block's body and dragging moves it, keeping its length; a plain click on it changes nothing; a press on empty time elsewhere paints a new block.
- [ ] Dragging the provisional block never changes a saved Entry; it stops at its neighbours (single-choice), the day edges and "now".
- [ ] In a `weekday_weekend` study, saving the first Entry of a day shows that day's deadline without moving focus or blocking further entry.
- [ ] Escape, the chevron or dismissal leaves no trace of the block and does not change the Diary.
- [ ] Touch scrolling is never blocked by the create gesture.
- [ ] Holding a create drag near the edge of the horizontal timeline scrolls it, the end time keeps updating, and scrolling stops on release, cancel or leaving the edge.
- [ ] No overlap is ever created on a single-choice Dimension.
- [ ] Without JavaScript the same period can be recorded using the card controls and "continued until next entry".
- [ ] Every step is possible by keyboard and announced to a screen reader.
