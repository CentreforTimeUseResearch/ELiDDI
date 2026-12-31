# ELiDDI Keyboard-Interaction Test Plan

## Application Overview

Source of truth: `docs/design/flows/keyboard-interaction.md` (acceptance criteria). This plan maps each criterion to a spec and records what was seen in the live app (desktop 1280x800 with a keyboard, accounts off, clock fixed). The planner agent was not available, so the app was explored with throwaway Playwright scripts. It builds on the create-entry, edit-entry and move-resize suites (`specs/create-entry.md`, `specs/edit-entry.md`, `specs/move-resize.md`) and their helpers. **Already covered there, not repeated:** creating with Enter on a slot, choosing an Activity and saving without the pointer, focus after Save and after cancel (`create-entry/keyboard.spec.ts`); focus into the panel and back to the Entry (`edit-entry/a11y.spec.ts`); one grab-mode move compared with a drag and with the panel's time fields, and the pointer drag announcements (`move-resize/a11y.spec.ts`); the keyboard shortcuts dialog's name (`dialogs/names.spec.ts`); the no-JS form's keyboard use (`no-js/keyboard.spec.ts`).

Starting state unless noted: `diaryPage` fixture with `clockAt: EVENING` (18:00), the Primary activity Dimension, today's Diary with Entries made through the UI (`saveEntryAt`), then Escape so no Entry is selected.

### How the UI behaves (selectors and facts)

