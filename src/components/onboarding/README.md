# Onboarding (`el-onboarding`)

[← Back to root README](../../../README.md)

---

## What it does

Renders a guided-tour step, one at a time, from `GLOBALS.DATA.instructions` (see `config/config.json`). It's mounted inside an [`<el-dialog>`](../dialogWidget/README.md) by [DynamicTimelineUI](../dynamicTimelineUI/README.md), and can also spotlight a specific area of the screen or open a particular panel while a given step is showing.

## Custom element

`<el-onboarding>`

## Props

| Prop                        | Type     | Purpose                                                                                                      |
| --------------------------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| `moveSpotlight(x, y, size)` | function | Forwarded to the hosting DialogWidget's own `moveSpotlight` (see [DialogWidget](../dialogWidget/README.md)). |
| `moveModalTop(y)`           | function | Forwarded to the hosting DialogWidget's `moveModalTop`.                                                      |

## Store interaction

- Re-renders on every store change while `onboarding` is true (subscribes to the whole store, not a specific slice).
- Reads `onboardingStep` and `uipanel` to decide what to show and whether the step's config wants a particular panel open (`showPanel` in the instruction data) — dispatching `SHOW_PANEL`/`HIDE_PANEL` to match.
- Dispatches `NEXT_INSTRUCTION`/`PREVIOUS_INSTRUCTION` (Next/Back buttons) and `DISMISS_ONBOARDING` (Next on the final step).

## Behaviour notes

- Each instruction entry in the config can carry `title`, `text`, `spotlight` (an `[x, y, size]` triple), `modalTop`, and `showPanel` — see `config/config.json`'s `instructions` array (documented in `json_schema.md`).
- `onboardingStep` is clamped to `>= 0` on "back". The last step's Next button dispatches `DISMISS_ONBOARDING` instead of `NEXT_INSTRUCTION`, so the reducer never counts past the end by itself, but a saved step past the end (an edited config, a damaged save) is possible, so `render()` shows the last screen in that case rather than throwing.
- The progress text counts from 1 (`1 of 5`); `onboardingStep` itself is zero-based.
- Every render replaces the markup, which would drop focus to `<body>`. The "next" button has `autofocus` (the dialog opens with focus on it), and a render that happens while focus is inside the component puts it back on the matching button: "back" stays on "back", falling back to "next" when "back" is gone (first screen). A render triggered while focus is elsewhere leaves focus alone.
- Skip (the dialog's close button) and Escape dismiss onboarding from any screen; this is intended.

---

[← Back to root README](../../../README.md)
