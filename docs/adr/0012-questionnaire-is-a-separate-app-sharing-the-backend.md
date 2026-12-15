# The questionnaire is a separate app that shares the backend

**Status:** draft, for review. Design for #350. Nothing here is built yet.

## Why

Elena's study, mumtime, has a questionnaire to complete before the diary. Her prototype (`questionnaire.html`) is one static page: a participant-ID gate, then 7 sections shown one at a time, about 100 fields and 42 numbered questions. It has a lot of custom behaviour: follow-up questions that appear and clear themselves, options that exclude each other, a child-age pair repeated per child, two 6-row rating matrices, a 0 to 10 button scale, per-provider follow-ups in the care section, and one screen-out ("never had a paid job"). It has no back end: the ID gate compares against one hard-coded value and submit only shows a message.

[ADR 0010](0010-backend-serves-the-no-js-diary.md) left everything about questions to a later ADR, and the earlier idea of questionnaire pages as steps inside the diary was dropped with [0009](0009-multi-page-site-and-no-js-backend.md). A config-driven form in the diary would have to express all of the above, which makes it a form engine, a project larger than the diary's own page flow. So the questionnaire is its own front-end application. [ADR 0011](0011-registration-hands-login-codes-to-the-backend.md) gives every Respondent one login code and one `respondentId`, and Elena's own welcome text already says that ID is what links the questionnaire and the diary. This ADR uses that.