- **Timeline:** an `svg` with `role=group` and `aria-label` "Primary activity timeline". Its stops are `rect[role=button]` named "sleeping, 06:00 to 06:30, Primary activity" (an Entry) or "Add entry at 04:50, Primary activity" (a slot). Only one is a stop at a time (roving `tabindex=0`); slot buttons are made as they are reached (they do not all exist in the DOM), so reach a slot with keys (`Home`, `PageDown`...) rather than a locator.
- **Roving:** an Entry is one stop for its whole span. Right/Left on a slot or an Entry go to the next/previous slot or Entry (an Entry then the slot after it). Home and End go to the first slot (04:00) and the last slot (03:50) from a slot **or an Entry** (the key map says first/last Entry for an Entry: Finding 4). PageDown/PageUp move one hour (04:00 to 05:00), stopping at the last slot. Up and Down do nothing on the horizontal Timeline.
- **Tab stops:** Zoom out, Zoom in, the Dimension tab, then for each Timeline **one** stop, the roving button (Finding 1, #473: it used to be two, the `svg` group first). Tab out of a grab goes to the next stop.
- **Enter** on a slot makes the default 30-minute block and opens the panel with focus in the Activity field; on an Entry it opens the panel (same focus). Escape closes the Activity list, a second Escape closes the panel and focus is back on the Entry.
- **Space on a slot does nothing** and Shift + arrow only moves focus like an arrow (Finding 2, #474: decided, the key map now says so). **Delete and Backspace on an Entry do nothing** (Finding 3, #475).
- **Grab (Space on an Entry):** the status bar (`.keyboard-status`, `role=status`, polite) says "Grabbed sleeping, 06:00 to 06:30. Left and Right arrow keys move it. Shift with an arrow key changes its end; Alt and Shift with an arrow key change its start. Enter to confirm, Escape to cancel." Then each step "Now 06:10 to 06:40." Right moves the Entry 10 minutes, Shift+Right the end, Alt+Shift+Left the start, PageDown an hour, End and Home the limit ("Now 07:30 to 08:20. The next entry now starts at 08:20. Limit reached: the neighbouring entry can't be shorter than 10 minutes." and "Now 04:00 to 04:50. Limit reached: start of the day."). Escape says "Cancelled. sleeping is back at 06:00 to 06:30." Tab (focus leaving) cancels the same way, and the Entry is unchanged. The grab shows the previewed blocks and the focus ring follows the grabbed Entry.
- **Shortcuts (focus on a Timeline stop, not grabbed):** `]` and `[` go to the next/previous Dimension, wrapping (Primary `[` goes to Enjoyment), close the panel if open, and put focus on the new Dimension's Timeline (an Entry if it has one at that stop, else the 04:00 slot). `,` and `.` go to the previous/next day with focus on the same time of day (the 06:00 Entry became "Add entry at 06:00" on the empty day), `.` on today does nothing, `t` goes to today. Shift+`t`, Ctrl+`.` and Alt+`]` do nothing. In the Activity field, in the panel, and while an Entry is grabbed, none apply.
- **Focus ring:** a ring follows keyboard focus; the code hides it after a mouse press (`noteInput`), not yet watched in the app (scenario 1.3).

### Harness decisions

1. New `e2e/keyboard/helpers.ts` re-exporting what it needs from the other helpers and adding `focusEntry(page, start, end)`, `reachSlot(page, time)` (Home, then PageDown for the hours, then Right for the tens), `statusText(page)` (the status bar's text) and `focusedName(page)` (the focused element's name).
2. Seed with the UI (`saveEntryAt`), then Escape. Press keys with `page.keyboard`; assert focus by name and stored times with `savedEntries`/`times`.
3. Desktop project only for the horizontal Timeline; one phone spec (vertical Timeline with Up/Down) only if cheap, since a phone has no keyboard.
4. A key after a key: wait for the effect (an `expect` on focus or the status), never a fixed time.
5. Specs for known bugs go in as `test.fixme` naming the issue, each confirmed failing first.

## Test Scenarios

### 1. Entering and roving (Desktop)

**File:** `e2e/keyboard/roving.spec.ts`

#### 1.1. Each Timeline is a single Tab stop (#473, fixed)

1. Tab from the Dimension tab through the page.
   - expect: one stop per Timeline, on its slot or Entry. **Was two (the `svg` group, then the button); fixed.**

#### 1.2. Arrows, Home, End, PageUp, PageDown move focus along the Timeline

1. From an Entry: Left, Left, Right, Right, Right.
   - expect: the slot before, the slot before that, back, the Entry, the slot after it.
2. Home and End from a slot and from an Entry.
   - expect: 04:00 and 03:50 slots (Finding 4).
3. PageDown and PageUp.
   - expect: one hour at a time; at 03:50 PageDown stays.

#### 1.3. A mouse press hides the ring that the keyboard shows

- expect: the focus ring is present after a key, gone after a click.

### 2. Entry actions (Desktop)

**File:** `e2e/keyboard/entry.spec.ts`

**Done (entry.spec.ts, 2 specs and 2 `test.fixme`):** Enter opens the Entry with focus in the Activity field and its times; the first Escape closes the Activity list, the second the panel, and focus is back on the Entry. Delete and Backspace are `test.fixme` for #475, each confirmed failing without it (the delete confirmation never appears).

#### 2.1. Enter opens the panel and Escape returns to the Entry

- covered for focus in `edit-entry/a11y.spec.ts`; here only the keyboard path and the two-Escape order (list, then panel).

#### 2.2. Delete or Backspace asks to delete (#475, fixed)

1. Focus an Entry, press Delete; repeat with Backspace.
   - expect: the delete confirmation. **Was nothing; fixed.**
2. Then "Delete it" (Shift+Tab, Enter), or Escape, twice.
   - expect: the Entry gone with focus on its gap; or the Entry kept, the panel closed, focus back on it.

### 3. Creating from a slot (Desktop)

**File:** `e2e/keyboard/create.spec.ts`

**Done (create.spec.ts, 3 specs):** Escape (the list, then the panel) cancels a create from a slot: nothing stored, focus on the slot. Space does nothing on a slot and Shift+arrow moves focus like an arrow (#474: decided, see Finding 2). A longer block than the default is made with the panel's end time, from the keyboard alone (Enter, the end field, an Activity, Save).

#### 3.1. Space and Shift + arrow do nothing special on a slot; a longer block is made in the panel (#474, key map corrected)

1. On a slot, Space, then Shift+Right.
   - expect: nothing is created or opened; Shift+Right moves focus one slot, like Right.
2. Enter, then the panel's end time set to 10:00, an Activity, Save.
   - expect: a block 09:00-10:00 stored (the keyboard's way to a block a drag would paint).

#### 3.2. Escape cancels a create from the keyboard

- expect: nothing is stored and focus is on the slot.

### 4. Grab mode (Desktop)

**File:** `e2e/keyboard/grab.spec.ts`

**Done (grab.spec.ts, 11 specs):** the pick-up message, every key and its step text, Home/End at the start of the day and at "now", a touching neighbour giving way to 10 minutes ("The next entry now starts at ..."), Escape after a move and a resize, nothing stored until confirmed, "No change", a trimmed neighbour restored by moving back, Enter and Space confirming, and Tab or a click cancelling. A neighbour that is back at its stored span is not mentioned again in the step text ("Now 06:00 to 06:30."), and the restore is shown by "No change" on Enter.

#### 4.1. Space picks the Entry up, and says so, with the keys

- expect: the status bar says "Grabbed ...", the keys, and Enter/Escape.

#### 4.2. Each key moves by the amount the flow says

1. Right/Left 10 minutes; Shift end edge; Alt+Shift start edge; PageDown/PageUp one hour (with and without Shift); Home and End to the limit.
   - expect: the status text after each ("Now ...") and, after Enter, the stored times.

#### 4.3. Limits are the same as for a drag, and said

- expect: neighbour trimmed to 10 minutes with "The next entry now starts at ..." and "Limit reached: ..."; start of the day; "now" on the current day.

#### 4.4. Nothing is stored until Enter; Escape discards every change

1. Move, resize, then Escape.
   - expect: stored times unchanged, "Cancelled. ... is back at ...".

#### 4.5. Confirming with no change says so, and stores nothing

- expect: "No change. ... stays at ..."

#### 4.6. Tab and a click cancel the grab; the Entry is as it was

#### 4.7. Moving on and back restores a trimmed neighbour (one run), and a change of key starts a new run

- expect: the neighbour back at its stored span after Right then Left; after a move then a resize, Escape restores both.

#### 4.8. Enter and Space both confirm

### 5. Shortcuts (Desktop)

**File:** `e2e/keyboard/shortcuts.spec.ts`

**Done (shortcuts.spec.ts, 17 specs):** `[` and `]` (next/previous, wrapping at both ends, closing the panel, focus on the new Timeline), `,` `.` `t` (day, same time of day, never a day that has not begun, the same as the Previous day button, and the 04:00 boundary with the clock at 02:00 and at 05:00), not with Ctrl, Alt or Meta or as Shift+`t`, not in the Activity field, not in the panel outside a text field, not while grabbed, and the dialog listing the five. A key that does nothing on today (`.`, `t`) proves nothing about scope, so the modifier specs use keys that would change something (`Ctrl+,`, `Alt+]`, and `Shift+t` after going back a day).

#### 5.1. `[` and `]` change Dimension, wrap, close the panel and take focus to that Timeline

#### 5.2. `,`, `.` and `t` change the day like the buttons, never reach a day that has not begun, and keep focus at the same time of day

#### 5.3. Not with modifiers, not as Shift+`t`

#### 5.4. Not in a text field, the activity list or the panel, and not while grabbed

#### 5.5. The "Keyboard shortcuts" dialog lists every key above

- expect: the dialog (opened from the nav menu, by keyboard) has a line for each shortcut.

### 6. End to end by keyboard (Desktop)

**File:** `e2e/keyboard/journey.spec.ts`

**Done (journey.spec.ts, 2 specs):** one spec Tabs into the Primary Timeline and creates (Enter, an Activity, Save), edits (Enter, another Activity, Save), moves (Space, ArrowRight x3, Enter), resizes (Space, Shift+ArrowRight x2, Enter) and deletes (Enter, Delete, then "Delete it", with "Keep it" focused first and "Delete it" just before it in the tab order) an Entry, asserting the stored times and the focus after every step (an Entry, or the gap it left). A second runs a session of grabs, cancels, a Tab out of a grab and every shortcut and asserts no console or page errors. Delete by key is #475 (entry.spec.ts); the Activity list has to be closed with Escape before Tab reaches the panel's buttons.

#### 6.1. Create, edit, move, resize and delete an Entry with the keyboard alone

1. Enter on a slot, choose an Activity, Save; Enter, change it, Save; Space, arrows, Enter to move; Space, Shift+arrows, Enter to resize; Enter, the panel's Delete.
   - expect: the stored Entry at each step; focus never lost (always on an Entry or slot). Delete by key is a separate spec (2.2, #475).

### 7. Cross-cutting

- No console errors across a keyboard session (a grab, a cancel, a shortcut).
- No console errors across a keyboard session: done (journey.spec.ts).
- The vertical Timeline (phone layout) uses Up/Down: done (phone.spec.ts, on the mobile project: Down and Up go to the next and previous slot and Right does nothing).

## Findings

Recorded while exploring the live app.

1. **Fixed (#473): two Tab stops per Timeline.** The `svg` clips its content (`overflow: hidden`), which makes it a scroll container, and Chrome puts a scroll container in the Tab order before the stop inside it. `TimelineKeyboard.connect` now sets `tabindex="-1"` on it, so the slot or Entry is the one stop. The spec in `roving.spec.ts` walks all six Timelines and is real.
2. **Decided (#474): the key map was corrected, not the app.** The map said Space on a slot starts a create that Shift + arrow extend; only Enter makes the default block. The panel's start, end and duration fields already give a keyboard user a block of any length (2.5.7: every drag has a non-drag path), so building an extend mode was not worth its design and announcement cost. The map and the flow now say Space and Shift + arrow do nothing special on a slot, and `create.spec.ts` asserts it.
3. **Fixed (#475): Delete and Backspace on an Entry did nothing.** They now open the Entry in the panel and ask its delete question with Keep it focused (the panel's `askToDelete` action, `TimelineKeyboard.startDelete`); the flow says so. The specs in `entry.spec.ts` are real.
4. **Fixed (key map corrected in the first build PR):** Home/End on an **Entry** go to the first/last **slot** of the day (04:00 and 03:50), as on a slot; the key map said first/last Entry. It now says what is built, and `roving.spec.ts` asserts it.
5. **Known, not filed here:** the Activity combobox keeps `aria-expanded="false"` while its list is open, slot buttons are 20px wide at default zoom (under 24px; the flow was relaxed for them in #525), and #203 (all in #399).
6. **Unverified:** a screen reader reading the status bar and the Entry names (only the live region's text is asserted), the focus ring's contrast ratio and that it is not hidden by a neighbour (WCAG 2.4.7/2.4.11; assert presence and bounds, not colour), the phone layout's Up/Down roving, the "Dimension tabs" `role=tab` keyboard model (its own arrow-key behaviour), and reduced-motion.

## Order of work

1. Helpers and roving (1.x), with the `fixme` for #473 and the key-map correction for finding 4.
2. Grab mode (4.x).
3. Shortcuts (5.x).
4. Entry actions, create and delete (2.x, 3.x), with the `fixme` for #475 (fixed since).
5. The journey and cross-cutting (6.x, 7).
