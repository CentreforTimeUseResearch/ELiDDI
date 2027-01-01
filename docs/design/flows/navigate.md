# Flow: Navigate between days and views

## Trigger

The Respondent wants to see or complete a different Diary day, switch Dimension, or change the zoom of the time axis.

## States

1. **Current day**: the top bar shows the date with a "change" link, and Previous / Next day arrows from 630px up. Below 630px the arrows are hidden and "change" (the date picker) is the only way to another day. There is no Today button (diaries are usually two days long). ![Current](../screens/navigate/01-current-day.png)
2. **Previous / next day**: the arrows switch `currentDate` by one Diary day; the Timeline is replaced and scrolled to the start of the day (or to "now" for today). ![Step](../screens/navigate/02-step-day.png)
3. **Date picker**: the date button opens the date dialog; choosing a date switches to it. Future dates are disabled. ![Picker](../screens/navigate/03-date-picker.png)
4. **Top bar by width** (issue #274, designs in `docs/design/new/`): below 630px burger, date + "change", Dimension dropdown, help button, with the burger opening the menu drawer; 630-1023px has no burger, the menu is a permanent sidebar (one 375px timeline shows at a time, so it does not need the width) and the room the burger leaves spreads out the Previous / date / Next controls; 1024-1199px shows the wide timeline view, which needs the width, so the burger and overlay drawer return; from 1200px the five menu links (Instructions, Keyboard shortcuts, Reset, View stats, About this study) are in the bar and there is no sidebar. With server accounts on, the sync indicator sits beside the help button from 630px and in the top of the drawer below it; a failed save puts a badge on the burger.
5. **Future boundary**: Next day is disabled on today with an explanation ("You can't fill in days that haven't happened"). ![Future](../screens/navigate/05-future-boundary.png)
6. **Switch Dimension**: narrow screens swipe between Timelines or use the Dimension picker; desktop selects the row label. The active Dimension is indicated. ![Dimension](../screens/navigate/06-switch-dimension.png)
7. **Zoom (desktop)**: zoom buttons change how much of the day the axis shows; scroll keeps the visible centre. ![Zoom](../screens/navigate/07-zoom.png)

A Diary day runs from the 04:00 boundary ([ADR 0001](../../adr/0001-day-boundary-not-midnight.md)); "today" before 04:00 is still the previous Diary day.

## Day restriction (study setting)

A study can limit which days a Respondent may fill in (`general.day_restriction`, epic #294). With no restriction, or `mode: any`, everything above applies unchanged. Otherwise only **permitted days** can be reached, by every control: the date dialog lists only them, Previous / Next step to the previous / next permitted day (and are disabled, with a text reason, when there is none), and a typed or scripted date that is not permitted is refused and the control reset. A Respondent can still view a Diary they have completed.

- **`fixed`**: exactly two dates set by the researcher, the same for every Respondent, filled in in any order. A fixed day may be in the future; until it arrives it is listed but cannot be opened, and the dialog says so ("opens on Tuesday 10 March"). No window, no deletion.
- **`weekday_weekend`**: one weekday Diary and one weekend Diary (Saturday and Sunday by Diary day; public holidays are not special).
  - **Window**: only today, yesterday and the day before are permitted (`window_hours`, default 48). A day's **deadline** is the start of Diary day D+3 (04:00 on that day with the default boundary). An optional **cut-off date** is the latest Diary day that can be filled.
  - **Lock**: once a weekday Diary is complete only weekend days are permitted, and once a weekend Diary is complete only weekdays. When both are complete the Respondent is told they have finished and no further day is offered.
  - **Completed Diaries are view-only**: a Respondent can open a completed day but not change it. Editing would return it to in progress, which would lift the lock and, once its deadline passed, make a finished Diary eligible for deletion. (Under `fixed` and `any` a completed Diary stays editable as today.)
  - **Several in progress**: while neither kind is complete the Respondent may have several Diaries in progress. Completing one discards the other started Diaries of its kind. When the Respondent presses "Diary complete" they are first told which (a dialog naming each day, whose focus starts on Go back and which Escape cancels), before any "are you sure?" about soft checks; nothing is deleted unless the submission then succeeds, and only from this device (the server keeps its copy).
  - **Expiry**: an incomplete Diary whose deadline has passed is deleted from this device when the diary next opens, and while it is open when the deadline passes. A completed Diary is never deleted. The server copy (with server accounts) is kept. The Respondent starts again on a permitted day.
  - **Notices**: the Respondent is told the deadline in four places, none of which takes focus or blocks entry. (1) When the first Entry of a day is saved, aloud (politely) and in a notice above the timelines that can be dismissed: "You have started Wednesday 11 March. Complete it by 04:00 on Saturday 14 March, or it will be deleted."; a later day started after dismissing brings the notice back. (2) When the diary opens, any started day that will be deleted is named with its deadline, once per open, in the same notice and aloud; a day completed or deleted afterwards leaves the notice. (3) One line above the timelines for the day showing, always there for a started day and not dismissable ("Complete this day by 04:00 on Saturday 14 March"); it is a single small line because screen space on a phone is the constraint. (4) Each started day's deadline in the date dialog, and read with the date by screen readers (the bar has no room to draw it).
- **Nothing to fill in**: when no day can be opened the page says why, in words, instead of showing an empty picker: above the timelines, at the top of the date dialog, and aloud once (politely) when it changes. One message per case: both days complete ("You have completed both days. Thank you. You can still look at them."); a fixed day not here yet, naming when it opens; the cut-off date passed, naming it; one day complete and no day of the other kind in the window. Completed days can still be opened and read. The day left showing, if the study does not allow it, is shown but cannot be changed (creating, opening, moving and resizing are refused with "The study does not allow entries on this day."). The message and the day showing follow the clock (a fixed day opens at the Day boundary) without anything else changing.

### Choosing a day when the diary opens (#554)

Testers were confused about which days they could fill in, and the date dialog was only reachable through "change". Under `fixed` and `weekday_weekend` the date dialog therefore opens by itself, once each time the diary opens, before the Respondent starts on the timelines. Returning Respondents get it too; if that proves to be too many dialogs it is switched off in one place (`shouldOfferDayChoice` in `src/utils/permittedDays.js`).

- **When**: the first time the diary can be seen in a page load: after login (server accounts), the questionnaire gate and onboarding, whichever apply. Onboarding first, then the day, then entries.
- **Once per open**: closing the dialog or choosing a day does not bring it back, and neither does reopening onboarding from the help button. With server accounts, logging out and in again counts as a new open.
- **Not forced**: Escape and the close button leave the day that was showing. The day the Respondent chooses works as it does from "change".
- **What it says**: one line above the list of days: "Choose the day you are filling in". When no day can be filled in, the dialog gives the reason as above ("Nothing to fill in"), including after both days are complete.
- **Not under `any`** or with no restriction: there is nothing to choose between.
- **Accessibility**: it is the ordinary date dialog, so it has its name, takes focus into the dialog and returns it to where it was when closed.

The device clock is trusted; there is no server-side check of the window.

Where the Respondent goes after submitting a day (a thank-you view, or an external address) is in [After a submitted day](submit-redirect.md).

## Baseline behaviour without JavaScript

The page holds one link, to the no-JS diary the ELiDDI backend serves ([ADR 0010](../../adr/0010-backend-serves-the-no-js-diary.md)); a study with no `backend_url` has no such link and no no-JS diary. The backend's page is a single form for one day. Chunk anchors (8 blocks of 3 hours) and per-card skip links (10 minutes, 1 hour) move within the day. Choosing a different day is done by the study's own link or deployment, not by the form.

With a day restriction other than `any` there is no form: a plain form cannot enforce it, so the page has no link, as for `generateHtmlFallback: false` (an empty `<el-dynamic-timeline>`).

## Enhanced behaviour with JavaScript

- Store: `SWITCH_DATE` and `SWITCH_DIMENSION`. Diaries are kept per date, each with a status, so moving away never discards entries.
- Unsaved panel edits prompt to save or discard before the day changes.
- Day buttons move one day per activation (no press-and-hold repeat), to avoid overshooting.
- Day state (not started, in progress, complete) is read out with the date control and shown beside each day in the date dialog; it is not drawn in the top bar.
- Swiping horizontally between days is **not** offered on narrow screens, because horizontal swipe is used to switch Dimension.
- Selected Dimension and zoom are kept across day changes.

## Accessibility

- The "change" link is `--color-primary-on-dark` (at least 4.5:1 on the black bar) and underlined. Day controls are real buttons with names ("Previous day, Saturday 7 November"); disabled states have a text reason.
- Changing day announces "Showing Sunday 8 November, 3 of 6 timelines started" (or "..., diary complete") through a polite live region, however the day was changed. **Focus is not moved** by the day buttons: it stays on the one pressed, so Previous or Next can be pressed again without finding them each time. (An earlier version of this flow moved focus to a day heading; with repeated stepping that ejects the keyboard user from the control on every press.) After the date dialog, focus returns to the date button.
- The date dialog is a native `<dialog>` with Escape to close and focus return to the date button.
- Desktop: the Dimension row labels are a vertical `role="tablist"` named "Dimensions"; the current Dimension's `tab` is `aria-selected` and the one Tab stop; Down/Up move and select (wrapping), Home/End go to the ends. Narrow screens: the Dimension picker is a native `<select>` named "Dimension", which already exposes its role and value and the arrow keys; it keeps keyboard focus as the Dimension changes (a tab list would not fit six names on a phone).
- Day restriction notices (deadline, deletion warning, finished / nothing-to-fill messages) are in a polite live region (`role="status"`), never take focus, and state the deadline as a full date and time, never by colour or position alone. The warning shown before completing a day that discards others is a labelled dialog, not a blocking `alert()`: focus goes to its safe choice (cancel) and returns to the control that opened it.
- Zoom buttons announce the new level ("Zoom 125%"; at the limits, "the closest view" / "the whole day is showing"), and hand focus to the other button when the one pressed disables itself at a limit.

## Acceptance criteria

- [ ] Previous, Next and the date picker all switch Diary day and keep entered data.
- [ ] Future days cannot be reached by any control (except a fixed day of a `fixed` study, which is listed but opens only on its day).
- [ ] The date picker lists each known day with its status, and respects the 04:00 day boundary.
- [ ] Text in the top bar is at least 16px (dropdown, menu links) or 11px (date, "change"); the small layout works from 360px wide with no second row.
- [ ] Unsaved edits are never lost silently by navigating.
- [ ] Dimension switching works by swipe, picker and keyboard on narrow screens, and by row label on desktop.
- [ ] Zoom keeps the visible centre of the axis.
- [ ] Every day change is announced; focus stays on the button used, and returns to the date button after the date dialog.
- [ ] Without JavaScript, chunk anchors and skip links move through the whole day.
- [ ] With no `day_restriction`, or `mode: any`, nothing in this flow changes.
- [ ] With a restriction, the date dialog, Previous / Next and any typed or scripted date allow only permitted days; Previous / Next say why they are disabled.
- [ ] `fixed`: exactly the two configured days are permitted, in any order, with no window and no deletion.
- [ ] `weekday_weekend`: only today, yesterday and the day before are permitted, never a day after the cut-off date, with 03:59 and 04:00 on the boundary behaving as the day before and the day after.
- [ ] `weekday_weekend`: completing a weekday permits only weekend days and vice versa; with both complete nothing is permitted and the Respondent is told they have finished.
- [ ] `weekday_weekend`: a completed day can be opened and read but no Entry on it can be created, changed, moved or deleted, by pointer or keyboard; the controls that would do so are absent or disabled with a text reason.
- [ ] Completing a day that would discard other in-progress days of its kind names them first and can be cancelled without changing anything.
- [ ] An incomplete day past its deadline is removed from this device on the next open (and while open), a completed day never is, and the server copy is left alone.
- [ ] The deadline is shown when the first Entry of a day is saved, as one line above the timelines for each started day that dismissing the notice cannot remove, in the date dialog and with the date for screen readers; any day about to be deleted is named with its deadline when the diary opens; none of these move focus or interrupt entry.
- [ ] When no day is permitted, the page says why, with one message per case, above the timelines and in the date dialog, announced once; completed days can still be opened, and a day the study does not allow cannot be changed.
- [ ] Under `fixed` and `weekday_weekend` the date dialog opens once each time the diary opens, after login, the questionnaire gate and onboarding, for new and returning Respondents alike, with the line "Choose the day you are filling in".
- [ ] It does not open again in the same page load (closing it, choosing a day, reopening onboarding), does not open under `any` or with no restriction, and Escape closes it without forcing a choice.
- [ ] With a restriction other than `any`, no no-JavaScript form is generated.
