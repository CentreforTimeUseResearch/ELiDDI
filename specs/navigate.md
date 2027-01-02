# ELiDDI Navigate Test Plan

## Application Overview

Source of truth: `docs/design/flows/navigate.md` (acceptance criteria). This plan maps each criterion to a spec and records what was seen in the live app (desktop 1280x800 and phone Pixel 7 412x839, accounts off, clock fixed; the day restriction on a third dev server). The planner agent was not available, so the app was explored with throwaway Playwright scripts. It builds on the other suites and their helpers. **Already covered elsewhere, not repeated:** the `,` `.` `t` shortcuts and the 04:00 boundary for them (`e2e/keyboard/shortcuts.spec.ts`); `[` `]` (same file); the date picker and shortcuts dialogs' names (`e2e/dialogs/names.spec.ts`); the no-JS shell's `navigate` behaviour (`e2e/no-js/navigate.spec.ts`); the pure rules of the day restriction, expiry, deadline text and messages (unit tests in `src/utils/permittedDays`, `expiry`, `deadlineWarning`, `restrictionMessage`, `navigation`).

Starting state unless noted: `diaryPage` fixture with `clockAt: EVENING` (2026-06-15, a Monday, 18:00), the Primary activity Dimension, today's Diary with Entries made through the UI (`saveEntryAt`).

### How the UI behaves (selectors and facts)

