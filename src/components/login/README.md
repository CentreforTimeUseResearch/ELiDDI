# Login (`el-login`)

[← Back to root README](../../../README.md)

---

## What it does

The login form for a study that has turned on **server accounts** (`general.server_accounts`, see [ADR 0007](../../../docs/adr/0007-server-sync-model.md)). The same URL goes to every Respondent, so they identify themselves with a **login code**: 8 letters and numbers, shown as `ABCD-EFGH`. With accounts off the component is never rendered and nothing about the diary changes.

It sits inside a dialog that [DynamicTimelineUI](../dynamicTimelineUI/README.md) opens whenever nobody is logged in. That dialog has no close button and ignores Escape (`dismissible: false` on [DialogWidget](../dialogWidget/README.md)), and the rest of the page (nav bar, timeline) is hidden behind `data-login-required`, because on a shared household device what is behind the dialog would be someone else's diary. The onboarding waits until after login.

## Custom element

`<el-login>`

## Behaviour

- **Input:** a plain text field (not a numeric keypad) with autocapitalise, autocorrect, spellcheck and autofill off. It has no `maxlength`, so a pasted `abcd-efgh` or `ABCD EFGH` works: the server ignores case, spaces and hyphens. The code is trimmed and sent as typed.
- **Accessibility:** the field has a visible label and a hint (`aria-describedby`); errors appear in a `role="alert"` region that is on the page from the start, so they are announced; the field gets `aria-invalid`; the form is a real `<form>` with a submit button, so Enter works; the button is disabled and the form `aria-busy` while a request is out.
- **Errors:** an empty field (no request is made), an unknown code, too many attempts (with how many minutes to wait, from `Retry-After`), a request that could not be made, and any other server error each have their own wording (`describeLoginFailure` in `src/auth/authClient.js`). After an error the text is kept and selected so it can be corrected.
- **Success:** the field is emptied and the session started (`src/auth/session.js`); the dialog then closes.
- **When a login ends** (log out, or it expires) the field and any error are cleared, and a notice says why: "You have logged out." or "Your session has ended. Please log in again."

## Branding: welcome text and logo

A study can set `general.login` (`welcome_text`, `logo`, `logo_alt`; see `json_schema.md`, set in the ELiDDI*deployer's \_Login screen* box). `render()` calls `renderBranding()`, which puts a block (`[data-login-brand]`) above the form and the gate, so it shows whichever the Respondent sees. Nothing set means no block: the dialog is as before.

- The values come from `loginBranding()` in `src/config/appConfig.js`, which applies the schema's check again: a logo that is not an `image/png`, `jpeg`, `webp` or `svg+xml` data URL or an `https://` address, or has no alt text, is not shown, even if the config bypassed the schema.
- The welcome text goes in with `textContent`, and `white-space: pre-line` keeps the researcher's own line breaks. It is never read as HTML.
- The logo is an `<img>` with the configured alt text, always in the same 200 × 96 box (`object-fit: contain`), so the form does not move when it loads. If it fails to load (a hosted address that moved), the image is removed, with no broken-picture icon or stray alt text, and the whole block goes if nothing else is in it.
- A logo hosted at an `https://` address makes the Respondent's browser contact that host when the login screen opens; an uploaded one is in the config and does not.

## Where the pieces are

| File                     | What                                                                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/auth/authClient.js` | `getAccounts(config)`, `login()`, `logout()`, `signOut()` and the failure wording. `fetch` can be injected; they never throw for a failed request.                                                                       |
| `src/auth/session.js`    | `appSession`: who is logged in, when it ends (a timer, plus a check on read and when the tab becomes visible again), and the bearer token. `get()` never exposes the token; `getToken()` is for `Authorization` headers. |

**Where the token lives.** In `sessionStorage` under `eliddi.session`, never in the Redux store (which is saved to `localStorage`) and never in a storage key. `sessionStorage` survives a reload but not closing the tab, so a login does not outlive the sitting on a shared device. The backend controls how long it lasts (`ELIDDI_TOKEN_LIFETIME`, 12 hours by default).

**Log out / switch person.** The [nav bar](../navbar/README.md) has a "Log out " item (only when accounts are on). It ends the login on this device first, then tells the server (`POST /logout`) as a best effort. If the server cannot be reached the token stays valid there until it expires, but the page can no longer use it.

**While the diary loads.** After login the dialog stays up and the form gives way to a message, because the Respondent's diary has to come from the server before anything is shown (`src/sync/`, [#208](https://github.com/CentreforTimeUseResearch/ELiDDI/issues/208)). It shows "Loading your diary…"; if the diary could not be loaded and there is no copy on the device, a "Try again" button; if the server holds a newer format than this page understands, a "Reload the page" button. Each has "Log out", so someone else can use the device. The status comes from `appSyncStatus` (`src/sync/syncStatus.js`); this component never talks to the sync manager directly.

**Logging out** from the gate (and from the nav bar) goes through `requestLogout()` in `src/sync/appSync.js`: with accounts on it first sends anything the server lacks, and only then ends the login. If that cannot be done the Respondent is asked what to do (see [`<el-sync-notice>`](../syncNotice/syncNotice.js)).

---

[← Back to root README](../../../README.md)
