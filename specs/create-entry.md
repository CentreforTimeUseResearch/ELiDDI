# ELiDDI Create-Entry Test Plan

## Application Overview

Source of truth: `docs/design/flows/create-entry.md` (acceptance criteria). This plan maps each criterion to a spec and records what was seen in the live app (desktop, 1280x800, accounts off). The planner agent was not available this session, so the app was explored with a throwaway Playwright script; **mobile (touch) was not exercised in a browser**.

Starting state unless noted: `diaryPage` fixture (onboarding done), today's Diary, Primary activity Dimension, no Entries, status in progress (`status: 0`).

### How the UI is built (selectors)

- One `el-horizontal-timeline` per Dimension, each with an SVG. Empty time is `[data-part="gridline-zone"]` (a `rect`); a press there starts a block. 144 slots of 10 minutes from 04:00; the SVG is 2880px wide, so **20px per slot**, and at 1280px only about 36 slots (04:00-09:50) are visible before the details panel (x >= 900) covers the rest. Specs must scroll, zoom out, or stay in the visible slots; a press under the panel hits the panel.
- Slot buttons: `getByRole('button', { name: 'Add entry at 04:00, Primary activity' })`, one per Timeline (roving tabindex; arrows move it, Enter creates a 30-minute block and focuses the Activity field).
- Saved Entry: `rect[data-id]` with `role=button` and `aria-label="sleeping, 06:00 to 06:30, Primary activity"` (stable name, good for `getByRole`).
- Provisional block: two `g.resize-handle` in `[data-part="drag-handles"]` (44x44 hit areas, no label, no `data-edge`), plus a dashed blue block. No stable selector for the block itself.
- Panel: `el-details-panel.active` when open; `#startTime`, `#endTime`, `#activity-input_0` (combobox), `.activity-button` (40 of them), `.btn-save-btn` (`aria-disabled="true"` until an Activity is chosen), `.save-hint` ("Choose an activity"), `[data-openCloseButton]` (chevron close), `.leave-prompt` with `.btn-leave-save/-discard/-keep`.
- Persisted result: localStorage `state` -> `diaries[<date>].timelines[<dimension>]` = `[{startOffsetMins, endOffsetMins, id, activity}]` (offsets from 04:00; 06:00 = 120).

### Harness decisions the specs need

1. **Control "now".** The flow clamps at "now" on the current day, and the real clock changes the result (a click at 08:00 worked at 10:19 and would be refused at 07:00). Every spec installs `page.clock.install({ time })` before `goto`, to 18:00 by default so the whole visible morning is past. A helper `paintFromTo(page, fromSlot, toSlot)` and `slotX(n)` go in `e2e/create-entry/helpers.ts`. Clamp-at-now specs use 07:00 instead.
2. **Fixture.** `diaryPage` does not take a clock. Add a `diaryAt(time)` option (or a `clock` fixture ahead of `freshPage`) in `e2e/fixtures.ts`.
3. **Paint is end-inclusive:** pressing slot 12 (06:00) and releasing on slot 18 gives 06:00-07:10. Assert this deliberately; it is the behaviour the flow describes ("from the press slot to the current slot").
4. **Mobile project:** mouse drag is desktop-only. Mobile specs use touch (`page.touchscreen`/CDP `Input.dispatchTouchEvent` with the 150 ms hold) or are skipped with a reason, as with the onboarding keyboard specs.
5. **Pointer coordinates** come from `boundingBox()` of the zone, never hard-coded pixels, because the layout depends on the viewport project.

## Test Scenarios

### 1. Painting a block

**Seed:** `e2e/seed.spec.ts`

#### 1.1. Drag paints a block snapped to 10 minutes, in both directions (Desktop)

**File:** `e2e/create-entry/paint.spec.ts`

1. Drag from 06:00 to 07:00 left to right, release.
   - expect: panel opens with Start 06:00 and End 07:10 (end-inclusive), Duration 1h10
   - expect: nothing in localStorage `diaries` yet (a block is not an Entry)
