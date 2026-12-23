# ELiDDI

### Extended Light Digital Diary Instrument

> **🌱 Early-stage, active development.** A working prototype exists — a full time-use diary that runs with or without JavaScript — but the feature set, accessibility conformance, and documentation are all still being built out. Watch or star the repo to follow along, and see [Contributing](#contributing) if you'd like to get involved. It is based on the work of [Andrei Foldes' O-timeusediary (OTUD)](https://github.com/andreifoldes/o-timeusediary)

---

## What is ELiDDI?

ELiDDI is an Extended Light Digital Diary Instrument — a web-based tool for collecting daily activities in a timeline format, built for research studies and time-use surveys.

Respondents record their day as a series of Entries against fixed Dimensions (Primary activity, Secondary activity, Location, Who, Device, Enjoyment) on a scrollable timeline, with drag-to-resize and an accessible searchable Activity picker. Activity categories, Dimensions, wording, and onboarding instructions are all driven by a single configuration file (`config/config.json`), rather than hard-coded, so the instrument can be adapted to a different study without touching application code.

See [CONTEXT.md](CONTEXT.md) for the full domain glossary (Diary, Dimension, Timeline, Entry, Respondent, Activity, Category, Mode) used throughout the codebase and this documentation.

---

## Current Status

| Area                        | Status                                             |
| --------------------------- | -------------------------------------------------- |
| Core concept & architecture | ✅ Defined                                         |
| Working prototype           | ✅ Diary, Activity picker, drag-resize, onboarding |
| Accessibility conformance   | 🔄 In progress                                     |
| Documentation               | 🔄 Component & store READMEs added; more to come   |
| Contribution guidelines     | ✅ [CONTRIBUTING.md](CONTRIBUTING.md)              |
| First tagged release        | 🕐 Coming soon                                     |

---

## Getting Started

```bash
git clone https://github.com/CentreforTimeUseResearch/ELiDDI.git
cd ELiDDI
npm install
npm run dev          # starts the Vite dev server
```

Other useful commands:

```bash
npm run build        # production build -> dist/
npm run preview      # preview a production build locally
npm run lint          # ESLint over src/ and scripts/
npm run format        # Prettier over src/ and scripts/
```

The diary's content (Dimensions, Activities, wording, onboarding) comes from `config/config.json` — see [json_schema.md](json_schema.md) for the schema.

### Trying settings locally: `npm run dev:local`

`npm run dev` shows the diary exactly as `config/config.json` says. `npm run dev:local` starts the same dev server but changes a few settings for that session only, so you can try the diary with or without a backend without editing the config. The changed config goes to the server through the `ACTIONS_ENV` variable (as it does in a deploy), so `config/config.json` is never touched.

```bash
npm run dev:local                                      # server accounts off: no backend, no login
npm run dev:local -- --with-server                     # start the backend in Docker, accounts on
npm run dev:local -- --day-restriction weekday_weekend # limit which days can be filled in
npm run dev:local -- --with-server --day-restriction weekday_weekend
```

Everything after `npm run dev:local --` is an option below. Anything after a second lone `--` goes to Vite, e.g. `npm run dev:local -- --with-server -- --port 5174`.

| Option                              | What it does                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| _(none)_                            | `server_accounts` off and `backend_url` removed, whatever the config says.                                                                                                                                                                                                                                                           |
| `--with-server`                     | Starts the [ELiDDI_backend](https://github.com/CentreforTimeUseResearch/ELiDDI_backend) in Docker (`docker compose up -d --build`), turns `server_accounts` on, points `backend_url` at it, prints the dummy login codes, and stops the backend when you press Ctrl+C. Needs Docker running and the backend folder next to this one. |
| `--keep-server`                     | With `--with-server`: leave the backend running when you stop the dev server.                                                                                                                                                                                                                                                        |
| `--fresh`                           | With `--with-server`: forget the dummy Respondents and their diaries first, so you get new login codes and no saved data. The backend must be stopped first (`docker compose stop`, in its folder).                                                                                                                                  |
| `--backend-dir <path>`              | Where the ELiDDI_backend folder is (default `../ELiDDI_backend`, or the `ELIDDI_BACKEND_DIR` environment variable).                                                                                                                                                                                                                  |
| `--backend-url <url>`               | Where the page reaches the backend (default `http://localhost:5000`).                                                                                                                                                                                                                                                                |
| `--day-restriction weekday_weekend` | Sets `general.day_restriction` to `weekday_weekend`: one weekday Diary and one weekend Diary, within the default 48-hour window (see [json_schema.md](json_schema.md)). It also turns off the no-JS form, as in a real deploy. Other modes are not offered here.                                                                     |
| `-h`, `--help`                      | Lists the options.                                                                                                                                                                                                                                                                                                                   |

The dev server prints its address; if port 5173 is taken it uses the next free one. The login codes are in the output of `--with-server` (letters, digits and hyphens; case and spaces are ignored when typing). The full hand-run version, and what to check, is in [docs/server-accounts-test.md](docs/server-accounts-test.md).

Why not set `ACTIONS_ENV` yourself? On Windows one environment variable holds at most 32,767 characters, which the default config exceeds, so setting it in PowerShell fails; `dev:local` sets it from Node, which does not hit that limit.

### Optional server accounts

By default a Respondent's diary lives only in their browser. A study can instead turn on **server accounts** (`general.server_accounts` and `general.backend_url`; set them in the [deployer](https://github.com/CentreforTimeUseResearch/ELiDDI_deployer)): Respondents log in with a code, and their diary follows them between devices through the [ELiDDI_backend](https://github.com/CentreforTimeUseResearch/ELiDDI_backend) server. The design is [ADR 0007](docs/adr/0007-server-sync-model.md); the code is in [`src/auth/`](src/auth) and [`src/sync/`](src/sync/README.md); the final submission goes to the backend ([ADR 0006](docs/adr/0006-diary-submission-payload.md)). To check the whole thing by hand against a local backend, follow [docs/server-accounts-test.md](docs/server-accounts-test.md). With the setting off nothing changes.

---

## Architecture

ELiDDI is built as a **progressive enhancement** time-use diary: it must work as a plain HTML form with no JavaScript at all, then be enhanced by a set of Web Components when JavaScript is available.

- **No-JS layer** — a build-time script (`scripts/generate_no_js.js`) reads `config/config.json` and writes, inside `<el-dynamic-timeline>` in `index.html`, a paragraph and one link to the no-JS diary, which the ELiDDI backend serves at `<backend_url>/diary?site=<site url>` ([ADR 0010](docs/adr/0010-backend-serves-the-no-js-diary.md)). The page is a pure function, `buildDiaryHtml()` in `scripts/lib/generateNoJs.js` (tested alongside it); the script around it only reads the config, and fails the build if it can't, or if the config doesn't match `config/config.schema.json`. The link needs `general.backend_url` and the address the site is published at (the `SITE_URL` environment variable, which the deploy workflow sets; set it yourself to try the link locally); without either, or with `general.accessibility.generateHtmlFallback: false`, `server_accounts` or a `day_restriction`, there is no link and no fallback — the JS layer works either way.
  - **Published study files** — the build also writes `config.json` (the study config) and `messages.json` (the no-JS diary's words, in the study's language) beside `index.html`, in `dist/` and in `vite dev`, so the ELiDDI backend can render the no-JS diary from them ([ADR 0010](docs/adr/0010-backend-serves-the-no-js-diary.md)). An explicit `generateHtmlFallback: true` now requires `general.backend_url`; with no `backend_url` there is no no-JS fallback.
- **JS layer** — a hand-rolled set of Web Components (extending a small shared base class, `TinyBase`) takes over rendering once JavaScript loads, replacing the no-JS form with the interactive timeline UI.
- **State management** — a single, hand-rolled Redux-style store holds all diary data, persisted to `localStorage`.

**[ARCHITECTURE.md](ARCHITECTURE.md) is the one-page map** — the two layers, what every `src/` folder is for, and the component lifecycle contract. Full documentation of every component and the store lives alongside the code itself:

- [`src/components/`](src/components/README.md) — the shared `TinyBase` base class, the props-passing mechanism, and a README per component (linked from that index).
- [`src/store/`](src/store/README.md) — how state is shaped, what each store file does, and how the reducer tree maps onto the diary domain.
- [CONTEXT.md](CONTEXT.md) — the domain glossary.
- [`docs/adr/`](docs/adr/) — architecture decision records (e.g. why the diary day doesn't run midnight-to-midnight).

---

## Running Tests

Tests are written with [Vitest](https://vitest.dev/).

```bash
npm test          # watch mode
npm test -- --run # single pass
```

---

## Contributing

Interest and ideas from the time-use research and software engineering communities are very welcome. The full guide — branches, commits, pull requests and the checks a change must pass — is in [CONTRIBUTING.md](CONTRIBUTING.md). In short:

- Start with the [Architecture](#architecture) section above and the linked component/store documentation to get oriented.
- Open a [discussion or issue](https://github.com/CentreforTimeUseResearch/ELiDDI/issues) — bug reports, questions, and feature ideas are all welcome.
- Run `npm test`, `npm run lint`, and `npm run format:check` before proposing changes; a pre-commit hook (Husky + lint-staged) runs a subset of these automatically.

---

## Roadmap

Immediate priorities:

1. Improve and test accessibility conformance (targeting UK Government accessibility standards)
2. Expand configuration/customisation options (activity categories, internationalisation, data definitions)
3. First tagged release
4. Build a user-friendly deployment pipeline with configuration tooling

Day-to-day work is tracked on the [project board](https://github.com/users/CentreforTimeUseResearch/projects/1); larger, not-yet-broken-down work and rough target dates live in [ROADMAP.md](ROADMAP.md).

---

## Licence

MIT

---

_Last updated: September 2026_
