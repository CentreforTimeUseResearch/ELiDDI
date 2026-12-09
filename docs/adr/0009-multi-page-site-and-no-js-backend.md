# A multi-page site, and a small backend for the no-JS layer

**Status:** superseded by [0010](0010-backend-serves-the-no-js-diary.md), which keeps Decisions 1 (the boundary) and 2 (no new build dependency) and replaces the rest: the backend now serves the no-JS pages itself. Design for #247 (split the generated `index.html`), widened by its comment: researchers want a questionnaire page before and after the diary. Nothing here is built yet; the work is split at the end so each part can be reviewed on its own.

## Why

Two things arrived together.

1. The built `dist/index.html` is about 2.1 MB (53 kB gzipped), nearly all of it the no-JS form: 144 cards, each repeating the `<select>` options of every Dimension, plus the datalists and `GLOBALS`.
2. The study is no longer "one diary page". It is an ordered flow of pages (questionnaire, diary, questionnaire) that the ELiDDI_deployer defines, and the no-JS diary itself becomes several pages.

A plain `<form>` cannot submit across pages, and a static host (GitHub Pages) cannot receive a POST at all. The form today posts to `action="/"`, which a static host answers with an error, so the no-JS diary only works against a server that a study has to provide anyway. That makes the backend question unavoidable, and it sets the boundary below.

## Decision 1: the boundary

A study has **either** the zero-ops, front-end-only deployment **or** the no-JS layer, not both.

- **No backend** (`general.backend_url` absent): JS layer only. No no-JS form is generated and no questionnaire pages are emitted, because there is nowhere to send their answers. `generateHtmlFallback` is ignored, as `server_accounts` and `day_restriction` already make it ignored.
- **Backend** (`general.backend_url` set): the study may have the no-JS layer and questionnaire pages. `generateHtmlFallback: true` requires `backend_url` (the schema says so, as it already does for `server_accounts`).

The single-file form is retired rather than kept as a no-backend fallback: it could never be submitted from a static host. Studies that rely on an absent `generateHtmlFallback` meaning "generate the form" lose it unless they add a backend; the deployer already leaves the box unchecked by default, so this is a clarification, but the release notes must say so.

## Decision 2: no new build dependency

Not `vite-ssg`. It is a Vue 3 tool (`vue` is a required peer; the entry must be a Vue root component exporting `createApp`), it renders and hydrates a framework app, and it would add Vue to the client bundle, which the no-runtime-dependency rule forbids. Rendering is already a pure function of the config (`buildDiaryHtml`); the pages are more of the same.

Instead: a pure `buildSitePages(config)` returns `[{ path, html }]`, and a small Vite plugin writes them out (`emitFile` in `generateBundle`, wrapped in the shared shell with the hashed script and CSS tags) and serves them in `vite dev` (`configureServer`). This replaces the `execSync` in `transformIndexHtml`. The `ACTIONS_ENV` deploy path is unchanged: it only decides where the config text comes from.

## Decision 3: the page model

The study config gains an ordered `pages` list, edited in the deployer:

```json
"pages": [
  { "id": "before", "type": "questionnaire", "title": "…", "text": "…" },
  { "id": "diary", "type": "diary" },
  { "id": "after", "type": "questionnaire", "title": "…", "text": "…" }
]
```

Exactly one `diary` entry; absent `pages` means just the diary, so existing configs are unchanged. For now a questionnaire is a title and a paragraph (placeholder lorem ipsum); questions are a later ADR. `text` is rendered as the onboarding step text is, and gets the same deployer warnings.

Output files: `index.html` is always the first page of the flow, whatever it is. A questionnaire is `<id>.html`. The no-JS diary is one file per 3-hour chunk, `diary-1.html` … `diary-8.html`; the JS layer mounts `<el-dynamic-timeline>` on `diary-1.html` and renders the whole diary there, so it never fetches the other chunk files (the "JS layer should not load extra pages" item). Questionnaire pages do not mount `<el-dynamic-timeline>`; they may carry their own small script.

Size: each chunk page carries its 18 cards. The datalists are only used by free-text Dimensions, so a page needs only those, not one per Dimension. The before and after sizes are recorded in the PR that builds this, as the acceptance asks.

