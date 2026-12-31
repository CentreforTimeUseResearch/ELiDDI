# ELiDDI

The time-use diary domain: Respondents record Entries against fixed Dimensions (Primary activity, Location, Who, etc.) for each Diary they fill in.

## Structure

**Diary**:
A Respondent's complete record for one calendar day: every Timeline (one per Dimension) together with its Diary status. Identified by its date; a Respondent accumulates one Diary per day they record.

**Diary status**:
Whether a Diary is still in progress or has been completed. A Diary is completed by a successful submission, and returns to in progress when one of its Entries is changed. Under a `weekday_weekend` Day restriction a completed Diary is view-only instead: it can be looked at but not changed, so it never returns to in progress.

**Dimension**:
One of the fixed axes a Respondent records for every span of time in the day — Primary activity, Secondary activity, Location, Who, Device, Enjoyment, in that order. Each Dimension has a Mode and its own Category → Activity hierarchy.
_Avoid_: Column

**Timeline**:
One Respondent's filled-in record of Entries for a single Dimension, within one Diary — e.g. "the Location timeline" is everywhere they've recorded where they were, across the whole day.

**Primary activity mirror**:
A read-only reference view of the Respondent's Primary activity Timeline, displayed alongside every other Dimension's Timeline so they can see what they logged for Primary activity while recording other Dimensions. Not independently editable — Entries can only be changed on the Primary activity Timeline itself.
_Avoid_: Shadow (the internal code name for this — fine in implementation, but keep "mirror" as the domain-facing term)

**Respondent**:
The person filling in the diary. Every other term here is defined from their point of view — they're the implicit actor behind every Entry.

## Day restriction

Optional, per study (`general.day_restriction`). Limits which Diary days a Respondent may fill in. Without it, any day up to today may be filled in. Behaviour: [navigate flow](docs/design/flows/navigate.md#day-restriction-study-setting).

**Day restriction**:
A study setting that limits which days a Respondent can record: `any` (no limit), `fixed` (two days chosen by the researcher) or `weekday_weekend` (one weekday and one weekend day, each within a window).

**Permitted day**:
A Diary day the Respondent may open and fill in under the study's Day restriction right now. Which days are permitted changes with the date and with which Diaries are complete.

**Window**:
Under `weekday_weekend`, the days a Respondent may still fill in: today, yesterday and the day before (`window_hours`, default 48).

**Deadline**:
The moment a Diary day leaves the Window: the start of Diary day D+3, i.e. 04:00 with the default Day boundary. An incomplete Diary past its Deadline is expired.

**Cut-off date**:
The latest Diary day a study allows to be filled in. Set per study; the Window still applies to it.

**Expired day**:
An incomplete Diary past its Deadline. It is removed from the Respondent's device; any server copy is kept. A completed Diary never expires.

## Server accounts

Optional, per study (`general.server_accounts`; see [ADR 0007](docs/adr/0007-server-sync-model.md)). Without it a Respondent's Diary lives only in their browser.

**Server accounts**:
A study setting under which Respondents log in to an ELiDDI backend, so one Respondent's Diaries follow them between devices. Nothing else about the diary changes.
_Avoid_: "user accounts", "profile" (a Respondent has no profile, only a login code and a Diary)

**Login code**:
The secret a Respondent types to log in, issued by the study (not chosen by them). It identifies them to the backend; the page only ever keeps the non-secret Respondent id derived from it.
_Avoid_: password, username

**Login**:
One Respondent's signed-in sitting on one device, ended by logging out or by running out. Distinct from the login _code_, which is what starts one; a Respondent can be logged in on several devices at once.

**Sync**:
Keeping a Respondent's Diaries on this device and on the backend the same, in the background. The diary never waits for it: every change is saved on the device first and sent to the backend a moment later.

**Local copy**:
What this device holds of a Respondent's Diaries while accounts are on, kept per Respondent so one person never sees another's. Removed at logout once everything has been sent.

**Backup**:
The version of a Diary that another device's newer version replaced during a merge. Kept on the device, never shown, and never deleted automatically.

## Recording a span of time

**Entry**:
One recorded span of time within a Timeline: a Start time, an End time, and the Activity selected for that Dimension during that span. The actual data a Respondent produces — as distinct from an Activity, which is just the menu of things they could have chosen. An Entry lasts at least 10 minutes (one time slot), however it's entered: typed in the details panel or resized by dragging.

**Start time**:
The clock time at which an Entry begins, measured as an offset from the Day boundary.

**End time**:
The clock time at which an Entry stops, measured as an offset from the Day boundary.

**Duration**:
The length of an Entry, derived by subtracting its Start time from its End time — not stored independently, always computed from the two.

**Day boundary**:
The clock time at which a diary day is considered to start and end. A diary day doesn't run midnight-to-midnight — it runs day-boundary-to-day-boundary, so every Start time / End time / Duration is measured from this boundary, not from midnight. See ADR-0001.

## Activity data

**Activity**:
A single thing a Respondent can record against a Dimension for a span of time (e.g. "sleeping", "washing, dressing"). An Activity is a _choice_, not a record of it happening — the record is an Entry.

**Category**:
A named grouping of Activities within one Dimension (e.g. "Personal" grouping "sleeping", "resting", "washing, dressing"). Purely organisational — it isn't itself selectable or recorded.

**Child item**:
A sub-Activity nested inside an Activity, for cases where an Activity needs finer-grained options. Selecting a child item is still selecting an Activity — the parent/child relationship organises choices, it isn't a separate domain concept.

**Mode**:
A per-Dimension setting controlling whether a Respondent may select exactly one Activity for that Dimension in a given span of time (single-choice), or several at once (multiple-choice).

## Submitting a Diary

**Validation rule**:
A check a Diary must pass before the Respondent can submit it — for example "no gaps in Primary activity". What counts as a valid Diary depends on what the researcher is studying, so each study chooses which rules apply and how strictly.

**Hard check**:
A Validation rule that stops the Respondent submitting their Diary until it passes.

**Diary days**:
How many days a study collects from each Respondent (`general.diary_days`, default 2). A count only: it does not change which days are permitted. Behaviour: [submit-redirect flow](docs/design/flows/submit-redirect.md).

**Completed days**:
The number of different Diaries whose Diary status is complete, shown as "n of N days" (never more than the Diary days).

**Post-submit destination**:
Where a Respondent goes after each submitted day (`general.redirect_after_day`): the Thank-you view, an external address (given the diary's address to return to) or the study's questionnaire app (given the login token as at the questionnaire gate).

**Thank-you view**:
The diary's own screen shown once, straight after a submission, with the Completed days and a way back to the diary while days remain. Not a separate page.

**Soft check**:
A Validation rule that, when it fails, asks the Respondent "are you sure?" but still lets them submit.
