# ELiDDI Move-and-Resize Test Plan

## Application Overview

Source of truth: `docs/design/flows/move-resize.md` (acceptance criteria). This plan maps each criterion to a spec and records what was seen in the live app (desktop 1280x800 with a mouse, phone Pixel 7 with touch, accounts off, clock fixed). The planner agent was not available, so the app was explored with throwaway Playwright scripts. It builds on the create-entry and edit-entry suites (`specs/create-entry.md`, `specs/edit-entry.md`), whose helpers it reuses. **Not covered here:** the keyboard grab mode (its own flow, `keyboard-interaction.md`, its own plan); moving an Entry by the panel's time fields (edit-entry).

Starting state unless noted: `diaryPage` fixture with `clockAt: EVENING` (18:00), the Primary activity Dimension, today's Diary with Entries made through the UI (`saveEntryAt` from `e2e/edit-entry/helpers.ts`, a 30-minute Entry each).

### How the UI behaves (selectors and facts)

- **Handles:** `[data-part="drag-handles"] .resize-handle` (an SVG `<g>` with a hit-area circle and a grip circle, `data-handle-edge` start or end, `data-handle-entry-id`). Two show for the **selected** Entry: after a Save of a new Entry, after opening an Entry (#422), after a body drag. They go on a press anywhere else (outside the Entry, its handles and the panel) and on Escape.
- **Selected Entry:** its `rect` has `aria-current="true"` and the class `selected` (#422).
- **Body drag (mouse):** press an Entry's body (not a handle), move, release: it moves keeping its duration, snapped to 10 minutes. While it moves a readout shows `06:40–07:10` (`.resize-handle-readout`). No panel opens (a press that moves is not a click: the click that follows is swallowed). The handles stay up on release.
- **Edge drag:** `handleCentre`/`dragHandle` from `e2e/create-entry/helpers.ts` (they work on the handles showing on the first Timeline; give them a Dimension to use another). The readout shows the edge's time, and `07:00 · limit` when a limit holds it.
- **Rules seen on a single-choice Dimension (Primary activity), Entry 06:00-06:30:**
  - end handle to 06:50 with a gap to the next Entry at 07:00: 06:00-06:50, neighbour untouched.
  - end handle past 07:00 with a gap before the next Entry (07:00-07:30): stops at 07:00 (limit), the neighbour is not trimmed (it does not touch).
  - with a neighbour at 06:30-07:00 touching it: end to 06:50 gives 06:00-06:50 and the neighbour 06:50-07:00 (trimmed, facing boundary moves); end to 07:20 stops at 06:50 (the neighbour keeps 10 minutes).
  - start handle to the end (06:30): stops at 06:20 (10-minute minimum).
  - body move +1 hour over the neighbour at 07:00-07:30: the Entry ends at 07:20 and the neighbour is trimmed to 07:20-07:30 (it keeps 10 minutes): 06:50-07:20 | 07:20-07:30.
  - day start: an Entry at 04:00 cannot start earlier; end to 04:50 works.
  - "now" (clock 06:40, Entry 06:00): end to 07:30 stops at 06:40.
  - Who (multiple-choice): a body move over a neighbour overlaps freely (both 08:30-09:00).
- **Escape mid-drag** restores both Entries exactly (readout showed the limit; after Escape and release: unchanged, handles still up).
- **A press on an Entry while the details panel is open** and dragged moves nothing (the panel stays open).
- **Touch (phone):** a quick swipe on an Entry's body scrolls the Timeline and changes nothing. Hold about 700 ms on it: handles appear, the block is `selected`, no panel; drag 4 slots then release: moved by 40 minutes (`06:00-06:30` to `06:40-07:10`), handles stay, panel closed. A press that starts on a visible handle drags that handle at once, so a swipe that happens to begin on one resizes instead of scrolling (not a bug: the handles are the target).
- **Announcements:** the visible readout is the only feedback; nothing reaches a `role=status` region during a pointer drag (Finding 1). `aria-live` regions on the page: the keyboard status bar (`.keyboard-status`), the hidden announcer, `.entry-error`.
- **Handles are not focusable:** plain `<g>` with no role, label or tabindex (Finding 2).

### Harness decisions

1. New `e2e/move-resize/helpers.ts` re-exporting what it needs from `e2e/create-entry/helpers.ts` and `e2e/edit-entry/helpers.ts`, and adding `dragBody(page, from, to, dimension)`, `dragEdge(page, which, to, dimension)` (a Dimension-aware `dragHandle`), `times(page, dimension)` (saved Entries as `06:00-06:30` strings, sorted) and a shared touch `finger(page)` (moved out of `create-entry/touch.spec.ts`, which then imports it).
2. Seed with the UI: every spec makes its Entries with `saveEntryAt` in an order that leaves the handles on the Entry under test (save the one to drag last). A press elsewhere hides handles, and a body drag does not need them.
3. Mouse specs on the desktop project; touch specs on the mobile project (phone layout: vertical `el-timeline`, 20px per slot). A fixed past clock for the "now" limit specs.
4. Assert stored times (`savedEntries`), not pixels, except the readout text and the handles' presence.

## Test Scenarios

### 1. Moving by the body

#### 1.1. A body drag moves an Entry, keeping its duration, snapped to 10 minutes (Desktop)

**File:** `e2e/move-resize/move.spec.ts`

1. Entry 06:00-06:30; press its body at 06:10, drag to 06:40 (3 slots), release.
   - expect: 06:30-07:00 stored (30 minutes kept); no panel; handles up on the moved Entry; status of the Diary in progress
2. Drag to a position between slots.
   - expect: the nearest 10-minute slot

#### 1.2. A readout shows the new times while it moves (Desktop)

1. Press, move halfway, do not release.
   - expect: `.resize-handle-readout` reads the new `start–end`

#### 1.3. Moving over a neighbour trims it, to 10 minutes (Desktop, single-choice)

1. Entries 06:00-06:30 and 07:00-07:30; drag the first +1 hour.
   - expect: 06:50-07:20 | 07:20-07:30; nothing deleted or swapped; the readout says the limit when it holds

#### 1.4. On a multiple-choice Dimension a move overlaps freely (Desktop)

1. On Who, Entries 08:00-08:30 and 08:30-09:00; drag the first to 08:30.
   - expect: both 08:30-09:00 stored, neighbours not adjusted

### 2. Resizing by an edge

#### 2.1. An edge drag changes only that edge (Desktop)

**File:** `e2e/move-resize/resize.spec.ts`

1. End handle to 06:50; start handle to 05:30.
   - expect: only that boundary changes; duration follows; the readout shows the edge's time

#### 2.2. Into a gap it extends; stops at a neighbour that does not touch (Desktop)

1. Gap of 30 minutes before the next Entry; drag the end across it and beyond.
   - expect: extends to the neighbour's start and stops there (limit), neighbour untouched

#### 2.3. A touching neighbour's facing boundary moves with it, down to 10 minutes (Desktop)

1. Entries 06:00-06:30 and 06:30-07:00; end handle to 06:50, then to 07:20.
   - expect: 06:00-06:50 | 06:50-07:00, then no further (limit)

#### 2.4. Never under 10 minutes (Desktop)

1. Start handle to the Entry's end.
   - expect: stops 10 minutes before the end

### 3. Limits

#### 3.1. Day edges stop the drag (Desktop; the start is in limits.spec.ts, the end in scroll.spec.ts)

1. Entry at 04:00: start handle left of the day start; Entry ending at the day end (04:00 next day): end handle right.
   - expect: unchanged

#### 3.2. "Now" stops the drag on the current day (Desktop)

1. Clock 06:40; Entry 06:00; end handle to 07:30; body drag later.
   - expect: the end stops at 06:40

#### 3.3. A limit is shown as text (Desktop)

1. Drag into a limit.
   - expect: the readout reads `<time> · limit`

### 4. Cancel and commit

#### 4.1. Escape mid-drag restores every affected Entry (Desktop)

1. Start a resize that would trim a neighbour; press Escape; release.
   - expect: both Entries exactly as before; handles still up; nothing stored changed

#### 4.2. Release commits all changes together (Desktop)

1. A resize that trims a neighbour.
   - expect: nothing is stored while dragging, and after release both changes are. (The persisted write coalesces a burst of dispatches into one, so the single store notification itself is not visible from the browser: it is unit-tested in `timeline.test.js`.)

#### 4.3. A change puts a completed Diary back to in progress (Desktop)

1. Seed `status: 100`; move an Entry.
   - expect: stored `status` is `0`

### 5. Handles

#### 5.1. A press anywhere else hides them; the Entry, its handles and the panel keep them (Desktop)

1. Handles up; press empty time, another Entry, another Timeline, the navbar.
   - expect: gone each time; a press on the Entry's own body and on a handle keeps them
2. Escape.
   - expect: gone

#### 5.2. No drag while the details panel is open (Desktop)

1. Open an Entry (panel); press its body and drag.
   - expect: nothing moves, panel still open
   - exception (create-entry): the provisional block of a new Entry can be dragged while the panel is open, covered in `e2e/create-entry/adjust.spec.ts`

### 6. Scrolling during a drag (Desktop, horizontal timeline)

#### 6.1. Holding a dragging pointer near an edge scrolls; the dragged time keeps updating; it stops on release, cancel, or leaving the zone

**File:** `e2e/move-resize/scroll.spec.ts`

1. Drag an edge to the right edge zone and hold; then leave the zone; then repeat and Escape.
   - expect: `scrollLeft` grows while held, the readout and the final time follow, scrolling stops each time (the same `AutoScroller` the create-entry edge specs cover: reuse their helpers)

#### 6.2. Scrolling by wheel mid-drag keeps the dragged time current

1. Press an edge handle, wheel the timeline sideways, do not move the pointer.
   - expect: the readout changes with the scroll

### 7. Touch (Mobile)

#### 7.1. A quick swipe scrolls; a long-press arms; then a drag moves the Entry

**File:** `e2e/move-resize/touch.spec.ts`

1. Swipe on an Entry's body (no handles showing).
   - expect: the Timeline scrolls, nothing changes
2. Hold about 700 ms (over the 500 ms arming time), then drag 4 slots, release.
   - expect: handles appear and the block is `selected` when armed; moved by 40 minutes, panel closed, handles stay up

#### 7.2. Dragging a handle by touch resizes (Mobile)

1. Arm, then drag the end handle two slots.
   - expect: that edge moves, duration changes

### 8. Accessibility

#### 8.1. Pointer drags are announced (Desktop)

**File:** `e2e/move-resize/a11y.spec.ts`

1. Move an Entry; resize into a limit.
   - expect: a `role=status` region says the result and the limit. **Was: nothing announced (Finding 1, #452); fixed, and the specs are real (limit with its reason, move, resize with the neighbour that moved). The only live text during and after a drag is the stale "New entry 06:00 to 06:30, 30 minutes." from creating the Entry (Finding 5).**

#### 8.2. A pointer drag is never the only way (Desktop)

1. The same move by the keyboard grab (Space, arrows, Enter) and by the panel's time fields gives the same stored times.
   - expect: equal results (the keyboard grab has its own plan: keep this to one move). **Done: the same Entry on Primary (dragged) and Secondary (grab with Space, three ArrowRight, Enter; or the panel's time fields) ends with the same times.**

### 9. Cross-cutting

- No console errors across a drag, an Escape and a release. **Done in `a11y.spec.ts`.**
- Reduced motion: no lift animation (nothing animated on arming was seen; left unverified, with no spec, until the keyboard-grab plan covers motion).
- Multiple-choice lanes (#424): the drag moves along the time axis only; checked in 1.4 and 2.1 on Who.

## Findings

Recorded while exploring the live app.

1. **Fixed (#452): pointer drags were not announced.** The flow: "Drag progress and limits are announced through a polite live region". Only the visible readout changes; no `role=status` text is set while or after a body or edge drag. The keyboard grab (#229) and a new block (#397) are announced.
2. **Flow conflict, fixed in the flow (#454): the handles are not focusable.** The flow's Accessibility section says "Handles are focusable with names 'Start time handle, 12:30' and 'End time handle, 13:00'". The app draws them as plain `<g>` elements, no role, label or tab stop. The keyboard design (keyboard-interaction: Entries are the tab stops; resizing only in grab mode so a stray Shift+arrow never changes an Entry) makes focusable handles the wrong design. The move-resize flow should be corrected to say the handles are for the pointer and that the keyboard resizes in grab mode (as for #436's Space correction). Not filed as a bug.
3. **Clarification, added to the flow (#454):** an edge dragged across a gap stops at the next Entry that does not touch it and does not trim it; only a neighbour that shares the boundary is trimmed. This is what "dragging into a gap simply extends into the gap" and the rule list imply; the flow could say it outright.
4. **Minor:** touch arming shows only the same `selected` style and the handles (#422): there is no separate "lift" and no aria feedback on arming, as the flow's state 2 describes ("lifts visibly and haptic/aria feedback confirms"). Whether that needs to be built is a design question for the flow, not a clear bug.
5. **Minor:** the status "New entry 06:00 to 06:30, 30 minutes." from making a block still shows for 5 s while the first drag happens (it is stale then).
6. **Fixed (#457): a drag stopped by the start of the day did not say "limit".** The readout read `04:00` where a neighbour, the minimum or "now" give `<time> · limit`: the pointer was clamped to the day before the limit check, so the request was already inside it. The pointer is no longer clamped, so a pointer past either end of the day asks for a time the rules refuse. The spec in `limits.spec.ts` is real; a pointer past the end says `04:00 · limit` too (`scroll.spec.ts`).
7. **Fixed in the same PR (#459): a handle drag started with the details panel open.** Found writing 5.2. Since #422 an opened Entry shows its handles, and `startHandleDrag` had no panel-open check (a press on the body did), so the end handle could be pulled while the panel held an unsaved edit: the flow's "the same rule as the handle drags". The handles of the provisional block of a new Entry keep working with the panel open, as the flow says.
8. **Fixed (#462): the end of the day could not be reached by dragging an edge inside the window.** With the Timelines scrolled as far as they go the 04:00 line sat at the right edge of the window, so a pointer inside it was always in the last slot and the end snapped to 03:50. The stack now leaves a 24px margin after the last line (`--hz-end-margin`, taken off the room for the day by the axis, like the gutter), so a pointer can be past it. Arriving exactly at 04:00 reads `04:00`; asking for more reads `04:00 · limit`, as a neighbour does. The spec in `scroll.spec.ts` is real.
9. **Seen with emulated touch (#465):** holding an Entry until it arms and then lifting the finger without dragging opens the details panel. `onLongPressFired` means to swallow that click. Seen through CDP touch events only: confirm on a real phone before fixing. The spec for it is a `test.fixme` in `touch.spec.ts`; the specs that need the handles up arm and drag instead.
10. **Unverified:** the auto-scroll and wheel-mid-drag behaviour for move and resize (create-entry's edge specs cover the same scroller for a new block), the single store notification of a trimmed neighbour, a completed Diary going back to in progress, the Who resize with lanes (#424), reduced motion, tablet widths, Who resize with lanes on touch.

## Order of work

1. File finding 1 (done: #452). Correct the flow for finding 2 and 3 in the first build PR.
2. Helpers and move (1.x), then resize and limits (2.x, 3.x), cancel and commit (4.x), handles (5.x), scrolling (6.x), touch (7.x), accessibility (8.x), then 9.
