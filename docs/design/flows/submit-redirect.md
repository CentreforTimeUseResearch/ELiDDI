# Flow: After a submitted day

What happens once a Respondent has successfully submitted a Diary ("Diary complete", see [navigate](navigate.md) for the day rules). Two optional study settings shape it (epic #528; decision record in [ADR 0013](../../adr/0013-redirect-after-a-submitted-day.md)):

- `general.diary_days`: how many days the study collects from each Respondent. A whole number, at least 1; absent means 2.
- `general.redirect_after_day`: where the Respondent goes after each submitted day: `thank_you_page`, `url` or `questionnaire`. Absent means today's behaviour (below).

With both absent nothing in this flow changes for an existing study.

## Trigger

A submission succeeds (the day is marked complete). A failed submission changes nothing here: the Diary stays in progress, the error is shown as today, and there is no redirect.

It applies to **every** successful submission: each of a study's days, and a completed day submitted again after it was edited (under `any` and `fixed` a completed Diary stays editable; under `weekday_weekend` it is view-only, so it cannot be resubmitted).

## Counting days

- **Completed days**: the number of different Diary days whose status is complete.
- **Days shown**: completed days, but never more than `diary_days` (a study that lets a Respondent complete more days than it asked for does not show "6 of 5"). Nothing refuses a surplus day; this flow only counts.
- **Days remaining**: `diary_days` minus completed days, never below zero.

`diary_days` is a count and nothing more. It does not change which days are permitted. `day_restriction` modes `fixed` and `weekday_weekend` are always two days, so `diary_days` may only be 2 (or absent) alongside them; a 5-day study uses `any`.

## Destinations

### Absent `redirect_after_day` (today's behaviour)

If `primary_redirect_url` is set the browser goes to it, with nothing added. If it is empty the Diary panel says the Diary has been submitted and thanks the Respondent. This is the whole behaviour of every study written before this flow.

### `thank_you_page`: the built-in thank-you view

The diary shows its own **thank-you view** in place of the timelines; there is no page to host and no URL to configure.

1. **Shown**: a heading ("Thank you"), then the completed status as words: "You have completed 1 of 5 days." (explicit singular/plural forms, never "1 days").
2. **Days remain**: a second line says how many are left ("4 days left."), and a **Back to the diary** button returns to the diary, at the day that was just submitted, in the same state the Respondent left it. Nothing is reloaded.
3. **All days complete**: "You have completed all 5 days. Thank you." and no button back (there is nothing left to do). With server accounts a Log out button is available, as everywhere else.
4. The view is shown **once, straight after the submission**. Opening or reloading the page later shows the diary as usual, with its day statuses and the notices of [navigate](navigate.md); nothing here is kept between visits.

### `url`: an external address

The browser goes to `general.primary_redirect_url` with one query parameter added:

- `return=<the diary's own address>`, percent-encoded: the page address without any query or fragment. A questionnaire or survey app that wants to send the Respondent back can use it. If the configured URL already has a query string, the parameter is appended to it.
- **No login token is ever sent.** This address is whatever the researcher typed; the token goes only where [ADR 0006](../../adr/0006-diary-submission-payload.md) and [ADR 0012](../../adr/0012-questionnaire-is-a-separate-app-sharing-the-backend.md) say.

What the Respondent sees there, and how they come back, is up to that app.

### `questionnaire`: the study's own questionnaire app

Needs `general.questionnaire.url`, and therefore server accounts and a backend URL ([ADR 0012](../../adr/0012-questionnaire-is-a-separate-app-sharing-the-backend.md)). The browser goes, in the same tab, to the same address the [questionnaire gate](questionnaire-gate.md) uses, built the same way (`questionnaireLink`):

`<questionnaire url>#token=<login token>&form=after_day&return=<diary address>&done=<days shown>&of=<diary_days>`

- Everything is in the **fragment**, so none of it reaches the questionnaire's host and it is not in the page's markup; the questionnaire reads and removes it, as for the gate.
- The token is sent here and to `backend_url` only. It is the login token the Respondent already holds, handed over exactly as in the gate.
- `form=after_day` names the **post-day questionnaire**: the questionnaire app sends it to the backend as `?form=after_day`, and the backend keeps that record apart from the before-diary one (ELiDDI_backend#57, ELiDDI_questionnaire#9). The gate's link has no `form`, so it is still the main questionnaire.
- `return`, `done` and `of` are extra and optional: an app that does not read them is unaffected, and the questionnaire must ignore a parameter it does not know. They let a post-day questionnaire tell which day this is and where to send the Respondent back.
- If the login has ended (no token in the tab), the diary shows the thank-you view instead of leaving with nothing.

When the Respondent comes back, the page loads afresh, so the [questionnaire gate](questionnaire-gate.md) checks their progress as at any login. That check (`GET /progress`) reads the before-diary questionnaire only, so a post-day record, whatever its state, never blocks the gate.

## With a day restriction

Under `weekday_weekend` a Respondent used to be sent away after the first of their two days, with no way back and the other day still to do. Now it depends on the setting: the thank-you view says "1 of 2" and offers the way back, or the external app is sent `return`. After the second day, "all 2 days" completes the study; the diary's own finished message ([navigate](navigate.md), "Nothing to fill in") is what a later visit shows.

## Accessibility

- The thank-you view is a region with a heading; focus moves to the heading when it opens, and returns to the nav bar's day button when the Respondent goes back to the diary. The status is text, never colour.
- Back to the diary is a real button, at least 44px high, reachable and operable from the keyboard.
- The words are in the message catalogue (`thankYou.*`).

## Baseline behaviour without JavaScript

Not applicable to the settings above: the no-JS diary is served by the backend ([ADR 0010](../../adr/0010-backend-serves-the-no-js-diary.md)) and still ends at `primary_redirect_url`; it does not count days or show a thank-you view. A study that sets `day_restriction` or `server_accounts` has no no-JS diary anyway ([navigate](navigate.md)).

## Acceptance criteria

- [ ] With neither setting, behaviour is exactly as before: redirect to `primary_redirect_url`, or the "submitted" message when it is empty.
- [ ] `thank_you_page`: after each submission the thank-you view shows "n of N days"; with days left it offers Back to the diary, and with none left it does not.
- [ ] The count never exceeds `diary_days`, and a resubmitted day is not counted twice.
- [ ] Back to the diary shows the diary again without a reload, at the submitted day.
- [ ] Reloading shows the diary, not the thank-you view.
- [ ] `url`: the browser goes to `primary_redirect_url` with `return=<diary address, encoded>`, no token anywhere, and an existing query string is kept.
- [ ] `questionnaire`: the browser goes to `<questionnaire url>#token=…` with the token (and `form=after_day`) in the fragment only, never in the query; with the login ended the thank-you view is shown.
- [ ] A failed submission never redirects and never shows the thank-you view.
- [ ] `fixed` and `weekday_weekend` studies with `diary_days` other than 2 are rejected by the schema.
- [ ] The thank-you view's status is announced, its focus handling and keyboard operation are as above.
