# What happens after a Respondent submits a day

**Status:** draft, for review. Design for #528. Nothing here is built yet.

## Why

A Respondent who submits a Diary is sent to `general.primary_redirect_url`, always, with nothing added. That fits a one-day study. It does not fit what researchers now ask for (#528):

- A **5-day** study wants a simple thank-you after each day that says how many days are done and leads back to the diary while days remain.
- A **2-day** study wants each submitted day to hand the Respondent to a post-survey, sometimes the study's own questionnaire app (the one used before the diary), which decides what they see and sends them back.

Today a `weekday_weekend` Respondent is sent away after their first day with no way back (the item parked in #399). The repository's default `pages/thank-you.html` did not exist; the e2e suite stubbed it (replaced by the built-in view in #548). ELiDDI has no router and no second page ([0009](0009-multi-page-site-and-no-js-backend.md) planned a "next page of the flow" and it was never built).

## Decision 1: the number of days is a count, nothing more

A new optional `general.diary_days`, a whole number of at least 1, absent meaning 2. It is the "N" in "n of N days" and nothing else: it does not change which days are permitted, and nothing refuses a surplus day (the count is capped at N when shown).

`day_restriction` stays as it is. Its `fixed` and `weekday_weekend` modes are written for exactly two days (two fixed dates; one weekday and one weekend day), so the schema rejects any `diary_days` other than 2 alongside them. A 5-day study uses `any`. Generalising the restriction to N days is a larger change (the lock, the discard dialog, the deadlines) and is not decided here.

## Decision 2: one setting names where the Respondent goes

A new optional `general.redirect_after_day`:

| Value            | After each submitted day                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------- |
| absent           | Exactly today: `primary_redirect_url` as it is, or the "submitted" message when it is empty. |
| `thank_you_page` | The diary's own thank-you view (Decision 3).                                                 |
| `url`            | `primary_redirect_url` with `return=<diary address>` added (Decision 4).                     |
| `questionnaire`  | The study's questionnaire app, with the token handed over as at the gate (Decision 5).       |

`primary_redirect_url` stays required in the schema and is kept as it is: removing the requirement would break every config already written, and a study that uses `thank_you_page` simply leaves it unused. Absence meaning "as today" means no study changes until its researcher chooses.

It applies to every successful submission, including a day submitted again after an edit. A failed submission never redirects.

## Decision 3: the thank-you view is part of the diary, not a page

The built-in thank-you is a view the existing JavaScript layer shows, from the store and the message catalogue ([0008](0008-ui-strings-from-a-message-catalogue.md)), and not a new HTML file. A separate page would copy the store's reading and the catalogue, could not see a Respondent's server-held Diaries when accounts are on, and would have to be built, hosted and kept in step with the diary's URL.

The view shows "n of N days" and a button back to the diary while days remain. It is shown once, straight after the submission; opening or reloading the page later shows the diary (as coming back from today's redirect does). So it holds no state of its own beyond the moment.

The no-JS diary is not touched: it is served by the backend ([0010](0010-backend-serves-the-no-js-diary.md)), still ends at `primary_redirect_url`, and does not count days. A study with a day restriction or accounts has no no-JS diary.

## Decision 4: an external address gets the way back, never the token

For `url` the diary adds one query parameter, `return`, the diary's own address (no query, no fragment). The target decides what to do with it. The token is not sent: [0006](0006-diary-submission-payload.md) keeps the token for `backend_url`, and `primary_redirect_url` is an address a researcher typed.

## Decision 5: the questionnaire app is the one place besides the backend that gets the token

For `questionnaire` the diary goes to `<questionnaire url>#token=<login token>`, the same link, built by the same code, as the gate ([0012](0012-questionnaire-is-a-separate-app-sharing-the-backend.md), Decision 3): in the fragment, so no server sees it, and the questionnaire removes it from the address bar. The token is therefore sent to exactly two places: `backend_url` and `general.questionnaire.url`.

The fragment also names the post-day questionnaire, `form=after_day`, and three more values ride in it, all optional and ignorable: `return` (the diary address), `done` and `of`. They let a post-day questionnaire know which day it is and where to send the Respondent back. A questionnaire that ignores them behaves as at the gate.

The setting needs `general.questionnaire.url`, which already needs `server_accounts` and `backend_url`; the schema rejects it otherwise. If the login has ended when the redirect would happen, the diary shows the thank-you view rather than leaving with nothing.

## Consequences

- No study changes until it sets one of the new keys. The two new keys are optional and have no effect together with the existing ones, except the schema rule on `diary_days` with a day restriction.
- The repository's own `config.json` now says `"redirect_after_day": "thank_you_page"` with an empty `primary_redirect_url` (#548), so the sample study shows the built-in view. It used to point at `pages/thank-you.html`, a page that never existed, which the e2e suite stubbed. A study that predates the setting, with a `primary_redirect_url` and no `redirect_after_day`, still goes to that address as before.
- **Post-day questionnaire (resolved):** the backend keeps one questionnaire record per Respondent, study and form (ELiDDI_backend#57, optional `?form=`), and `GET /progress` reads only the main one. The redirect sends `form=after_day`; the questionnaire app passes it on every call (ELiDDI_questionnaire#9). A post-day record, in whatever state, therefore never blocks the gate on return. What the post-day questionnaire asks is study content and is not decided here.
- The backend's registration status treats a Respondent as `submitted` after any one complete day, and stays that way: its status call carries only the `experimentID`, so it cannot read the study's `diary_days`. It already returns `submittedDays`, and the registration system, which decides what "finished" means ([0011](0011-registration-hands-login-codes-to-the-backend.md)), compares that with the study's `diary_days`. The backend's API notes say so (ELiDDI_backend#55).
- One post-day record per Respondent is what `form=after_day` gives; one per day, each with its own state, remains **not decided here**.

## Work

1. This ADR, the flow ([submit-redirect](../design/flows/submit-redirect.md)), the glossary and the schema notes (#529).
2. The schema and its readers: `diary_days`, `redirect_after_day`, the rules (#530).
3. A selector for completed days (#531).
4. The choice of destination after a submission (#532).
5. The thank-you view (#533).
6. The end-to-end specs (#534).
7. Deployer: the two fields (ELiDDI_deployer#27). Backend: a note in its registration API docs that `submittedDays` is compared with `diary_days` (ELiDDI_backend#55); no backend code change.