2. Drag from 07:00 back to 06:00 (right to left).
   - expect: same span, start before end
3. Mid-drag, before release, take a screenshot.
   - expect: a block is shown while the panel is still closed; the start/end/duration readout from the flow ("A readout shows start, end and duration") is visible. **Not seen yet: the readout was not checked mid-drag; verify.**

#### 1.2. A plain click makes a 30-minute block and opens the panel (Desktop and Mobile)

**File:** `e2e/create-entry/click.spec.ts`

1. Click empty time at 06:00.
   - expect: Start 06:00, End 06:30, Duration 0h 30m
   - expect: Save is `aria-disabled`, hint "Choose an activity"
2. Click at 06:10 with an Entry already at 06:20.
   - expect: block is 10 minutes (clamped), panel opens
3. Click in a free gap shorter than 10 minutes cannot exist on a 10-minute grid, so the "nothing is created" case is the flow's _less than 10 minutes free_ case: click the slot immediately after an Entry that ends at "now".
   - expect: no panel, no block, limit signalled (see Finding 3)
4. Click on the provisional block itself.
   - expect: block and panel unchanged

#### 1.3. Press-and-drag does not also create a second block on release (Desktop)

**File:** `e2e/create-entry/click.spec.ts`

1. Drag 06:00-07:00 then release.
   - expect: exactly one provisional block (the click that follows a drag is suppressed)

### 2. Limits

#### 2.1. Block stops at a neighbouring Entry on a single-choice Dimension (Desktop)

**File:** `e2e/create-entry/clamp.spec.ts`

1. Seed one saved Entry 06:00-06:30 (through the UI: paint, pick an activity, Save). Drag from 05:00 across it to 08:00.
   - expect: span is 05:00-06:00 (observed live: it stops at the neighbour)
2. Same drag leftwards from 07:00 across the Entry.
   - expect: stops at 06:30
3. Repeat on a multiple-choice Dimension (Who, the fourth Dimension; Secondary activity is single-choice. Its list stays open over Save until "Done" is pressed).
   - expect: overlap allowed, block not clamped

#### 2.2. Block stops at the day edges (Desktop)

**File:** `e2e/create-entry/clamp.spec.ts`

1. Drag leftwards past 04:00 and rightwards past the end of the day (needs the stack scrolled; use zoom out).
   - expect: Start never before 04:00, End never after 04:00 next day

#### 2.3. Block stops at "now" on the current day, not on other days (Desktop)

**File:** `e2e/create-entry/now.spec.ts`

1. Clock 07:00. Click at 06:30.
   - expect: 06:30-07:00 (observed live)
2. Drag from 06:20 to 08:00.
   - expect: 06:20-07:00
3. Click at 08:00.
   - expect: nothing created, no panel (observed live)
4. Go to yesterday (navbar "Previous day") and paint after 07:00.
   - expect: not clamped

### 3. The panel after painting

#### 3.1. Save needs an Activity, then closes the panel and creates the Entry (Desktop and Mobile)

**File:** `e2e/create-entry/save.spec.ts`

1. Paint 06:00-06:30, check Save is disabled, open the combobox, choose the first activity.
   - expect: `aria-disabled` removed, hint cleared, input shows the chosen name
2. Save.
   - expect: panel closes, `rect[data-id]` with name matching `/, 06:00 to 06:30, Primary activity/`
   - expect: localStorage timeline holds one entry `{startOffsetMins:120,endOffsetMins:150,activity:<name>}`; diary `status` still 0
   - expect: re-open with reload: entry persists
3. Save is refused when it would overlap (single-choice): the error shows in `.entry-error` and the panel stays. Needs a seeded overlap, which the UI cannot make by painting; do this in the edit-entry plan instead.

#### 3.2. Editing the panel's time fields moves the block (Desktop)

**File:** `e2e/create-entry/panel-times.spec.ts`

1. Paint 06:00-06:30, change End to 07:00 through `#endTime`.
   - expect: block end moves, duration shows 1h 0m
