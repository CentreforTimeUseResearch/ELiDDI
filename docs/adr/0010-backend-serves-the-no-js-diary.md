# The backend serves the no-JS diary

**Status:** draft, for review. Supersedes the page model, cookie and `POST /pages` parts of [0009](0009-multi-page-site-and-no-js-backend.md). Design for #247. Nothing here is built yet.

## Why

[0009](0009-multi-page-site-and-no-js-backend.md) kept the no-JS diary as static pages on the study's front-end host and made the backend a place to POST them to. That needed a cross-site draft cookie that might not survive Safari's tracking prevention, and it could not show a Respondent their earlier answers again.

It has been decided that **the no-JS layer is the responsibility of `ELiDDI_backend`**. The backend renders the diary pages itself. The Respondent then stays on one origin from the first page to the last, so a plain same-origin session cookie is enough, and pages can be prefilled and reviewed.

## What stays from 0009

- **The boundary.** A study has either the zero-ops, front-end-only deployment (JS layer only) or the no-JS layer, which needs a backend. With no `general.backend_url` there is no fallback. `generateHtmlFallback: true` requires `backend_url` (the schema says so, as it does for `server_accounts`).
- **No vite-ssg**, and no new build dependency.

## What goes

The `pages` list, the multi-file Vite plugin, `diary-1..8.html`, the cross-site cookie, `POST /pages/...` and the JS-layer join. **Questionnaire pages are a separate concern with their own ADR**: they affect JS Respondents too, so they are not decided here.

## Decision 1: the front end shows a link

Where `buildDiaryHtml` generates the 144-card form today, it generates one paragraph and one link, inside `<el-dynamic-timeline>`:

```html
<el-dynamic-timeline>
  <p>This diary works best with JavaScript. …</p>
  <a href="https://backend.example/diary?site=https%3A%2F%2Fstudy.example%2Fdiary%2F"
    >Open the version that needs no JavaScript</a
  >
</el-dynamic-timeline>
```

The JS layer replaces this content when it loads, as it does the form now, so the link also shows where JS is present but fails (an old browser, a blocked script), which a `<noscript>` block would not cover. The words come from the message catalogue ([0008](0008-ui-strings-from-a-message-catalogue.md)), in the study's language.

The link is generated only when `generateHtmlFallback` is not `false`, `backend_url` is set, and neither `server_accounts` nor `day_restriction` is on. Those two keep today's rule (a plain page cannot log in or limit days) until the backend learns them; with either on, the page is just the mount point, as now, holding a `<noscript>` message that the diary needs JavaScript (the same for every case with no link to offer, #389). It is `<noscript>` rather than a paragraph in the page because most studies have no backend, so this is the page nearly every Respondent gets and "needs JavaScript" must not flash up for those who have it; the cost is that it does not show where JavaScript is on but a script fails to load.

`index.html` stops carrying the form: it is the shell, the config in `GLOBALS` (about 92 kB of JSON today) and the link. The "before" is 2.1 MB (53 kB gzipped); the "after" is recorded in the PR that makes the switch.

## Decision 2: the backend gets the study config from the study's site

The backend has never held a study config, and it has to render the form from one. The study publishes it:

- The ELiDDI build writes `config.json` and `messages.json` (the `noJs.*` strings of the study's language, from `src/i18n`) into `dist/`, beside `index.html`. The config is already public in `GLOBALS`, so nothing new is exposed. It is validated against `config.schema.json` before it is written, as the build already does.
- The link carries the site's URL in `?site=`. The deploy workflow knows it (`actions/configure-pages` gives `base_url`, passed to the build); in dev it is the dev server's origin.
- `GET <backend_url>/diary?site=<url>` fetches `<site>/config.json` and `<site>/messages.json`.

The backend treats all of it as untrusted:

- **Only allow-listed origins.** `site` must be on an origin in `ELIDDI_CORS_ORIGINS`, the list operators already maintain. Anything else is a `400`. With `*` in that list the fetch would be an open proxy, so this route refuses `*` and needs an explicit list.
- **No other fetches**: https only (http for localhost in debug), no redirect to another origin, a short timeout and a size limit (1 MB), JSON only.
- **Escape everything** it renders (Jinja autoescape). The config's strings go into HTML.
- **Cache** by site with a short lifetime, and a draft remembers a hash of the config it started on, so a redeploy mid-diary does not change the form under the Respondent.

Alternatives, rejected: the deploy workflow pushing the config to the backend (a deploy secret, and a deploy that fails when the backend is down); copying config files onto the server by hand (drifts from the deployed site).

## Decision 3: the backend renders, and keeps the contract

- It ports `scripts/lib/generateNoJs.js` to Python, with the same field names and values as [0004](0004-no-js-form-submission-format.md), which stays the contract (it moves into the backend's docs once the port ships). The two implementations must agree: the backend's tests assert 0004's names against the committed `config/config.json`.
- The diary is one page per 3-hour chunk with real links in place of `#3_12`, a progress indicator, and a review page. A Respondent's answers are held in a draft (a random id in a same-origin `HttpOnly` cookie, `SameSite=Lax`), so going back shows what they entered. No accounts.
- The final step turns the fields into the [0006](0006-diary-submission-payload.md) payload, stores it with the JS-layer submissions (same table, same export), and redirects to `general.primary_redirect_url`.
- The backend does not read `submit_completed_diary_url`: the backend is where it goes.

## Consequences

- #247's size goal is met by moving the form out, not by splitting it. `generateNoJs.js` and its tests shrink to the link; the `noJs.*` strings move to the published `messages.json`.
- The progressive-enhancement baseline in `docs/design/` changes: "a plain form" becomes "a link to the backend's no-JS version", which works without JS but needs the backend. The flows' no-JS acceptance criteria are rewritten, not dropped.
- Operators run one more route, and must list the study's origin in `ELIDDI_CORS_ORIGINS`.
- A study that wants no server keeps working with the JS layer alone, and has no fallback.

## Work

Backend first, so the link never points at something that does not exist yet.

1. `ELiDDI_backend`: fetch and cache a study's config from an allow-listed site.
2. `ELiDDI_backend`: render the no-JS diary (the port, chunk pages) from that config.
3. `ELiDDI_backend`: drafts, review page, back.
4. `ELiDDI_backend`: submit as an ADR 0006 payload, redirect, export, and the manual test.
5. `ELiDDI`: schema rule, and publish `config.json` and `messages.json` with the site URL passed in by the deploy workflow.
6. `ELiDDI`: replace the generated form with the link; sizes recorded; docs and design flows updated.
7. `ELiDDI_deployer`: say that the HTML fallback needs a backend and now links to it.
