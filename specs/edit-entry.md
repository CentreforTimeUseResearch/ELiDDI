# ELiDDI Edit-Entry Test Plan

## Application Overview

Source of truth: `docs/design/flows/edit-entry.md` (acceptance criteria). This plan maps each criterion to a spec and records what was seen in the live app (desktop, 1280x800, accounts off, clock fixed). The planner agent was not available, so the app was explored with throwaway Playwright scripts; **mobile (the bottom-sheet panel, touch) was not exercised in a browser**. It builds on the create-entry suite (`specs/create-entry.md`, `e2e/create-entry/`), whose helpers it reuses.

Starting state unless noted: `diaryPage` fixture with `clockAt: EVENING` (18:00), Primary activity Dimension, today's Diary with one or two saved Entries made through the UI (paint or click, choose the first activity, Save: `chooseFirstActivityAndSave`).

### How the UI behaves (selectors and facts)

- **Opening:** a click on an Entry, Enter on a focused Entry, or Space (see Finding 6). The panel (`el-details-panel.active`) shows the Activity (`[role=combobox]`, here `sleeping`), `#startTime`, `#endTime`, duration `#duration-hours` / `#duration-minutes`, and a visible **Delete** (`.btn-delete-btn`; hidden for a new block). Heading is the Dimension's question ("What were you doing?").
- **Playwright cannot `click()` an Entry's rect:** its label (a `foreignObject` div, `.event-label`) sits over it and intercepts the pointer, so `getByRole('button', { name: /, 06:00 to 06:30, Primary activity$/ }).click()` times out. Use `clickAt(page, '06:10')` (coordinates) as the create-entry specs do for slots. Focus and Enter work on the role locator.
- **Entry names:** `rect[data-id]` with `role=button`, `aria-label="sleeping, 06:00 to 06:30, Primary activity"`; multiple-choice activities read `Alone, 08:00 to 08:30, Who`.
- **Editing is consistent:** changing the end updates the duration and the duration updates the end (50 minutes, then 20 minutes gave 06:20). Below 10 minutes: the message "End time must be at least 10 minutes after the start time" under the field, hint "An entry must last at least 10 minutes", Save `aria-disabled`.
- **Save with a problem:** an overlap with a neighbour on a single-choice Dimension is refused at Save: `.entry-error` reads `This overlaps with your existing "sleeping" entry (07:00–07:30). Adjust the time, or edit/delete that entry first.`, the panel stays, nothing is stored. An end after "now" is also refused at Save, with "Time cannot be in the future. Please select a time at or before 18:00." on the field.
- **Delete:** Delete shows a group "Delete this entry? This can't be undone." with Delete and Keep it, **Keep it focused**. Escape goes back (focus on the Delete button), Keep it goes back; Delete removes only that Entry, closes the panel and puts focus on the gap slot (`Add entry at 06:00, Primary activity`), opened by mouse or keyboard.
- **Leave prompt:** with an unsaved edit, clicking another slot or another day shows "You have unsaved changes to this entry." with Save, Discard, Keep editing (Keep editing focused). Panel `.leave-prompt`, buttons `.btn-leave-save/-discard/-keep`.
- **Persisted:** localStorage `state` -> `diaries[<date>].timelines[<dimension>]`; a multiple-choice Entry's `activity` is an array (`["Alone"]`). Diary status is `DIARY_STATUS` (`IN_PROGRESS` 0, `COMPLETE` 100, `src/store/diaryStatus.js`), so a completed Diary can be seeded straight into storage.
- **Not available yet to test:** the soft and hard validation rules (flow state 8) act at submission and are for the submission plan.

### Harness decisions

1. Reuse `e2e/create-entry/helpers.ts` (clock, `clickAt`, `paint`, `chooseFirstActivityAndSave`, `expectPanelTimes`, `savedEntries`). Move what edit-entry needs beyond create-entry into a small `e2e/edit-entry/helpers.ts` (`saveEntryAt(time, dimension)`, `openEntryAt(time)`, `editTimes`, `deleteButton`, `leavePrompt`).
2. Seed with the UI: each spec makes its Entries through `chooseFirstActivityAndSave` (about 3 s each). Where the state matters and the UI cannot make it (a completed Diary), write `state` to localStorage before load.
3. Desktop for pointer and keyboard; the mobile project runs the subset in scenarios 1.1, 3.1 and 4.1 with taps once its layout has been explored (the panel is a bottom sheet there).