2. Change Duration to 45 minutes.
   - expect: End 06:45

#### 3.3. Cancel paths leave no trace (Desktop)

**File:** `e2e/create-entry/cancel.spec.ts`

1. Paint, then click the chevron.
   - expect: panel closes, no block, `diaries` unchanged
2. Paint, focus the Activity field, press Escape until the panel closes (the first Escape closes the activity list if it is open: see Finding 2).
   - expect: same
3. Paint, choose an activity (an unsaved edit), press chevron.
   - expect: leave prompt "You have unsaved changes to this entry." with Save, Discard, Keep editing; Keep returns to the panel; Discard closes with nothing saved; Save saves.
4. Paint, then press Escape with focus on the timeline.
   - expect (flow): panel closes. **Observed: nothing happens (Finding 2).** Mark `test.fixme` against the issue.

### 4. Adjusting the provisional block

#### 4.1. Release, drag the start earlier, then the end later: both kept (Desktop)

**File:** `e2e/create-entry/adjust.spec.ts`

1. Paint 06:00-06:30. Drag the start handle (`.resize-handle` first) to 05:30, then the end handle to 07:00.
   - expect: block 05:30-07:00 and the panel's Start 05:30, End 07:00 (this is the flow's own acceptance example)
2. Press the block body and drag right by 3 slots.
   - expect: moves, length unchanged, panel times follow on release
3. Plain click on the block.
   - expect: nothing changes
4. Press on empty time elsewhere (within visible slots, left of the panel).
   - expect: a fresh block replaces it
5. Press Escape mid-drag.
   - expect: block back where it was before that drag

#### 4.2. A draft stops at its neighbours and never trims a saved Entry (Desktop)

**File:** `e2e/create-entry/adjust.spec.ts`

1. With a saved Entry 06:00-06:30 and a draft at 07:00-07:30, drag the draft's start handle left past 06:30.
   - expect: stops at 06:30; the saved Entry is unchanged in localStorage
2. Move the draft over the saved Entry.
   - expect: stops at its edge

### 5. Keyboard and screen reader

#### 5.1. Create by keyboard (Desktop)

**File:** `e2e/create-entry/keyboard.spec.ts`

1. Focus the Primary activity slot button, ArrowRight twice, Enter.
   - expect: focus is on the Activity combobox, Start 04:20, End 04:50 (observed live)
2. Choose an activity with the keyboard and Save.
   - expect: **focus returns to the new Entry's block** (flow) - see Finding 4
3. Cancel from the keyboard.
   - expect: **focus returns to the originating slot** (flow)

The keyboard-interaction flow has its own grab/move/resize-by-key criteria; they belong to a separate plan.

#### 5.2. Announcements and names (Desktop)

**File:** `e2e/create-entry/a11y.spec.ts`