- **Top bar** (`el-nav-bar`): `.previous-day-button` named "Previous day, Sunday 14 June", `.next-day-button` named "Next day, Monday 15 June", `.change-date-button` (the date indicator, "Selected day: 15/06/2026 change", with the day's status beside it: "Not started", "In progress", "Complete"), `.ham-menu` "Menu", and the menu links `.instructions-button`, `.shortcuts-button`, `.reset-diary-button`.
- **Next day on today:** `aria-disabled="true"` (not the `disabled` attribute), named just "Next day", with `title` and visible text "You can't fill in days that haven't happened". A click on it does nothing (use `force`, or assert the state).
- **Day change is announced** in the hidden polite region (`.announcer`): "Showing Sunday 14 June, 0 of 6 timelines started"; focus stays on the button pressed (after Previous it is on the button, now named "Previous day, Saturday 13 June").
- **Date dialog** (`getByRole('dialog', { name: 'Choose a day' })`): an `input[type=date]` (`max` is today, no `min`) and a button for each known day, "13/06/2026: Not started", "14/06/2026: In progress", plus "close". A future date typed in is refused: the input goes back to the current day and the dialog stays open. Choosing a day (the button, or a valid date typed in) switches to it, closes the dialog, announces it, and focus is on the date button. Escape closes it with focus on the date button.
- **Unsaved edits:** with the panel holding an edit, Previous day shows the panel's own leave prompt ("You have unsaved changes to this entry." Save, Discard, Keep editing) and the day does not change until it is answered.
- **Dimension, desktop:** the row labels are `role=tablist` named "Dimensions", `aria-orientation=vertical`, one `tabindex=0` tab (the selected one). Down and Up move and select, wrapping; Home and End go to the ends; the choice is kept across a day change. There is no announcement of a Dimension change.
- **Dimension, phone:** `el-timeline-picker select` named "Dimension" (six options) keeps focus as it changes; a horizontal swipe on the Timelines moves to the next or previous Dimension; a swipe never changes the day.
- **Zoom:** "Zoom in" and "Zoom out" announce "Zoom 125%" and so on; at the closest, "Zoom 400%, the closest view" and focus goes to Zoom out; at the widest, "Zoom 38%, the whole day is showing" and focus goes to Zoom in; the pressed button disables itself at a limit. **The visible centre is not kept** (Finding 1, #491).
- **Top bar by width** (fresh page loaded at each width; loaded fresh, since a live resize was not trusted in the probe: Finding 2): below 630px the burger shows, the Previous/Next arrows do not, "change", the Dimension select and the menu links show; from 630 to 1023 the burger goes and the arrows are there; 1024 to 1199 the burger returns; from 1200 it goes again; no horizontal scroll at 360.
- **Day restriction `weekday_weekend`** (a third dev server: `node scripts/dev-local.js --day-restriction weekday_weekend -- --port 5197 --strictPort`): with the clock on Wednesday 2026-06-17 12:00 the dialog lists only the 15th, 16th and 17th; Previous steps to the 16th and 15th, then is `aria-disabled` with the text "There is no earlier day you can open" (and "There is no later day you can open" on the 17th). Saving the first Entry of a day shows a `.deadline-notice` "You have started Wednesday 17 June. Complete it by 04:00 on Saturday 20 June, or it will be deleted." with Dismiss, says it aloud, and puts `.deadline-line` "Complete this day by 04:00 on Saturday 20 June" above the timelines. With a weekday complete (seeded) and no weekend day in the window: the page shows that day and says "You have completed one day. You still need to fill in a weekend day, but there is none you can fill in right now." above the timelines and at the top of the dialog; Enter on an Entry of the completed day says "This day is complete, so it cannot be changed." and opens nothing. An in-progress day past its deadline (the 10th, deadline 04:00 on the 13th) is gone from the stored state on open, and the notice names the day that remains and its deadline. Pressing "Diary complete" for a day with other in-progress weekdays opens the dialog "Complete this day and delete the others?" ("You can complete only one weekday day. Completing this one deletes the weekday days you started but did not finish: Monday 15 June") with focus on Go back; nothing is deleted until "Complete and delete".

### Harness decisions

1. New `e2e/navigate/helpers.ts`: `currentDay(page)` (the stored `currentDate`), `announcement(page)` (the `.announcer` text), `dayButtons(page)`, `openDatePicker(page)`, and `seedDiaries(page, diaries, currentDate)` (writes `state.diaries` and `currentDate` to local storage and reloads, the way the probes did).
2. **A third dev server** in `playwright.config.ts`: `node scripts/dev-local.js --day-restriction weekday_weekend -- --port 5197 --strictPort` (the restriction before the lone `--`, the port after it; this is the command that was run for the exploration), with `reuseExistingServer`, and the specs of the restriction in `e2e/navigate/restricted/` set `test.use({ baseURL: 'http://localhost:5197' })`. Desktop project only; the specs for it do not run on the phone.
3. A valid seeded Diary for the "Diary complete" specs: Primary with no gaps (Sleeping 04:00-20:40, Eating, Working to the end), Secondary with a different Activity, so the two non-advice checks pass; the advice checks may fail and are only advice.
4. The phone layout needs fresh loads at a width (`page.setViewportSize` before `goto`, or a `viewport` option), since the layout does not re-flow after load.
5. Specs for known bugs go in as `test.fixme` naming the issue, each confirmed failing first.

## Test Scenarios

### 1. Stepping days (no restriction)

**File:** `e2e/navigate/days.spec.ts` (desktop; one phone spec for the missing arrows)

**Done (days.spec.ts, 8 specs):** 1.1 to 1.5 as below; the button names carry the neighbouring day; focus stays on the button across two presses. The 04:00 boundary uses two describes with their own `clockAt` (02:00 and 04:00 on the 16th): the day showing after a reload is the stored `currentDate`, not today, so moving the clock on a loaded page proves nothing.

#### 1.1. Previous and Next change the day and keep what was entered

1. Save an Entry on today, Previous day, save another, Next day.
   - expect: each day keeps its Entries; the stored `currentDate` follows; the buttons' names carry the neighbouring day.

#### 1.2. Next is disabled on today, and says why

- expect: `aria-disabled=true`, the text "You can't fill in days that haven't happened"; a click changes nothing.

#### 1.3. Every change is announced, and focus stays on the button used

1. Previous day, then Previous day again, then Next day.
   - expect: "Showing Sunday 14 June, 0 of 6 timelines started" each time with the right day and count (1 of 6 once an Entry is saved); focus on the same button each time, so it can be pressed again.

#### 1.4. The 04:00 boundary

1. Clock at 02:00 on the 16th.
   - expect: the day shown is the 15th and Next is disabled; at 05:00 the day shown is the 16th (the `,` `.` `t` side is in `keyboard/shortcuts.spec.ts`).

#### 1.5. Below 630px the arrows are gone and "change" is the way to another day (Phone)

- expect: no `.previous-day-button` or `.next-day-button`; the date dialog changes the day.

### 2. The date picker

**File:** `e2e/navigate/picker.spec.ts`

**Done (picker.spec.ts, 5 specs):** the list with each known day's state and the input's `max`; a day chosen with its button; a future date refused (the input goes back, the dialog stays); a past date taken (switch, close, announce, focus on the date button); Escape.

#### 2.1. Lists each known day with its status, and respects "today"

1. Make Entries on two days, open the picker.
   - expect: a button per known day with "Not started", "In progress" or "Complete"; the date input's `max` is today.

#### 2.2. A future date is refused, a past one is taken

1. Type a future date; then type a past one.
   - expect: the first resets the input and leaves the dialog open and the day unchanged; the second switches the day, closes the dialog, announces it, and focus is on the date button.

#### 2.3. Escape closes it, focus back on the date button

### 3. Unsaved edits

**File:** `e2e/navigate/unsaved.spec.ts`

**Done (unsaved.spec.ts, 4 specs; Previous day with Keep editing is in `edit-entry/leave.spec.ts`):** Discard goes on and drops the edit; Save saves and goes on; the date picker asks too, and Keep editing stays on the day with the edit; nothing changed means no question. No bug found: the date picker is guarded as the arrows are.

#### 3.1. Previous day and the date picker both ask first when the panel holds an edit

- expect: the leave prompt (Save, Discard, Keep editing); the day does not change until answered; Keep editing keeps the edit; Discard goes on to the day.

### 4. The top bar by width

**File:** `e2e/navigate/topbar.spec.ts`

**Done (topbar.spec.ts, 14 specs, each on a fresh load):** the burger and the arrows at 360, 629, 630, 1023, 1024, 1199 and 1200 (also the date, the Dimension select, and no sideways scroll); font sizes and one row at 360, 800, 1100 and 1280 (the date and "change" 12px, or 14px from 630 to 1023, so over the 11px floor; the select 16px; the menu links 16px in the bar from 1200 and 20px in the drawer; the burger, date, select and arrows within 20px of one another vertically); the links in the bar from 1200, and the burger opening a menu with its links in reach at 360 and 1100. The 11px and 16px floors and "no second row" are no longer unverified.

#### 4.1. What shows at 360, 629, 630, 1023, 1024, 1199, 1200 (fresh loads)

- expect: the table above; no horizontal scroll at 360; the date and "change" always there.
- **Unverified here:** the 16px and 11px text sizes, and "no second row" (assert computed font sizes and that the bar is one row high).

### 5. Switching Dimension

**File:** `e2e/navigate/dimension.spec.ts`

**Done (dimension.spec.ts, 3 desktop specs and 2 phone specs):** the six tabs, one Tab stop and the vertical orientation; Down, Up, End, Home with wrapping, focus following; a click, and the choice kept across a day change; on the phone the select with six options keeping focus, and a swipe moving one Dimension each way without changing the day (the `swipe` helper is in `helpers.ts`).

#### 5.1. Desktop: the tab list keys and the choice kept across days

1. Down, Up, End, Home on the selected tab; click a tab; Previous day.
   - expect: the selection moves and wraps; one tab stop; the Dimension is the same after the day changes.

#### 5.2. Phone: the select and a swipe change Dimension, the select keeps focus, a swipe never changes the day

### 6. Zoom (Desktop)

**File:** `e2e/navigate/zoom.spec.ts`

**Done (zoom.spec.ts, 8 specs):** each step's announcement; "Zoom 400%, the closest view" with focus on Zoom out; "the whole day is showing" with focus on Zoom in; the level (the day's width) kept across a day change; and the centre kept (#491): zooming in, zooming out, seven steps either way without drifting more than two slots, and the window staying at the start of the day when it was there. The centre is the middle of the visible area after the label gutter as a fraction of the day, and a slot is `10 / 1440` of it.

#### 6.1. Announcements, limits and focus

- expect: "Zoom 125%" and so on; at the limits "the closest view" and "the whole day is showing"; the pressed button disables and focus goes to the other.

#### 6.2. The visible centre is kept (#491, fixed)

1. Zoom in three times, scroll, zoom in and out.
   - expect: the time at the centre of the visible area is the same within a slot. **Was: the scroll position stayed and the centre drifted (0.2889 to 0.2528 to 0.2247 of the day); fixed.**

#### 6.3. The zoom is kept across a day change

### 7. A weekday and weekend study (Desktop, port 5197)

**Folder:** `e2e/navigate/restricted/` (several files)

#### 7.1. The window and the picker (`window.spec.ts`)

**Done (window.spec.ts, 6 specs), with the harness (the third dev server in `playwright.config.ts` on port 5197, `e2e/navigate/restricted/`, desktop project only):** the dialog lists the three days of the window; a day is chosen with its button and focus returns to the date button; Previous stops at the first day with `aria-disabled` and "There is no earlier day you can open"; Next stops at today with "There is no later day you can open"; at 03:59 on the 17th the window is the 14th to the 16th and at 04:00 it is the 15th to the 17th. **The dialog has no date input under a restriction**, so there is nothing to type a day outside the window into; the refusal of a scripted date is the pure rule's (unit-tested).

- expect: only the three days in the window are listed and reachable; Previous/Next stop with "There is no earlier day you can open" / "later"; 03:59 and 04:00 on the boundary give the day before and the day after.

#### 7.2. Deadline notices (`deadline.spec.ts`)

**Done (deadline.spec.ts, 6 specs):** a day with nothing in it shows no deadline; the first Entry brings the dated notice, said aloud, and the line above the timelines; neither takes focus; dismissing the notice leaves the line; a later day started after dismissing brings the notice back with its own deadline (D+3 at 04:00: the 16th's is Friday the 19th); the date control ("In progress, complete by 04:00 on Friday 19 June") and each started day in the dialog carry the deadline. The notice and line elements are always in the DOM and hidden when not shown, so the specs use `toBeHidden`/`toBeVisible`, and the line checks visibility as well as its text.

- expect: the first Entry shows the dated notice (dismissable, aloud) and the line above the timelines, which dismissing the notice does not remove; none takes focus; a day started later brings the notice back; the dialog and the date control show each started day's deadline.

#### 7.3. The lock and "nothing to fill in" (`lock.spec.ts`)

**Done (lock.spec.ts, 7 specs):** a completed weekday with no weekend day in the window (clock Wednesday the 17th): the page shows the completed day (the one left showing), says "You have completed one day. You still need to fill in a weekend day, but there is none you can fill in right now." in `#restriction-message` and aloud, the dialog says it at the top and lists only "15/06/2026: Complete", and Previous and Next both stop; with a weekend day in the window (Saturday the 20th) the dialog lists the completed Thursday and the Saturday but not the Friday, the completed day opens, and the Saturday can be filled in; with both complete "You have completed both days. Thank you. You can still look at them." above the timelines, in the dialog and aloud, and both days open.

1. Seed a completed weekday and no weekend day in the window.
   - expect: the message above the timelines and at the top of the dialog, announced once; the completed day still opens.

#### 7.4. A completed day is view-only (`viewonly.spec.ts`)

**Done (viewonly.spec.ts, 10 specs):** `#view-only-note` (a separate line from `#restriction-message`) says "This day is complete, so it cannot be changed." and the Entry can be read; a click on an empty slot or the Entry opens no panel and announces the same; a drag of the Entry changes nothing; Enter, Space, Delete and Backspace on the Entry, and Enter on an empty slot, do nothing and say why (no grab, no panel, stored state unchanged); Reset asks, and on confirming says "This day is complete, so it cannot be reset." with the Entry kept; a day still in progress opens as usual. **A pointer drag gives no new announcement** (the note above the timelines is the standing reason), which seems acceptable and is not filed.

- expect: Enter on an Entry says "This day is complete, so it cannot be changed." and opens nothing; creating, moving, resizing and deleting are refused, by pointer and keyboard.

#### 7.5. Expiry on open (`expiry.spec.ts`)

**Done (expiry.spec.ts, 4 specs):** an in-progress day past its deadline (the 10th, due 04:00 on the 13th) is gone from the stored state on open and the 16th stays; the notice names only the day that remains; a complete day is never deleted however old; and with the day open, `clock.fastForward` past its deadline (04:00 on the 20th) deletes it (the page checks every half minute). The fast-forward takes milliseconds, not a time string.

1. Seed an in-progress day past its deadline and a current one.
   - expect: the old day is gone from the stored state, the current one stays, a completed day never goes, and the notice names what remains.

#### 7.6. Completing a day that discards others (`complete.spec.ts`)

**Done (complete.spec.ts, 7 specs):** with another weekday in progress, "Diary complete" opens "Complete this day and delete the others?" naming Monday 15 June with Go back focused; Go back and Escape each change nothing and send nothing; "Complete and delete" completes the day and deletes only the other (the submission is sent once, for the completed day); a failed submission (a 500) deletes nothing and leaves both days in progress; with no other day there is no dialog and the day is completed; a started weekend day is not discarded by completing a weekday; the completed day is view-only afterwards. **Harness:** the study's submit address (`https://pipe.jspsych.org/api/data/`) is stubbed with `page.route`, so nothing leaves the machine; the stub answers the cross-origin preflight too (without CORS headers the browser blocks the POST and the day is never completed); completing shows the thank-you view (the sample config's `redirect_after_day`, since #548; before that the Respondent was sent to a stubbed `pages/thank-you.html`), so the specs wait for the view and read the stored days from the page; an Entry stores its Activity's **label** (`sleeping`, `eating, drinking, meal, at home or work`), which the sleep and eating advice checks look up, so the valid seeded day uses labels, and `seedDiaries` now takes `secondary` Entries and an Activity per Entry. The thank-you redirect firing after day one is the known open question in memory (behaviour unspecified).

1. A valid seeded Diary on two in-progress weekdays, "Diary complete".
   - expect: the dialog names the other day and its focus is on Go back; Escape (and Go back) change nothing; "Complete and delete" completes it and deletes only the other.

#### 7.7. With no restriction nothing changes (any study)

- expect: covered by the scenarios above running on the default server.

**Fixed study, the day dialog on opening (#556, follow-up to #554; `day-choice-fixed.spec.ts`, 4 specs):** a fourth dev server on port 5196 (`playwright.config.ts`: vite run directly with a `fixed` study in `ACTIONS_ENV`, the 16th and 18th of June 2026, because `dev:local` has no option for fixed days). With the clock on Wednesday 17 June the dialog follows onboarding, says "Choose the day you are filling in", lists the 16th as a button and the 18th as text ("not open yet, opens on Thursday 18 June"), opens for a returning Respondent, a day is chosen with its button, and Escape leaves the day showing. Mutation check: a `shouldOfferDayChoice` that leaves out `fixed` fails all four.

### 8. Not planned for e2e

- `fixed` mode and the cut-off date: more dev servers for little extra; the pure rules are unit-tested (`permittedDays`, `restrictionMessage`).
- Server accounts and the sync indicator: outside the frontend-only scope.
- The no-JS shell: `e2e/no-js/navigate.spec.ts` (the restriction removing the form is in `generateNoJs.test.js`).

## Findings

Recorded while exploring the live app.

1. **Fixed (#491): zoom did not keep the visible centre.** The flow says it does (state 7 and an acceptance criterion); the scroll position in pixels stayed through a zoom step, so the centre drifted (about 52 minutes a step). `HorizontalTimelineAxis.changeZoom` now reads the scroll position before the dispatch and sets it after, from `scrollToKeepCentre` (`zoomCentre.js`, pure and unit-tested): the centre as a fraction of the day, kept at the new width, never below 0, the browser holding it at the far end. The specs in `zoom.spec.ts` are real.
2. **Possible, not confirmed: the layout may not re-flow after a live resize.** After `setViewportSize` down to 360 and back up to 1280 in one page, a probe still found the Dimension select showing and no visible tab list, where a fresh load at 1280 has the tab list. The check of visibility was crude (the tab list may simply not report a box), so this is not filed; the specs load a fresh page at each width and the question stays open.
3. **Unverified:** the sync indicator and badge (server accounts); the phone's date and Dimension controls at the breakpoints; reduced motion; the `fixed` mode and the cut-off date.

## Order of work

1. Helpers and stepping days (1.x), then the picker (2.x), unsaved edits (3.x).
2. Top bar by width (4.x), Dimension (5.x), zoom with the `fixme` for #491 (6.x).
3. The third dev server and the restriction specs (7.x), one or two files per PR.
