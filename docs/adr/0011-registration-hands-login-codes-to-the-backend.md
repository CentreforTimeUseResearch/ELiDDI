# Registration hands login codes to the backend

**Status:** draft, for review. Design for #343. Nothing here is built yet.

## Why

The questionnaire work is for Elena's study, mumtime. Her prototype also covers sign-up and login-code generation, but CTUR, who sponsor the project, decided that **signing up and contacting Respondents is outside ELiDDI's scope**. Elena is building a separate registration system, and it has to work with ELiDDI.

With server accounts ([0007](0007-server-sync-model.md)) a Respondent logs in with a code. Today codes come from the backend's CLI or `ELIDDI_DUMMY_RESPONDENTS`, which assumes the operator already holds a list of Respondents. Here nobody does: people register one by one, or in waves, in another system.

The rule that shapes everything below: **ELiDDI never learns anything about the person.** It holds a login code (as a hash) and an opaque reference, nothing else.

## Decision 1: the registration system pushes

The registration system calls new backend endpoints as people register. The alternatives, rejected:

- **Pull**: the backend asks the registration system at every login. Every login then depends on that system being up, and the backend needs a runtime link to it.
- **Signed codes**: no storage, but a typed code gets long or weak, and a code cannot be revoked or reissued without extra machinery.
- **Manual CSV import** through the existing CLI: no new attack surface, but not real time. The CLI and `ELIDDI_DUMMY_RESPONDENTS` stay as they are, for tests and as a stopgap.

Login itself does not change, except for the study check in Decision 5.

## Decision 2: the backend generates the code

The backend returns each code **once**, in the response that registers it; only its HMAC hash is stored (as now), so it cannot be shown again. The backend already owns the alphabet (no look-alike characters), the length and the uniqueness check, so the registration system does not copy them and they cannot drift apart. The registration system emails the code and keeps no copy.

Codes are typed by the Respondent, as today. A link that carries the code is a later decision: it would put the code in browser history, server logs and referrers.

## Decision 3: registering

One call takes a **list** of registrations, up to 500, and applies it as one transaction (a single registration is a list of one). The list may be one person at a time or a wave. Each registration has:

- `reference`: required, an opaque string the registration system chooses (a random id, never a name or an email address). Unique per study. It makes retries safe and lets the registration system match a status or a deletion to a participant.
- `experimentID`: required, the study the code is for (the same value as `general.experimentID`).

The response gives each code in the same order as the references. A `reference` that is already registered is answered "already registered", with **no code**, since it cannot be recovered. A timed-out call is therefore safe to repeat; if the response was lost, Decision 4 gets a new code.

## Decision 4: what happens after registration

All by `reference`, each taking a list of up to 500:

- **Reissue**: returns a new code. The old code stops working; the Respondent's saved diary and submissions stay attached. For a lost email.
- **Revoke**: blocks login and keeps the data, for a Respondent who leaves but whose data stays in the research.
- **Erase**: deletes the Respondent, their saved state, their login tokens and **all their submissions**, and returns counts only. Submissions are not removed by cascade today, so this removes them explicitly.
- **Status**: returns `registered`, `started` or `submitted`, plus `lastActiveAt` and `submittedDays` (a count). It returns no answers, no entry times and no diary content. What counts as "completed" depends on the study, so the registration system decides it from these facts; the backend does not know the study's rules.

Which of revoke and erase a withdrawal triggers is for the registration system and the study's consent terms, not for ELiDDI.

## Decision 5: codes belong to a study

`respondents` gains `experiment_id` (and the `reference`, and `revoked_at`). Today a code works on any study pointed at the backend, and a Respondent who used two studies would share one saved diary. With this:

- The JS-layer login sends `experimentID` (already in `config.json`). A Respondent with a study logs in only for that study.
- Respondents that exist today have no study and keep working anywhere, so nothing existing changes.
- The no-JS pages have no login yet, so they need no check ([Consequences](#consequences)).

## Decision 6: protecting the endpoints

They create accounts on a public server, so:

- A bearer key in a new environment variable, `ELIDDI_REGISTRATION_KEY`, compared in constant time. With the variable unset the endpoints answer `404`, as if they were not there.
- The key is separate from `ELIDDI_EXPORT_PASSWORD` and from any Respondent token. It can register, reissue, revoke, erase and ask status. It cannot read a diary.
- Rate-limited like login. **No CORS**: these are server-to-server, and a browser must never be able to call them.
- A small `registration_log` table records the time, the operation, the `experimentID` and a count. It never holds a code, a key or a reference.

## Decision 7: nothing changes in the config or the deployer

The key and the endpoints are server-side, and `config.json` is public. The study already carries `experimentID` and `backend_url`, and registration only matters with `server_accounts` on, which already requires `backend_url`. No schema or deployer change. The backend documents the calls in `docs/registration-api.md` (each call, its JSON, its errors, curl examples), written with the endpoints.

## Consequences

- The backend gains authenticated server-to-server endpoints, one new secret, and a migration. Operators set `ELIDDI_REGISTRATION_KEY` to turn registration on.
- ELiDDI holds a pseudonym and no personal details. It is still personal data once it can be matched to a person elsewhere, so the registration system's own handling of the mapping matters; erase exists so a withdrawal can be honoured here.
- **Not decided here**: a registered code could also log no-JS Respondents in, with a session cookie, which would bear on the `respondent_id NOT NULL` problem in the backend's #25. That belongs to the no-JS session design (#24, #25).
- **Not decided here**: the questionnaire pages. They resume after this work, in their own ADR.

## Work

1. This ADR.
2. Backend: the migration (`experiment_id`, `reference`, `revoked_at` on `respondents`; the `registration_log` table).
3. Backend: the register endpoint, the key check, batching and `docs/registration-api.md`.
4. Backend: reissue, revoke and erase.
5. Backend: status.
6. Backend and ELiDDI: login sends `experimentID` and the backend checks it (one PR in each repo).