The rule from 0011 still holds: **ELiDDI never learns anything about the person.** Some answers are sensitive (see [Consequences](#consequences)), but they are never tied to a name.

## Decision 1: a separate, static, hand-written app

A new repository, `ELiDDI_questionnaire`, holding static HTML, CSS and JS ported from Elena's prototype. It is not generated from config and not a general form engine: the study's questionnaire is code, owned like the prototype. Reuse by a second study is later work, if one wants it.

- No runtime dependencies, in the spirit of the main project. Bootstrap, which the prototype loads from a CDN, is vendored.
- The conditional logic is tested (what shows, what clears, what excludes what, what blocks).
- English only in v1. Translations are later work; the words are kept apart from the logic only as far as is cheap.
- Elena's prototype is the source of truth for wording, order and rules. Changes after the port go through her.
- Hosted on GitHub Pages under the CentreforTimeUseResearch organisation, like the diary, with Elena as a collaborator on the repository. Its origin is added to the backend's `ELIDDI_CORS_ORIGINS`.

## Decision 2: the diary is the single entry point

The email carries one link and one code, as in 0011. After login (and when a saved login is restored on page load) the diary asks the backend `GET /progress` and shows a **blocking dialog**, like the login dialog, with the diary not drawn behind it:

| State         | The Respondent sees                                                                |
| ------------- | ---------------------------------------------------------------------------------- |
| `not started` | "Please complete the questionnaire first", with a button that opens it             |
| `in progress` | The same dialog with "Continue the questionnaire"; it resumes at the saved section |
| `submitted`   | Nothing: the diary opens as it does now                                            |
| `ineligible`  | A thank-you message and no diary                                                   |

If the backend cannot be reached, the diary stays blocked with an error and a Try again button. Letting a Respondent past the questionnaire because of a network fault would quietly damage the study's data. The check runs before the diary's sync, and the Respondent's saved diary is untouched while they complete the questionnaire.

The alternative, questionnaire first (as the prototype assumes: a "Continue to Time Diary" link at the end), would need a second login screen and a second entry link, and returning Respondents would land in a different place depending on how far they had got.

## Decision 3: the login token is handed over in the URL fragment

The two apps are on different origins and the diary keeps its login in the tab's session storage, which the questionnaire cannot read. The diary opens `<questionnaire url>#token=<token>` in the **same tab**. The questionnaire reads the token, immediately removes it from the address bar and history (`history.replaceState`), and keeps it in its own session storage. The fragment is never sent to a server.

- It is the normal login token, so the questionnaire needs no login screen and the backend needs no new login endpoint. A visitor who arrives with no token (a bookmark, say) sees a short page asking them to open it from their diary link.
- When the questionnaire finishes it returns to the diary in the same tab, where the diary's session is still present, so there is no second login. If the session has gone, the diary's ordinary login shows.
- Rejected: typing the code a second time (a worse experience, and a second place to mistype); a single-use ticket exchanged for a token (stronger, but an extra endpoint and table that a participant who is already logged in does not warrant).

## Decision 4: the backend keeps one questionnaire record per Respondent and study

The backend stores a questionnaire as answers it does not interpret. It knows nothing about the questions, so a wording change never needs a backend release. A record has a `state` (`not started`, `in progress`, `submitted` or `ineligible`), the current `section`, the `answers` (a JSON object, size-capped), and times.

All calls need a login token and act on the Respondent's own record; a Respondent with a study may use only that study, and one without may use any, as for login in 0011.

- `GET /questionnaire/<experimentID>`: the saved state, section and answers.
- `PUT /questionnaire/<experimentID>`: save a draft. The questionnaire does this at every Continue, so a closed tab or a phone call does not lose a participant's work. A save replaces the whole stored answers, last write wins, with no revision number: a questionnaire is filled in once, in order, normally on one device, unlike the diary.
- `POST /questionnaire/<experimentID>/submit`: final. Repeating it does no harm. After it, a save is refused with `409`: a submitted questionnaire cannot be edited.
- `GET /progress?experimentID=…`: the small state the diary reads in Decision 2.

The backend does no check of required questions. The questionnaire validates, as the prototype already does section by section.

## Decision 5: progress is small, and the backend does not know the study

The backend only records the state in Decision 4. Whether a study expects a questionnaire is not its business: the diary's own config says so (Decision 7), and the diary decides whether to ask. This keeps the backend ignorant of how many questions or sections there are and of which studies have a questionnaire. It also means a generic "task list" per study is not built; if a second kind of task appears, that is a later decision.

## Decision 6: eligibility is recorded, and the registration side decides what follows

In the prototype, a Respondent who is not in paid work and has never had a paid job sees "you are not eligible" and cannot continue. They have already been registered and emailed a code, and nothing is recorded. Here the questionnaire saves the answers so far and sets the state `ineligible`. The diary then shows a thank-you and does not open (Decision 2).

The registration API's status call (0011, Decision 4) also reports the questionnaire state, `ineligible` included, so Elena's system can decide what next: revoke, erase or nothing. That depends on the study's consent terms, not on ELiDDI. The rule itself lives in the questionnaire; the backend only stores the state it is told.

## Decision 7: the study's config names the questionnaire

A new optional `general.questionnaire` object with one setting, `url`, the questionnaire's address. A study that sets it must also set `server_accounts: true` and `backend_url`; the schema enforces it, like the other accounts rules. The questionnaire is always required in v1; a `required: false` option is later work. The `experimentID` is the same for both apps.

Because it needs accounts, the no-JS link is already hidden for such a study ([0010](0010-backend-serves-the-no-js-diary.md)), so the backend's no-JS diary never has to know about questionnaires. The deployer gets a plain URL field beside the accounts options, in its planned UI sprint; until then the config is edited by hand.

## Decision 8: export, erase and revoke

The export (the command and `GET /admin/export`) gains a `questionnaires` list, one entry per Respondent: `respondentId`, `experimentID`, `state`, `submittedAt` and `answers`. It follows the same `--experiment` filter and includes every state, so a researcher sees drafts and `ineligible` Respondents and filters on `state` themselves. It joins to the diary rows and to the registration system's records through `respondentId`, which the registration results return.

Erase (0011) removes the questionnaire with the rest of the Respondent's data and counts it in the numbers it returns. Revoke keeps it, like the diary data.

## Consequences

- A new repository to deploy, test and keep in step with Elena's wording. The conditional logic is the largest piece of work in the plan.
- The backend gains a table, four endpoints, an export section and a status field, with no knowledge of the questions.
- The diary gains a gate that runs only when `general.questionnaire` is set; nothing changes for other studies.
- The questionnaire asks about health (chronic conditions), nationality, housing and finances. It would get the same protection as the diary: the database, its backups, the export password and erase. There is no extra encryption in v1. CTUR or the study's ethics approval may require more, and **that must be checked before the first real participant**.
- The token in the URL fragment is visible to scripts on the questionnaire page, which is why that page loads no third-party scripts.
- **Not decided here**: a second questionnaire (before or after the diary, or per day), a `required: false` setting, translations, and a generic task list.

## To confirm with Elena and CTUR before the issues are filed

1. Her prototype is the source of truth for wording, order and rules; changes after the port go through her.
2. "Never had a paid job" is the only screen-out in v1, and what follows it (revoke, erase or nothing) is decided on her side.
3. A submitted questionnaire cannot be edited.
4. The protection of sensitive answers above is enough, or what more is required.
5. The questionnaire repository is hosted under the organisation, with Elena as a collaborator.

## Work

1. This ADR.
2. Backend: the migration (the `questionnaires` table, cascading on erase) and the four endpoints.
3. ELiDDI: the config schema and `general.questionnaire`.
4. Questionnaire repository: scaffold and port the prototype, with the conditional logic tested.
5. ELiDDI: the progress gate and the token handover. Questionnaire: connect to the backend (token from the fragment, resume, drafts, submit, `ineligible`).
6. Backend: the export section, and the questionnaire state in the registration status call and in erase's counts.
7. ELiDDI: the flow docs and the manual test script. Questionnaire: deploy, and test it end to end with the diary.
8. Deployer: the URL field, in its UI sprint.
