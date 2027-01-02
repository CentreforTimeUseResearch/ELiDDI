# ELiDDI Submit Redirect Test Plan

## Application Overview

Source of truth: `docs/design/flows/submit-redirect.md` (acceptance criteria) and ADR 0013. Epic #528. Each scenario maps to a criterion; the specs are written in #534 (`e2e/submit-redirect/` and `e2e/navigate/restricted/thank-you.spec.ts`).

Starting state unless noted: onboarding done (`openStudy`), a day's Diary seeded as valid so "Diary complete" can be pressed (as `e2e/navigate/restricted/complete.spec.ts` does), submission stubbed with `stubSubmission` (`e2e/dialogs/helpers.ts`), clock fixed.

### Harness decisions

1. **No dev server of its own, and no new flags.** `openStudy(page, general, clockAt)` (`e2e/submit-redirect/helpers.ts`) merges the study settings under test (`diary_days`, `redirect_after_day`, `primary_redirect_url`) into `GLOBALS.DATA.general` as the page reads it, as `e2e/onboarding/variants.spec.ts` does for study text. The five-day and `url` specs run on the default server; the `weekday_weekend` spec runs on the existing one (port 5197).
2. **`config/config.json` was not switched to `thank_you_page` in #534** (ADR 0013 had said it would be): that would have changed what every spec that submits sees. #548 switched it and moved those specs (`confirm.spec.ts`, `restricted/complete.spec.ts`) from waiting for the stubbed `pages/thank-you.html` to waiting for the thank-you view. The absent setting is covered by a `url.spec.ts` spec (`openStudy` removes a key given as `null`) and by `redirect.test.js`.
3. External destinations are never followed to a real site: `page.route` fulfils the survey address with an empty page and the spec reads the URL the page ended up at.
4. **The `questionnaire` destination has a small e2e spec (#560), `e2e/submit-redirect/questionnaire.spec.ts`.** It runs on the default server with `server_accounts`, `backend_url` and `questionnaire.url` merged into the config by `openStudy`, the login put in session storage, the Respondent's copy seeded under `state.<respondentId>`, and the backend and the questionnaire app stubbed with `page.route` (`/progress`, `/state`, `/submit`). Nothing leaves the machine. The other cases (no login left falls back to the thank-you view, the extras' encoding) stay in `redirect.test.js` and the `validationPanel` tests, and the whole chain against a real backend stays the manual script `docs/server-accounts-test.md`.
5. Each spec is mutation-checked (break the line, see it fail, restore), as in the other flows.

## Test Scenarios

### 1. Absent settings (no change)

#### 1.1. `primary_redirect_url` only: redirect as before

- A study with neither key submits a day; the browser goes to `primary_redirect_url` with no parameters. With an empty `primary_redirect_url` the panel says the Diary was submitted. (Unit: `redirect.test.js` in #532; e2e: `url.spec.ts`, "with no setting", since #548; before that the restricted specs covered it.)

### 2. `thank_you_page` (5-day server)

#### 2.1. Each day: "n of N", the way back, and the last day

- After day 1: the thank-you view names "1 of 5", says "4 days left", has Back to the diary. After the 5th: "all 5 days", no button.
- Singular and plural: "1 day left" and "1 of 5 days".

#### 2.2. Back to the diary, and a reload

- Back returns to the diary at the submitted day with no navigation (`page.url()` unchanged, nothing reloaded). Reloading the view shows the diary.

#### 2.3. Counting

- A day submitted again after an edit is not counted twice. More completed days than `diary_days` show "5 of 5".

#### 2.4. A failed submission

- A stubbed 500: no thank-you view, the error is shown, the Diary stays in progress.

#### 2.5. Accessibility and phone

- Heading takes focus; Back is a button with a 44px target; focus returns to the day button. Phone project: the view fits the screen with the button reachable.

### 3. `url`

#### 3.1. `return` is added, the token is not

- The page navigates to `primary_redirect_url` plus `return=<diary address, encoded>`; no token in the URL; an existing query string is kept.

### 4. `questionnaire` (`questionnaire.spec.ts`, harness decision 4)

#### 4.1. The token and the post-day form travel in the fragment only

- The page navigates to `questionnaire.url#token=…&form=after_day&return=…&done=n&of=N`; the query is empty, and the day was sent to the backend with the token first. Mutations: drop `form`, or move the token into the query: the spec fails (both checked).
- The before-diary gate's **Start the questionnaire** goes to `#token=…` with no `form`, so it is the main questionnaire (the backend's `/progress` reads only that one, ADR 0013). Mutation: name the form there, the spec fails.

#### 4.2. Login ended

- With no token the thank-you view shows instead. (Unit only: in the browser a login that has ended puts the login dialog up, so this needs the login to end during the submit, which the e2e does not do.)

### 5. `weekday_weekend` (port 5197, the clock on Saturday 2026-06-20 12:00)

#### 5.1. Both days: no more redirect after the first only

- After the weekday: "1 of 2" and the way back; after the weekend day: "all 2 days". Replaces the parked item in #399. The discard dialog specs stay as they are.

### 6. Schema (unit, #530)

#### 6.1. Rules

- `diary_days` other than 2 with `fixed` or `weekday_weekend` is invalid; 5 with `any` or no restriction is valid. `questionnaire` without `questionnaire.url` is invalid; `url` without `primary_redirect_url` is invalid.

## Not covered

- The no-JS diary (unchanged; ADR 0010).
- What an external app or the questionnaire does with `return`, `done` and `of`, and the gate's check when the Respondent returns (an open dependency in ADR 0013).
- A real redirect across origins (the browser leaving the diary is observed by the intercepted request, not by loading the target).
