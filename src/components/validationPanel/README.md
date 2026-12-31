# Validation panel (`el-validation-panel`)

[← Back to root README](../../../README.md)

---

## What it does

A panel that slides in from the right-hand side (the Navbar's off-screen menu, mirrored) and lists the study's active Validation rules for the viewed day's Diary. Each rule shows a tick (passed) or a cross (failed), with visually hidden "passed" / "failed" text, and a failed rule says what is wrong. A **soft** rule is marked "(advice)". Terminology follows [CONTEXT.md](../../../CONTEXT.md).

The results come from `validateDiary()` ([src/validation](../../validation/README.md)) and are redrawn while the panel is open, whenever the Diary changes. Only rules that are `soft` or `hard` in `GLOBALS.DATA.validation` are listed; with none, the panel says no checks are set for this study.

## Diary complete

At the bottom is the "Diary complete" button. It is shown only when the study has somewhere to submit to: `general.submit_completed_diary_url`, or, with server accounts on, always (the ELiDDI backend; see [src/submission](../../submission/README.md)). The rules above work either way. If the login has run out, the message says to log in again and press the button again; the Diary is untouched.

- It is **disabled** while a **hard** check fails, and the panel says why (the button's `aria-describedby`). A failing soft check does not disable it.
- Clicking it with every check passing calls `submitDiary()` ([src/submission](../../submission/README.md)) for the viewed day.
- Clicking it with soft checks failing first opens a confirm dialog (an `<el-dialog>` inside the panel) that lists each failed soft check and asks "Are you sure?". "Submit anyway" calls `submitDiary()`; "Go back", or Escape, closes it and sends nothing. Escape in that dialog does not also close the panel.
- While the request is out the button is disabled and says "Sending…", so it cannot be sent twice.
- **Success:** the Diary is marked complete (`SET_COMPLETE` for the date that was sent), the panel says "This Diary has been submitted", and then `chooseDestination` (`src/submission/redirect.js`, ADR 0013) decides where the Respondent goes: `general.redirect_after_day` absent keeps the old behaviour (`general.primary_redirect_url` as it is, or nothing when empty); `url` adds `return=<diary address>`; `questionnaire` goes to the questionnaire app with the token in the fragment; `thank_you_page` shows the [thank-you view](../thankYou/README.md) (`uipanel` `'thank-you'`), which also closes this panel.primary_redirect_url` if the study sets one. Editing the Diary afterwards puts it back in progress (see the [store README](../../store/README.md)), and the message goes.
- **Failure:** the panel says what went wrong (different wording for a network failure and for an HTTP error status) and the Diary stays in progress; pressing the button again retries. Nothing is lost.

## Custom element

`<el-validation-panel>` — no attributes or props. [DynamicTimelineUI](../dynamicTimelineUI/README.md) mounts one.

## Opening and closing

Through the store's `uipanel` (value `'validation'`), so opening any other panel closes this one. The [submission status button](../submissionStatus/README.md) toggles it; Escape, the close button and a click outside the panel also close it (a click on the submission status button is not "outside"). It also closes when the onboarding dialog is shown.

## Accessibility

- A `<section>` labelled by its heading (`aria-labelledby`).
- Focus moves to the panel on open and back to the submission status button on close.
- While closed the panel is `inert`, so it is out of the tab order.
- Pass and fail are shown by icon and hidden text, not colour alone.
- Rule messages can contain Activity names typed by the Respondent, so they are escaped.

## Store interaction

Reads `uipanel`, `onboarding`, `currentDate` and `diaries`; dispatches `HIDE_PANEL`. Dispatches `SET_COMPLETE` after a successful submission.

## Tests

`validationPanel.test.js`.

---

[← Back to root README](../../../README.md)