1. Slot buttons are named "Add entry at HH:MM, <Dimension>".
2. After a block is painted, a polite live region reads "New entry 09:10 to 09:40, 30 minutes". **Observed: no live region carries text (Finding 3).**
3. The panel is a labelled dialog region.
4. Pointer targets: handle, Save and chevron are at least 24x24 CSS px (handles measured 44x44); the slot is a deliberate exception, 20px at the default zoom and 25px from 125% (the flow was relaxed in #525).

### 6. Touch (Mobile)

#### 6.1. Press-and-hold paints, a quick swipe scrolls (Mobile)

**File:** `e2e/create-entry/touch.spec.ts`

1. Touch-drag horizontally at once: the Timeline scrolls, no block.
2. Hold ~150 ms then drag: block is painted, Timeline does not scroll.
   - **Not explored yet; may need CDP touch events.** If unreliable under Playwright, keep as a manual check in `docs/` and say so.

### 7. Edge scrolling (Desktop)

#### 7.1. Holding a drag near the right edge scrolls and the end keeps updating (Desktop)

**File:** `e2e/create-entry/autoscroll.spec.ts`

1. Press at 08:00, move to within the edge zone of the stack, wait, read the panel End after release.
   - expect: End later than the visible area allows without scrolling; scroll stops on release and when leaving the edge.

### 8. Cross-cutting

- **No overlap on a single-choice Dimension:** after every spec above that saves, assert `timelines[0]` has no overlapping spans (helper `expectNoOverlap`).
- **No console errors** across the create flow.
- **Day restriction notice (`weekday_weekend`)**: needs a study config with `day_restriction`. A third dev server (or `--day-restriction weekday_weekend`) would be needed; deferred to the navigate plan unless wanted.
- **Without JavaScript:** covered by `specs/no-js-baseline.md` up to the link; the card form is served by the backend and out of scope (frontend-only).
- **Submit confirmation and discard dialog names** (deferred from #388): **done.** The seeded-diary helper (`seedDiaries`, `e2e/navigate/helpers.ts`) writes the stored state directly, so no painting is needed. The discard dialog's name is checked in `e2e/navigate/restricted/complete.spec.ts`; the "Are you sure?" confirmation has `e2e/dialogs/confirm.spec.ts` (6 specs: named and lists the unmet advice checks; Go back and Escape send nothing; Submit anyway sends once and completes; a failed submission leaves the day in progress; no question when every check is met; no dialog when a check that must pass fails, as Complete is disabled). The stubbed submit address and thank-you page are shared in `e2e/dialogs/helpers.ts`.

## Findings

Recorded while exploring the live app on desktop. Items marked **bug?** will make the matching scenario fail until the app changes or are confirmed as intended.

1. **Visible slots are few.** At 1280px the panel covers everything right of x=900, so only about 36 slots are reachable without scrolling. A press under the panel is not on the timeline. This is a test constraint, not a defect.
2. **Fixed (#396): Escape cancels the new block from anywhere.** With focus on the timeline after a click or drag it did nothing; the timeline now asks the panel to close (with the unsaved-changes question when there is one). In the Activity field the first Escape closes the list and the second cancels, which is kept (a combobox's usual behaviour) and now written into the flow. From a time field one press always worked.
3. **Fixed (#397): creation and limits are announced.** A new block, each adjustment, what cut a block short (next or previous Entry, the current time, either end of the day) and why a click made nothing are now said in the status bar (`role=status`, visible text): `createAnnouncement.js`, words in `src/i18n/en.js`. The existing hidden `announce()` region would also have fitted (its doc: for changes that are visible elsewhere); the status bar was chosen so the words are readable by everyone.
4. **Fixed (#398): focus after a pointer-made block.** The keyboard path was already right. A block made by mouse or pen now puts focus in the Activity field (without opening the list, which would cover the new block; a click on the field opens it) and, when the panel closes, returns it to the new Entry or the slot (where the block starts now, if it was moved), with no focus ring. A tap leaves focus alone (the on-screen keyboard). Trying it out: if it feels off, the `pointerType` check in `startNewEntry` is the one place to undo.
5. **Panel has no Cancel button**, only the chevron (named "Close"? unverified) and Escape. The flow says "Escape, Cancel or dismissing the panel"; confirm that the chevron is the Cancel and give it a stable name.
6. **Testability:** the provisional block and its handles have no accessible name or `data-` attribute; the handles are bare `g.resize-handle` (no `data-edge`). Adding `aria-label` ("Start of new entry, 06:00") would help both screen-reader users and specs.
7. **After Save the saved Entry keeps its two resize handles**, and the end handle covers the next slot's centre, so a click on the slot right after a just-saved Entry hits the handle and creates nothing (a click one slot further on works). Listed in #399; specs avoid that slot.
8. Saving leaves `status` at 0 (in progress), as CONTEXT.md says for a changed Diary.
9. **Tabbing into a Timeline stops twice**: first on the `svg` group (`Primary activity timeline`), where arrows, Space and Enter do nothing, then on the roving slot button. The keyboard-interaction flow says one tab stop. Listed in #399.
10. **Space on a slot does not start a create** (keyboard-interaction flow: "Space: start create (extend with arrows)"); the arrows just move focus and Enter makes the default block. Listed in #399; belongs to the keyboard-interaction plan.
11. **The Activity combobox reports `aria-expanded="false"` while its list is open**, so a screen reader is told it is collapsed (not #203, which is about `aria-haspopup`). Listed in #399.
12. **Slot buttons are 20px wide at the default zoom**, under the 24x24 the flow used to ask for. Decided in #525: the flow was relaxed (the slot is a deliberate exception, with zoom, 10-minute snapping and the keyboard as what makes up for it), and `target-size.spec.ts` pins it.
13. **Unverified:** mid-drag readout, edge auto-scroll, touch gestures, mobile layout, hover highlight, weekday_weekend notice, bad saves (overlap refusal).

Smaller deferred items (Cancel button, draft block names) are in #399.

## Order of work

1. Findings 2-4 and 6 need the owner's decision before specs 3.3.4, 5.1 and 5.2 can be written as passing (or `test.fixme` with issue numbers).
2. Helpers + clock fixture (small PR), then paint/click/clamp/now/save (green), then adjust, then keyboard/a11y with fixmes, then touch and autoscroll last (highest flake risk).

## Status after writing the specs (#400)

Built in PRs #404, #406, #408, #410, #412, #414 and the touch PR (#415); 41 specs run on desktop, 3 on the mobile project.

- **Written and passing:** 1.1 (paint both ways, not an Entry until saved), 1.2 (click, cut short by a neighbour, click on the block), 1.3, 2.1 (both directions, multiple-choice not clamped), 2.2 (day start; day end on yesterday), 2.3 (now), 3.1 (Save, persistence, no overlap, status), 3.3 (chevron, leave prompt, Escape from a time field), 4.1, 4.2, 5.1 (keyboard create, Save, focus after Save and cancel), 5.2 (names), 6.1 (tap, hold-and-drag, swipe; sent as CDP touch events because Playwright can only tap), 7.1 (scroll, stop on leaving, stop on release).
- **`test.fixme`:** two, against #512 (the hover highlight and the duration in the drag readout, both in the flow and not in the app); #396, #397 and #398 are fixed and their specs pass.
- **Done later (#513):** 3.2 (`panel-times.spec.ts`: End, Start and Duration fields move the block, and Save stores the edited span), the mid-drag readout in 1.1 and the no-room / cut-short-by-now cases in 1.2 (`preview.spec.ts`), and a console-errors check across the flow (`console.spec.ts`). **Two findings, #512:** the flow's hover highlight is not in the app (a `test.fixme`), and the readout shows start and end but not the duration the flow describes (a `test.fixme`).
- **Done later (#515):** the phone layout of the create flow (`phone.spec.ts`, mobile project): the sheet opens inside the screen with the fields and Save reachable, the status message sits at the top and clear of the Duration fields, Save by tap makes the Entry, and an edited new block is kept per Dimension across a switch (an untouched block is dropped on a switch; the flow is silent, so not asserted).
- **Fixed (#522):** the finding that a click on the slot right after a just-saved Entry made nothing (the end handle's 44px hit area covered the whole 20px slot, and the one before the start too). Specs in `e2e/move-resize/handles.spec.ts` and `phone.spec.ts`. On a phone a tap within about 11px of an Entry's edge opens that Entry (probably the browser's touch adjustment), so the phone spec taps the far side of the slot; worth checking on a real device.
- **Still not written:** the overlap-refusal in 3.1 (a seeded overlap, belongs to the edit-entry plan). (The 24x24 target size, finding 12, is now `target-size.spec.ts`, #525.)
- **Held for later plans:** the `weekday_weekend` deadline notice (needs a third dev server and a study with a day restriction); the submit-confirmation and discard dialog names from #388 (need a completed-day helper).
- Findings 9-12 are small and in #399; 2-4 are #396-#398.
