# ELiDDI Onboarding Test Plan

## Application Overview

Onboarding is the walkthrough dialog (el-onboarding hosted in el-dialog#dialog) a first-time Respondent sees over the diary. Study config has 5 screens (Welcome, Select a Timeline, Pick a start time, Add activity details [opens the activity panel], Submit your diary). Controls: [data-next] ("next"; "start" on last screen), [data-back] (from screen 2), a native progress element #onboarding-progress, a "skip" close button ([data-close] in #dialog), Escape. State: store.onboarding (bool) and store.onboardingStep persisted in localStorage key "state" ({version:1,state:{...}}). Navbar "Instructions" re-opens it (RESET_ONBOARDING). Accounts off, no backend. Starting state unless noted: fresh browser context (empty localStorage), app at http://localhost:5199/, onboarding on screen 1. Viewports: Desktop = 1280x800; Mobile = 390x844 touch. Screen count is config-driven, so tests should read it from the progress max rather than hardcode 5 where possible. Stable selectors available: el-onboarding, [data-next], [data-back], #onboarding-progress, #dialog [data-close]; the step title is an h4 without a test id. No Entry creation is covered (out of scope).

## Test Scenarios

### 1. Onboarding walkthrough

**Seed:** `e2e/seed.spec.ts`

#### 1.1. First visit shows onboarding on screen 1 (Desktop and Mobile)

**File:** `e2e/onboarding/first-visit.spec.ts`

**Steps:**

1. Using freshPage (empty localStorage), load / at Desktop viewport, then repeat at Mobile viewport

   - expect: el-onboarding is visible inside an open modal dialog
   - expect: Heading 'Welcome to ELiDDI' is shown
   - expect: Only a 'next' button is present (no 'back')
   - expect: A 'skip' button is visible
   - expect: Progress element has max=5 and value=1
   - expect: localStorage 'state' has onboarding=true, onboardingStep=0

#### 1.2. Next advances screen by screen through to the last screen (Desktop and Mobile)

**File:** `e2e/onboarding/next.spec.ts`

**Steps:**

1. Click 'next' repeatedly, noting heading, buttons and progress value after each click

   - expect: Headings in order: Welcome to ELiDDI, Select a Timeline, Pick a start time, Add activity details, Submit your diary
   - expect: Progress value increments 1..5 and max stays 5
   - expect: From screen 2 a 'back' button appears beside 'next'
   - expect: On screen 5 the primary button reads 'start' and has class 'last'
   - expect: persisted onboardingStep equals the screen index after each click

#### 1.3. Back returns to previous screen and is absent on screen 1 (Desktop and Mobile)

**File:** `e2e/onboarding/back.spec.ts`

**Steps:**

1. Advance to screen 3, click 'back' twice

   - expect: Screen 2 then screen 1 heading shown; progress value 2 then 1
   - expect: After reaching screen 1 there is no 'back' button so step can never go below 0

2. Advance to the last screen, click 'back'

   - expect: Screen 4 'Add activity details' is shown and the button reads 'next' again, not 'start'

#### 1.4. Start on the last screen finishes onboarding (Desktop and Mobile)

**File:** `e2e/onboarding/start.spec.ts`

**Steps:**

1. Click through to the last screen and click 'start'

   - expect: el-onboarding and the dialog are hidden, the diary (nav bar, Dimension tabs, Timeline) is usable
   - expect: localStorage onboarding=false
   - expect: No activity panel left open from screen 4 and no leftover spotlight overlay
   - expect: No console errors

#### 1.5. Skip button dismisses onboarding from any screen (Desktop and Mobile)

**File:** `e2e/onboarding/skip.spec.ts`

**Steps:**

1. On screen 1 click 'skip'

   - expect: Dialog closes, onboarding=false in storage, diary visible

2. With a new fresh context advance to screen 3 then click 'skip'

   - expect: Dialog closes and stays closed after reload

#### 1.6. Escape closes onboarding and records dismissal (Desktop)

**File:** `e2e/onboarding/escape.spec.ts`

**Steps:**

1. Press Escape while onboarding is showing on screen 1, then repeat on screen 4 (activity panel open)

   - expect: Dialog closes and storage shows onboarding=false (store and dialog stay in sync)
   - expect: On screen 4 no panel is left open and no re-opening loop occurs
   - expect: After reload onboarding does not return

#### 1.7. Progress survives a reload mid-walkthrough (Desktop and Mobile)

**File:** `e2e/onboarding/persistence.spec.ts`

**Steps:**

1. Advance to screen 3, reload the page

   - expect: Onboarding is shown again on screen 3 'Pick a start time' with progress value 3
   - expect: 'back' returns to screen 2

2. Click through to 'start', reload

   - expect: Onboarding is not shown; storage onboarding=false

#### 1.8. Instructions menu item re-opens onboarding from screen 1 (Desktop and Mobile)

**File:** `e2e/onboarding/reopen.spec.ts`

**Steps:**

1. Use diaryPage (onboarding completed). Open the nav menu (on Mobile use the menu control) and choose 'Instructions'

   - expect: Onboarding opens on screen 1 (onboardingStep reset to 0)
   - expect: Completing it with 'start' closes it again
   - expect: Existing diary data (diaries) is unchanged

#### 1.9. Spotlight and modal position follow the screen (Desktop and Mobile)

**File:** `e2e/onboarding/spotlight.spec.ts`

**Steps:**

1. On each screen read CSS custom properties --spotlight1-x, --spotlight1-y, --spotlight-size and --modal-y-pos on #dialog

   - expect: Values match config: screen1 50/50/100%, screen2 50/6/15%, screen3 50/40/40% and modal top 220px, screen4 50/70/35% and -290px, screen5 86/7/9%
   - expect: Modal top resets to 0 on screens without modalTop
   - expect: Dialog content is fully inside the viewport and 'next'/'skip' are reachable on a 390x844 viewport on every screen (take a screenshot per screen and compare for Desktop vs Mobile layout)

#### 1.10. Screen 4 opens the activity panel and leaving it closes it (Desktop and Mobile)

**File:** `e2e/onboarding/panel.spec.ts`

**Steps:**

1. Advance to screen 4, then click 'next' and then go back to screen 3

   - expect: Activity panel is shown while on screen 4
   - expect: Panel is hidden on screens 3 and 5 (HIDE_PANEL dispatched)
   - expect: No Entry is created by this

#### 1.11. Keyboard-only operation (Desktop)

**File:** `e2e/onboarding/keyboard.spec.ts`

**Steps:**

1. Load fresh, press Tab and observe where focus lands; activate 'next' with Enter and Space; Shift+Tab to 'back'; finish with 'start' using Enter

   - expect: Focus is inside the dialog and cannot leave it (modal) - see Findings on initial focus
   - expect: Enter and Space both advance; focus remains on a control after the screen re-renders (see Findings)
   - expect: Tab order: back, next, skip
   - expect: Keyboard shortcuts of the diary behind the dialog do not fire while it is open
   - expect: After finishing, focus returns to a sensible element (dialog returnFocus)

#### 1.12. Screen reader semantics (Desktop)

**File:** `e2e/onboarding/a11y.spec.ts`

**Steps:**

1. Take an accessibility snapshot on each screen

   - expect: dialog role with an accessible name or heading; progressbar exposes a meaningful value text (e.g. 'N of 5' matching the visual screen)
   - expect: Buttons are named 'back', 'next'/'start', 'skip'

#### 1.13. Corrupt or out-of-range persisted step is handled (Desktop)

**File:** `e2e/onboarding/bad-state.spec.ts`

**Steps:**

1. Before load set localStorage state to onboarding=true with onboardingStep=99, then load; repeat with onboardingStep=-1, 1.5 and with onboarding='yes'

   - expect: No uncaught exception and no blank dialog; invalid values are rejected by persistence validation and onboarding starts at screen 1
   - expect: For the in-shape-but-out-of-range value 99, the app must not crash (see Findings: render reads steps[99])

#### 1.14. Resize between Desktop and Mobile mid-walkthrough (Both)

**File:** `e2e/onboarding/resize.spec.ts`

**Steps:**

1. Start at Desktop, advance to screen 3, resize to 390x844, then back to 1280x800

   - expect: Same screen and progress retained; layout re-adapts; dialog remains open and operable; spotlight still sits on the intended area

## Findings

Recorded by the planner while exploring the live app on desktop (mobile was read from code only). Items marked **bug?** will make the matching scenario fail until the app changes.

1. **bug?** Progress label is off by one. `onboarding.js` passes `step: onboardingStep` (zero-based) to `onboarding.progress`, so screen 1 reads "0 of 5" and the last screen "4 of 5". The `<progress value>` is correct. Scenarios 1.1 and 1.2 should assert on `value`, not the label, until this is fixed.
2. **Question for the owner:** "skip" and Escape both dismiss onboarding from any screen (`DISMISS_ONBOARDING`). The onboarding README does not mention either. The plan treats this as intended (1.5, 1.6); confirm.
3. **bug?** No focus management. After load `document.activeElement` is `BODY`, and every next/back re-renders `innerHTML`, destroying the focused button, so focus falls back to `BODY` on each screen. Scenario 1.11 (keyboard-only) expects focus to stay on a control and will fail.
4. **a11y:** the progress text is nested inside `<progress>`, with no `aria-label`/`aria-valuetext`, so screen readers get the wrong "N of 5" (with finding 1). The dialog also has no accessible name. Scenario 1.12.
5. **bug?** No upper bound on `NEXT_INSTRUCTION`, and persistence only requires `onboardingStep` to be a non-negative integer. A stored step of 99 would make `render()` destructure `steps[99]` (undefined) and throw. Unconfirmed; scenario 1.13.
6. **Testability:** the step title has no stable selector (only `el-onboarding h4`). Stable ones are `el-onboarding`, `[data-next]`, `[data-back]`, `#onboarding-progress`, `#dialog [data-close]`.
7. **Unverified:** spotlight and `modalTop` values (scenario 1.9) are asserted from config, not seen. `modalTop` is a fixed 220px on screen 3 and -290px on screen 4, which may push content off a 390x844 viewport. Mobile was not exercised in a browser.
8. `general.instructions` in `config.json` is not read anywhere in `src/`, so there is nothing to test about switching onboarding off.
9. Done later (#517, `variants.spec.ts`): forced colours (walkthrough operable, "next" keeps an edge), reduced motion (operable, and the dialog's slide and spotlight fade stop: fixed in #518), and study text in another language (only an English catalogue exists, so long German and Japanese text through the config; a long text used to run off the screen on a screen that shifts the dialog, fixed in #519: the shift is now the config's, or less when the dialog is too tall to move that far and stay on screen).

## Status after writing the specs (#378)

- Findings 1 (label), 3 (focus) and 5 (step past the end) were fixed in #377; the specs for them pass. Skip and Escape are confirmed intended (finding 2).
- **10. Screen 4 did not open the details panel.** `config.json` said `"showPanel": "activity"` after commit bfab1b1 renamed the panel to `details`. Fixed in #379 (config now says `details`); scenario 1.10 is a passing spec in `e2e/onboarding/panel.spec.ts`. (The plan's claim that it opens "the activity panel" came from reading the config, not from watching the app.)
- **1.12** (finding 4, progress and dialog accessible names) was fixed in #386; both are specs in `e2e/onboarding/a11y.spec.ts`.
- **1.13:** persistence validates each key on its own, so a bad `onboarding` flag with a good `onboardingStep` keeps the step (the spec asserts that).
- **1.11:** Tab can wrap round to the browser's own controls past a native modal, so the spec asserts focus never lands on the page _behind_ the dialog, not that it never leaves `#dialog`.
- 1.9's per-screen screenshot comparison was not written, on purpose: pixel baselines vary by platform and font. The spec checks the CSS values and that "next" and "skip" are inside the viewport, and `variants.spec.ts` (#517) asserts that the dialog and both buttons are inside the viewport on every screen, desktop and phone, once the dialog has finished sliding.
- **11. Dismissing from the panel screen left the panel open.** Escape and skip on "Add activity details" closed the dialog but not the details panel. Fixed in #381 (the `uipanel` reducer clears on `DISMISS_ONBOARDING`); both paths are specs in `e2e/onboarding/dismiss.spec.ts`.
