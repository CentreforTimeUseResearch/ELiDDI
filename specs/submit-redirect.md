# ELiDDI Submit Redirect Test Plan

## Application Overview

Source of truth: `docs/design/flows/submit-redirect.md` (acceptance criteria) and ADR 0013. A plan only: nothing is built yet (epic #528). Each scenario maps to a criterion and to the issue that builds it. Specs are written in #534, after the thank-you view (#533).

Starting state unless noted: the `diaryPage` fixture, a day's Diary seeded as valid so "Diary complete" can be pressed (as `e2e/navigate/restricted/complete.spec.ts` does), submission stubbed with `stubSubmission` (`e2e/dialogs/helpers.ts`), clock fixed.

### Harness decisions

1. A **fourth dev server** for a 5-day study: `npm run dev:local -- --diary-days 5 --redirect-after-day thank_you_page` (new flags in `scripts/lib/devLocal.js`, #534), on its own port in `playwright.config.ts`; mobile project included, unlike the restricted server.
2. `e2e/dialogs/helpers.ts` and `e2e/navigate/restricted/complete.spec.ts` currently wait for the stubbed `**/pages/thank-you.html`; they move to the new default (the repository's `config.json` uses `thank_you_page`) in #534. The `weekday_weekend` server keeps `primary_redirect_url` through the old behaviour only where a spec is about the absent setting.
3. External destinations are never followed: `page.route` fulfils the target with an empty page and the spec reads the URL it was sent to (query and fragment), as `stubSubmission` does for the submit URL.
4. The questionnaire destination needs accounts: a stubbed backend (`page.route` on `backend_url`) with a login token seeded in session storage, as the questionnaire-gate manual test does; `--with-server` is not used in CI.
5. Each spec is mutation-checked (break the line, see it fail, restore), as in the other flows.

## Test Scenarios

### 1. Absent settings (no change)

#### 1.1. `primary_redirect_url` only: redirect as before

- A study with neither key submits a day; the browser goes to `primary_redirect_url` with no parameters. With an empty `primary_redirect_url` the panel says the Diary was submitted. (Unit: `redirect.test.js` in #532; e2e: the existing restricted specs keep passing.)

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

### 4. `questionnaire`

#### 4.1. The token travels in the fragment only

- The page navigates to `questionnaire.url#token=…&return=…&done=n&of=N`; the query holds no token. Mutation: move the token into the query, see the spec fail.

#### 4.2. Login ended

- With no token the thank-you view shows instead.

### 5. `weekday_weekend` (port 5197, the clock on Wednesday 2026-06-17 12:00)

#### 5.1. Both days: no more redirect after the first only

- After the weekday: "1 of 2" and the way back; after the weekend day: "all 2 days". Replaces the parked item in #399. The discard dialog specs stay as they are.

### 6. Schema (unit, #530)

#### 6.1. Rules

- `diary_days` other than 2 with `fixed` or `weekday_weekend` is invalid; 5 with `any` or no restriction is valid. `questionnaire` without `questionnaire.url` is invalid; `url` without `primary_redirect_url` is invalid.

## Not covered

- The no-JS diary (unchanged; ADR 0010).
- What an external app or the questionnaire does with `return`, `done` and `of`, and the gate's check when the Respondent returns (an open dependency in ADR 0013).
- A real redirect across origins (the browser leaving the diary is observed by the intercepted request, not by loading the target).