## Decision 4: the backend takes one POST per page

A new, small part of `ELiDDI_backend`, separate from login and sync (`0007`); a study with `server_accounts` off still uses it.

```
POST <backend_url>/pages/<experimentID>/<pageId>     form-encoded, from the page's <form>
  -> 303 See Other, Location: the page's `_next` field
```

Each page's `<form method="post">` posts to that URL with a hidden `_next` (the next page's URL, known at build time; the last diary page's `_next` is the following questionnaire, and the last page of the flow is the study's `primary_redirect_url`). The server **stores the fields it received against the Respondent's draft** and redirects. It never renders a page: the pages stay static and on the front-end host.

- **Field names** are unique across the whole flow, so merging pages is a union: diary fields keep the [0004](0004-no-js-form-submission-format.md) names, questionnaire fields are `q.<pageId>.<name>`. A field posted twice (the Respondent went back) keeps the last value.
- **The server stays dumb**, as in 0007: it stores `{ pageId → fields }` and does not understand diaries. Turning fields into the [0006](0006-diary-submission-payload.md) shape is the exporter's job, so a change to the form never needs a server migration.
- **Completion:** posting the last page of the flow marks the draft complete. A draft is "in progress" until then, and an in-progress one is kept, not discarded.
- **`_next` is validated** against the origins in `ELIDDI_CORS_ORIGINS`; anything else is a `400`. Otherwise the route is an open redirect.

### How the server knows whose draft it is

A static page cannot contain a Respondent-specific token (every Respondent gets the same file, and without JS nothing can copy a value into a field). So the draft id lives in a cookie the backend sets on the first POST: random, opaque, `HttpOnly`, `Secure`, `SameSite=None` (the POST is a cross-site top-level form post from the front-end host, which `Lax` would drop). No account, no login code.

This is the riskiest assumption in the design. **It must be tested on real devices before anything else is built** (the Android and iPad set-ups in the testing docs; Safari and Firefox treat cross-site cookies most strictly). If it fails, the fallback is to have the backend serve the built pages itself, so the cookie is first-party and `Lax`; that costs the zero-ops front end for no-JS studies, which Decision 1 already accepts.

### Joining the JS diary to the questionnaires

A JS-layer Respondent posts the diary as JSON to `/submit` (0006), not through the pages. To keep the three parts of one Respondent together, the JS layer sends that request with credentials, the backend then reads the same draft cookie, and attaches the Diary to the draft; it also needs `Access-Control-Allow-Credentials` with an explicit origin (not `*`). After a successful submit the JS layer goes to the next page of the flow instead of straight to `primary_redirect_url`.

### What the no-JS Respondent loses

There is no review page and no prefilled "back": earlier answers are not shown again (the browser may restore them; the page cannot promise it). They can leave and return, and the draft cookie keeps what was posted. This is a deliberate cost of keeping the pages static, and the flow docs say so.

## Consequences

- The no-JS layer needs a backend, so `docs/design/` (the progressive-enhancement baseline) changes: "works as a plain form" becomes "works as a chain of forms against the study's backend", and `navigate` gains real links between chunks in place of `#3_12`.
- `ELiDDI_deployer` needs a pages editor and must show that no-JS needs a backend.
- `ELiDDI_backend` gets a route, a draft table and an export step; operators get one more thing to run.
- A study that wants no server keeps working, with the JS layer alone, and gives up the fallback and the questionnaires.

## Work, in the order it can be reviewed

1. **Spike: the draft cookie across origins** on real devices (decides the fallback above).
2. `ELiDDI_backend`: `POST /pages/...`, drafts, `_next` check, export. Tests.
3. `ELiDDI`: schema (`pages`, `generateHtmlFallback` needs `backend_url`) and `buildSitePages`; the Vite plugin and dev middleware; chunk and questionnaire pages; sizes recorded.
4. `ELiDDI`: the JS layer joins the flow (credentials, go to the next page).
5. `ELiDDI_deployer`: pages editor, backend notice.
6. `docs/design/` flows and a manual test script (`docs/server-accounts-test.md` as the model).

Steps 3 to 6 are only unblocked by 1 and 2. Each becomes its own issue once this ADR is accepted.
