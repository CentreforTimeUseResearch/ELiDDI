# Accessibility audit

Record of the audit for issue #504. It says what was checked, what was found and what has not been checked yet. The specs in `e2e/` already check roles, names, ids and keyboard order; this is the first pass with an automated audit. Update it as the rest is done.

## Automated audit (axe-core 4.10, 2027-01-01)

Run over the views below with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice`, in Chromium, on a desktop window and on a phone (Pixel 7). axe was injected from a throwaway Playwright spec that was not committed; it is not a dependency of the project.

| View                      | Desktop                 | Phone       |
| ------------------------- | ----------------------- | ----------- |
| Onboarding dialog         | no findings             | no findings |
| Diary, no Entries         | 1 (heading)             | 1 (heading) |
| Diary with an Entry       | 1 (heading)             | not run     |
| Details panel open        | no findings             | not run     |
| Activity list open        | 1 (contrast, see below) | not run     |
| Date picker               | no findings             | no findings |
| View-only (completed) day | 1 (heading)             | 1 (heading) |

### Findings

1. **No level-one heading** (`page-has-heading-one`, moderate, best practice). Every diary view except the onboarding dialog. Filed as #543 and fixed there: a visually hidden `<h1>` ("Time use diary") in `<el-dynamic-timeline>`.
2. **Delete button contrast** (`color-contrast`, serious): red `#d11919` on `#272729`, 2.74:1 against 4.5:1. Reported only while the Activity list is open over the panel. With the panel open and the list closed the same button passes, so this is probably the list's backdrop dimming the button rather than the button's own colours. **Not confirmed.** Check it by looking at the button with the list open and with it closed, then file it if the colours are the button's own.

Nothing else was reported: names, roles, ARIA attribute values, `aria-haspopup="dialog"` on the Activity field, duplicate ids, landmarks and focusable-element rules all pass on these views.

## Target size

The slots are the known exception to WCAG 2.2 AA 2.5.8 Target Size (Minimum): 20px along the time axis at the default zoom, under 24px. It is accepted, with the reasons and the ways round it, in `docs/design/flows/create-entry.md` (Accessibility). axe's `target-size` rule reported nothing on these views; that does not clear the exception, which is a design decision. Any later audit should name it rather than treat it as new.

## Not checked yet

These need a person with a screen reader, and stay open under #504:

- A manual pass with NVDA on Windows, and VoiceOver on an iPad or iPhone if possible: create an Entry, edit it, move and resize it by keyboard, change day, complete a day.
- The Activity picker's announcements while arrowing through Categories and Activities (`aria-activedescendant`, #113, #203).
- Views the automated run did not reach: the thank-you view after a submitted day, the login dialog (server accounts), the validation panel, the unsaved-changes prompt, the phone with the details panel and the Activity list open, and the no-JS diary.
- Colour contrast of states axe cannot see (hover, focus, the provisional block while dragging).
- Forced-colours mode, 200% text size and reflow at 320px.