## Test Scenarios

### 1. Opening an Entry

**Seed:** `e2e/seed.spec.ts`

#### 1.1. A click opens the Entry with its values (Desktop and Mobile)

**File:** `e2e/edit-entry/open.spec.ts`

1. Save an Entry 06:00-06:30; click it.
   - expect: panel open, Activity `sleeping`, Start 06:00, End 06:30, Duration 0 h 30 m, Save enabled, Delete visible
2. Save a second Entry; click the first.
   - expect: the first's values; nothing else changes

#### 1.2. Enter opens it, with focus in the Activity field (Desktop)

**File:** `e2e/edit-entry/open.spec.ts`

1. Focus the Entry's button, press Enter.
   - expect: panel open with the Entry's values and focus in the Activity field

#### 1.3. Opening another Entry, or an empty slot, with an unsaved edit asks first (Desktop)

**File:** `e2e/edit-entry/leave.spec.ts`

1. Open an Entry, change its end, click another slot.
   - expect: the leave prompt; Keep editing returns with the edit intact; Discard opens the slot's block and drops the edit; Save saves the edit, then opens the block
2. With nothing changed, click another Entry.
   - expect: no prompt; the other Entry opens

### 2. Editing

#### 2.1. Activity, start, end and duration stay consistent (Desktop)

**File:** `e2e/edit-entry/fields.spec.ts`

1. End to 06:50 -> duration 50 minutes; duration to 20 minutes -> end 06:20; start earlier -> duration grows.
   - expect: each field agrees with the others after every change

#### 2.2. Invalid values are explained and Save waits (Desktop)

**File:** `e2e/edit-entry/validation.spec.ts`

1. End 5 minutes after the start.
   - expect: the field message, the hint, Save `aria-disabled`; correcting it re-enables Save
