# Dynamic Timeline UI (`el-dynamic-timeline`)

[← Back to root README](../../../README.md)

---

## What it does

The JS-layer root component. `scripts/generate_no_js.js` wraps the entire no-JS diary form in an `<el-dynamic-timeline>` element (see the root README's [Architecture](../../../README.md#architecture) section); once JS loads, this component's `render()` replaces that no-JS form markup with the real interactive UI:

- [`<el-nav-bar>`](../navbar/README.md)
- An empty `#stack-container` wrapper, populated by `renderStack()` (see below) with either [`<el-timeline-stack>`](../timelineStack/README.md) or [`<el-horizontal-timeline-stack>`](../horizontalTimelineStack/README.md), depending on the current breakpoint.
- With server accounts on, an `<el-sync-notice>` banner under the nav bar (see [`syncNotice`](../syncNotice/syncNotice.js)), and a fourth, non-dismissible dialog hosting [`<el-login>`](../login/README.md) (absent otherwise): it opens whenever nobody is logged in, and stays open while the Respondent's diary is being fetched from the server or cannot be used (`BLOCKS_DIARY` in `src/sync/syncStatus.js`), the nav bar and timeline are hidden behind it (`data-login-required`), and the onboarding waits until after login. Three [`<el-dialog>`](../dialogWidget/README.md)s: one hosting [`<el-onboarding>`](../onboarding/README.md), one hosting [`<el-date-picker>`](../datePicker/README.md), a dialog hosting [`<el-keyboard-help>`](../keyboardHelp/README.md) (`uipanel === 'shortcuts'`, opened by the Navbar's "Keyboard shortcuts" item), and a confirm dialog for the Navbar's Reset.

## Custom element

`<el-dynamic-timeline>` — no attributes or props; it's mounted once, wrapping the whole app.

## Store interaction

Subscribes to the store and opens/closes its two dialogs based on:

- `onboarding` (boolean) → the onboarding dialog.
- `uipanel === 'date'` → the date dialog.
- `uipanel === 'validation'` → the [validation panel](../validationPanel/README.md), which it mounts but which shows and hides itself.
- `uipanel === 'reset'` → the reset confirm dialog; its "Clear this day" button dispatches `CLEAR_DIARY` for `currentDate` (empties that day's Timelines and sets its status back to in progress, leaving other days alone), then `HIDE_PANEL`.
- `isDesktopLayout` (boolean, Phase 10.4) → which stack component is mounted in `#stack-container` (see `renderStack()` below). Only re-rendered on an actual crossing, not on every store update.

Dismissing either dialog via its own close button dispatches `DISMISS_ONBOARDING` or `HIDE_PANEL` respectively, rather than the dialog just closing itself silently.

## Behaviour notes

- Marked in its own source comments as a work in progress.
- Registers each dialog's `registerDialogActions` callback into `onboardingDialogActions`/`dateDialogActions`, which is how it drives `open()`/`close()` on dialogs it doesn't otherwise hold a direct reference to — see [DialogWidget](../dialogWidget/README.md)'s props contract.
- Watches the `≥1024px` breakpoint via `watchDesktopBreakpoint()` (`src/utils/breakpoint.js`), dispatching `SET_DESKTOP_LAYOUT` on every crossing (and once immediately on mount). `renderStack()` then swaps only `#stack-container`'s contents, never the rest of the tree (`<el-nav-bar>`, the dialogs) — unlike re-running the whole `render()` would, which would needlessly tear both down on every resize across the breakpoint.

---

[← Back to root README](../../../README.md)

## Thank-you view

After a submitted day the host gets `data-thank-you` while the store's `uipanel` is `thank-you`, and its CSS hides everything but the dialogs and [`<el-thank-you>`](../thankYou/README.md), which it mounts beside the timelines.
