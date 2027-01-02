# Flow: Questionnaire gate

Applies only when the study sets `general.questionnaire.url` (which needs server accounts, see [ADR 0012](../../adr/0012-questionnaire-is-a-separate-app-sharing-the-backend.md)). With the setting absent, nothing here exists and the diary behaves as in the other flows.

## Trigger

A Respondent logs in, or the page is reloaded with a login still valid. The diary asks the backend (`GET /progress?experimentID=…`, with the login token) how far they are with the questionnaire, and shows a **blocking dialog** until the answer lets them in.

## States

1. **Checking**: "Checking your questionnaire…" and a Log out button. The diary is not drawn behind the dialog.
2. **Not started**: says the questionnaire must be completed before the diary, with a **Start the questionnaire** button and a Log out button.
3. **In progress**: the same words, with **Continue the questionnaire**.
4. **Submitted**: no dialog. The diary opens as usual, now and at every later login.
5. **Ineligible**: a thank-you, no diary and no button except Log out. The Respondent's answers showed they cannot take part.
6. **Cannot check** (no network, a server error, or any answer the diary does not understand): "We could not check your questionnaire. Check your connection and try again.", **Try again** and Log out. The Respondent is never let through on a failed check.

## Behaviour

- The dialog cannot be dismissed (no close button, Escape does nothing), like the login dialog, and the nav bar, timelines and onboarding are hidden behind it: on a shared device what is behind it would be someone else's diary.
- **Start** and **Continue** open the questionnaire in the **same tab** at `<questionnaire url>#token=<login token>`. The token is in the URL fragment only, so it is never sent to the questionnaire's host, and it is not in the page's markup. The questionnaire removes it from the address bar itself.
- The gate's link names no form, so it is always the main (before-diary) questionnaire. A post-day questionnaire is a separate record (`form=after_day`, see [submit-redirect](submit-redirect.md)); `GET /progress` does not read it, so it never blocks the gate.
- When the Respondent comes back from the questionnaire the diary checks again (the page loads afresh), so a submitted questionnaire lets them straight in.
- Visiting the page again while `in progress` or `not started` shows the dialog again; the check repeats at each login and each reload.
- Log out works in every state and goes through the normal logout (sending anything unsent first).
- Every word is in the message catalogue (`questionnaire.gate.*`).

## Accessibility

The dialog is a native `<dialog>` with a heading; the message is in a `role="status"` region so a change (checking to not started, or an error) is announced; buttons are real buttons, at least 44px high; the first button takes focus when the dialog opens.

## Baseline behaviour without JavaScript

Not applicable: with accounts on there is no no-JS diary page ([navigate](navigate.md)), so there is nothing to gate.