2. End over the next Entry, then Save.
   - expect (after #423): Save `aria-disabled` and the overlap message naming the other Entry in the hint (`.save-hint`), panel open, `savedEntries` unchanged; correcting the end brings Save back
3. End after "now", then Save.
   - expect: Save `aria-disabled` and the hint "An entry cannot end after the current time, 18:00"; pressing Save stores nothing. (Fixed in #430: before, a future end set directly in the field was saved with no message. The overlap half, #423, is fixed too: see 2.2.2.)

### 3. Saving

#### 3.1. Changing the Activity saves one change (Desktop and Mobile)

**File:** `e2e/edit-entry/save.spec.ts`

1. Open, pick a different Activity (`.activity-button` nth(2) gave `washing, dressing`), Save.
   - expect: panel closes; the Entry's name is now `washing, dressing, 06:00 to 06:30, ...`; still one Entry with the same times; persisted after reload

#### 3.2. Changing the times moves the block and trims nothing (Desktop)

**File:** `e2e/edit-entry/save.spec.ts`

1. With a neighbour at 07:00, extend the end to 06:50 and Save.
   - expect: 06:00-06:50 stored, neighbour untouched

#### 3.3. A change puts a completed Diary back to in progress (Desktop)

**File:** `e2e/edit-entry/save.spec.ts`

1. Seed `status: 100` with one Entry; open it, change the Activity, Save.
   - expect: stored `status` is `0`; the nav's status reads "In progress"

### 4. Deleting

#### 4.1. Delete is confirmed in the page and removes only that Entry (Desktop and Mobile)

**File:** `e2e/edit-entry/delete.spec.ts`

1. Two Entries; open the first; press Delete.
   - expect: the confirmation text and two buttons, Keep it focused, no browser dialog
2. Keep it; then Delete and Escape.
   - expect: back to the panel each time, focus on the Delete button, nothing removed
3. Delete and confirm.
   - expect: panel closed, only the first removed (`savedEntries`), focus on `Add entry at 06:00, ...`; persisted after reload

#### 4.2. By keyboard the same, focus on the gap slot (Desktop)

**File:** `e2e/edit-entry/delete.spec.ts`

1. Enter on the Entry, Tab to Delete, Enter, Enter on the confirming button.
   - expect: same result and focus

### 5. Cancelling and switching

#### 5.1. Escape and the chevron on a clean panel close it; on an edited one they ask (Desktop)

**File:** `e2e/edit-entry/leave.spec.ts`

1. Open an Entry, close with Escape (Activity list closed first if open: Finding 5) and with the chevron.
   - expect: closed, no prompt, nothing changed
2. Edit, then Escape.
   - expect: the prompt; Keep editing returns, Discard closes and restores the Entry, Save saves

#### 5.2. Changing day with an unsaved edit asks (Desktop)

**File:** `e2e/edit-entry/leave.spec.ts`

1. Edit the end, press Previous day.
   - expect: the prompt; Keep editing stays on the day

#### 5.3. Switching Dimension keeps the edit (Desktop)

**File:** `e2e/edit-entry/leave.spec.ts`

1. Edit the end, switch Dimension, switch back.
   - expect: the edit is back (the panel's fields showed `06:00`-`06:50` again). **Observed (phone, #442): the panel closes on the switch and stays closed on the way back; tapping the Entry brings the edit back and nothing is asked. A passing phone spec covers it; a desktop version is still to write.**

### 6. Overlapping Entries on a multiple-choice Dimension

#### 6.1. Each overlapping Entry can be opened (Desktop)

**File:** `e2e/edit-entry/overlap.spec.ts`

1. On Who: save 08:00-08:30, paint 08:40 leftwards to 08:10 (press on free time, drag across), choose and Done, Save.
   - expect: two Entries (`08:00 to 08:30`, `08:10 to 08:50`), both openable by keyboard and by a click on the part not covered by the other
2. Drawn side by side, each in a lane (Finding 4, fixed): a spec that the two boxes do not overlap across the row, and one that a click in each lane, in the overlap, opens that lane's Entry; on the phone the same in the column (seeded state).

### 7. Keyboard and screen reader

#### 7.1. Focus and names (Desktop)

**File:** `e2e/edit-entry/a11y.spec.ts`

1. Open by Enter: focus in the Activity field. Tab through: panel fields, Save, Delete.
   - expect: that order; names read as the flow says
2. Open by pointer.
   - expect (flow): focus moves into the panel; after Save it returns to the Entry. **Observed: neither (Finding 1); `test.fixme`.**
3. The selected Entry is exposed (`aria-pressed` or `aria-current`) and shows its handles. **Observed: neither (Finding 2); `test.fixme`.**

### 8. Cross-cutting

- No console errors across the flow.
- Soft and hard validation at submission: the submission plan.
- No-JS card controls: backend, out of scope.

## Findings

Recorded while exploring the live app. Items marked **bug?** will make the matching scenario fail until the app changes or are confirmed as intended.

1. **Fixed (#421) Focus after a pointer-opened edit.** (Was:) Click an Entry and the panel opens with focus still on the timeline (`svg`); Save closes it with focus on the page body. The flow: focus moves into the panel on open, returns to the Entry on close. (The keyboard path puts focus in the Activity field on open. The same pointer fix as #398 was only applied to new blocks.)
2. **Fixed (#422) No selected state.** (Was:) The Entry's `rect` has no `aria-pressed`, no `aria-current` and no class; no resize handles show after a click-open (they do stay after a Save). The flow: selected state exposed, edge handles on the selected block.
3. **Fixed (#423, and #430 for the future end) Save is not disabled for an overlap or a future end.** (Was:) Both are caught when Save is pressed (clear messages, nothing stored), and a stale overlap message stays beside a later future-end message. The flow (state 4): inline message and Save disabled.
4. **Fixed (#424) Overlapping multiple-choice Entries are drawn on top of each other**, not side by side as the flow says; the covered part of the lower one cannot be clicked (keyboard only).
5. **Fixed (#425) Escape in the Activity field blanks the shown text** (it now restores the chosen Activity; the case I saw, Enter then Escape with nothing typed, no longer blanked on main by the time of the fix, but typed search text did) (`sleeping` became empty) while the Entry is unchanged; Save stays enabled and keeps `sleeping`, so the field and the data disagree. Two Escapes were needed to close the panel (the first closes the list, as designed).
6. **Flow conflict (fixed in the flow doc, #436):** edit-entry said Enter or Space opens an Entry; keyboard-interaction says Space grabs it, and the app grabs. The edit-entry flow now says Enter.
7. **Minor:** the hover tooltip (`title` on the label) shows the Activity only; the flow says Activity, start and end.
8. **Unverified:** the desktop version of switching Dimension and back (the phone one works: see Phone layout); touch dragging; the status-bar message "New entry ..." lingers for 5 s after opening an Entry (on a phone it covers the Duration fields, #440).

## Order of work

1. Findings 1-5 are filed as #421-#425; specs 2.2.3, 6.1 and 7.1 go in as `test.fixme` against them, each confirmed failing first.
2. Helpers and open (1.x), then fields and validation (2.x), save (3.x), delete (4.x), leave (1.3, 5.x), overlap (6.x), keyboard and a11y (7.x), then the mobile subset.

## Phone layout (explored for #438)

Explored with throwaway Playwright scripts on the `mobile` project (Pixel 7, 412x839, touch, clock at 18:00); the specs are not written yet.

### How it behaves

- **One Timeline at a time.** The vertical `el-timeline` shows the Dimension chosen in a select inside `el-timeline-picker` in the top bar (`el-timeline-picker select`, options "Primary activity" to "Enjoyment"). There is no tab list.
- **Panel:** a bottom sheet, `el-details-panel.active`, 375 wide and about 610 tall (from y=227 to the foot of the page) once an Entry is open; the same fields and ids as desktop (`#startTime`, `#endTime`, `#duration-*`, `[role=combobox]`, `.btn-save-btn`, `.btn-delete-btn`). Save and Delete are below the fold of the sheet on a short screen and are reached by scrolling the sheet (Save is at y~1232 in page coordinates).
- **Slots and Entries:** 20px per slot (`slotCentre` as in `e2e/create-entry/touch.spec.ts`). A tap on empty time makes a 30-minute block (create-entry 6.x); a tap inside an Entry opens it (tap, not click, works: `page.touchscreen.tap`). The Entry's button reads `sleeping, 06:00 to 06:30, Primary activity`, 220x60 at 06:00.
- **Focus after a tap:** on `svg`, the timeline, as on desktop (#421).
- **Delete:** tap Delete, the question shows with **Keep it** focused; tapping the confirming button removes the Entry, closes the panel, focus on `Add entry at 06:00, Primary activity`. Same as desktop.
- **Switching Dimension** with the select closes the panel (`activity-input_2` for Location) and asks nothing. Back on Primary activity the panel stays closed; tapping the Entry opens it with the unsaved edit (End 06:50), so the draft is kept as the flow says. (An earlier note here said the edit was lost, #439; that came from tapping while the sheet was still sliding down, and the issue was retracted.) The lesson for every phone spec: after Save the sheet slides for about 300 ms and a tap then lands on it, so wait until it has settled (`sheetSettled` in `phone.spec.ts`).
- **Status message** "New entry 06:00 to 06:30, 30 minutes." (`role=status`) sits over the sheet at y 616-678, across the Duration fields, for about 5 s and is still there on opening an Entry (#440).

### Findings (phone)

9. ~~Switching Dimension drops an unsaved edit~~ (#439, retracted: it does not; see the note above).
10. **Fixed (#440) On a phone the status message covers the Duration fields** of the panel.

### Scenarios to build (mobile project)

All in `e2e/edit-entry/phone.spec.ts`, each skipped on desktop, using `finger`-style taps from the create-entry touch specs:

- **P1. A tap opens an Entry with its values** (1.1): tap, panel active, Activity `sleeping`, 06:00-06:30, Delete visible.
- **P2. Changing the Activity and tapping Save** (3.1): panel closes, name now `washing, dressing, ...`, one Entry.
- **P3. Delete asks, Keep it is focused; confirming removes only that Entry, focus on the gap slot** (4.1).
- **P4. Switching Dimension and back keeps the edit** (5.3): a passing spec (the panel closes on the switch, a tap on the Entry brings the edit back).
- **P5. The status message does not cover the Duration fields** (#440): a passing spec; the message moves to the top while the panel is open.

Not explored: tablet widths between the phone and desktop layouts, landscape, the on-screen keyboard raised by the Activity field, an edit made by touch drag of the Entry's edges.
