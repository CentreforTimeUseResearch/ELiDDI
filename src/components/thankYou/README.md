# Thank-you view (`el-thank-you`)

[← Back to root README](../../../README.md)

---

## What it does

The diary's own screen after a submitted day, when the study's `general.redirect_after_day` is `thank_you_page` (or an `url` / `questionnaire` redirect has nowhere to go). It stands in for the timelines and says how many of the study's days are done:

- **Days remain:** "You have completed 1 of 5 days." and "4 days left.", with a **Back to the diary** button.
- **All days done:** "You have completed all 5 days. Thank you." (a one-day study: "You have completed your day. Thank you."), no button back, and a **Log out** button when the study has server accounts.

Behaviour is specified in [the submit-redirect flow](../../../docs/design/flows/submit-redirect.md) and [ADR 0013](../../../docs/adr/0013-redirect-after-a-submitted-day.md). Terminology (Diary, Respondent, Completed days) follows [CONTEXT.md](../../../CONTEXT.md).

## Custom element

`<el-thank-you>` — no attributes or props. [DynamicTimelineUI](../dynamicTimelineUI/README.md) mounts one beside the timelines and, while it is showing, hides everything but the dialogs (`data-thank-you` on the host).

## Opening and closing

Through the store's `uipanel`, value `THANK_YOU_PANEL` (`'thank-you'`), which the [validation panel](../validationPanel/README.md) sets after a successful submission when `chooseDestination` ([src/submission](../../submission/README.md)) says `thank-you`. `uipanel` is not saved, so the view shows **once**: reloading, or opening the page later, shows the diary.

- The view is drawn each time it opens, from the store's diaries and `diaryDays()`; the counts come from [`src/utils/completedDays.js`](../../utils/completedDays.js) and never exceed `diary_days`.
- Focus moves to the heading when it opens, and the heading, count and remaining days are announced politely.
- **Back to the diary** dispatches `HIDE_PANEL` and puts focus on the nav bar's day button.

## Accessibility

A `region` named by its heading; the status is text, never colour; both buttons are real buttons at least 44px high.

Every word is in the message catalogue (`thankYou.*`, with explicit `.one` / `.other` plurals).
