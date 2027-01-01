# Accessibility audit

Record of the audit for issue #504. It says what was checked, what was found and what has not been checked yet. The specs in `e2e/` already check roles, names, ids and keyboard order; this is the first pass with an automated audit. Update it as the rest is done.

## Automated audit (axe-core 4.10, 2027-01-01)

Run over the views below with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice`, in Chromium, on a desktop window and on a phone (Pixel 7). axe was injected from a throwaway Playwright spec that was not committed; it is not a dependency of the project.

| View                      | Desktop                        | Phone       |
| ------------------------- | ------------------------------ | ----------- |
| Onboarding dialog         | no findings                    | no findings |
| Diary, no Entries         | 1 (heading)                    | 1 (heading) |
| Diary with an Entry       | 1 (heading)                    | not run     |
| Details panel open        | no findings                    | not run     |
| Activity list open        | 1 (contrast, fixed, see below) | not run     |
| Date picker               | no findings                    | no findings |
| View-only (completed) day | 1 (heading)                    | 1 (heading) |

### Findings

1. **No level-one heading** (`page-has-heading-one`, moderate, best practice). Every diary view except the onboarding dialog. Filed as #543 and fixed there: a visually hidden `<h1>` ("Time use diary") in `<el-dynamic-timeline>`.
2. **Danger red too dark on the details panel** (`color-contrast`, serious): `#d11919` on the panel's `#272729`, 2.74:1 against 4.5:1. axe reported it only once, with the Activity list open, and the first version of this record guessed at the list's backdrop. That was wrong: the computed colours are the same with the list open and closed, and it shows on screen. The same red was on the confirm-delete and leave-discard buttons and the panel's error text. Filed as #546 and fixed there: the panel takes a lighter red (`--color-danger-on-dark`, `#ff6b6b`, about 5.4:1); axe reports nothing on the panel or on the confirm-delete step afterwards.

Nothing else was reported: names, roles, ARIA attribute values, `aria-haspopup="dialog"` on the Activity field, duplicate ids, landmarks and focusable-element rules all pass on these views.

## Second automated pass (axe-core 4.10, 2027-01-01)

The same tags and browsers, over the views the first pass did not reach, after #543 and #546 were merged.

| View                                                     | Desktop     | Phone             |
| -------------------------------------------------------- | ----------- | ----------------- |
| Thank-you view after a submitted day (5-day study)       | no findings | no findings       |
| Keyboard shortcuts dialog                                | no findings | no findings       |
| Reset ("Clear this day") dialog                          | no findings | no findings       |
| Menu items "Instructions" and "About this study" clicked | no findings | no findings       |
| Diary checks panel                                       | no findings | no findings       |
| "Are you sure?" confirmation                             | no findings | no findings       |
| Unsaved-changes prompt in the panel                      | no findings | n/a               |
| Delete confirmation in the panel                         | no findings | n/a               |
| Details panel open on a new block                        | no findings | no findings       |
| Activity list open                                       | not run     | 1 (heading order) |
| Login dialog (server accounts on, backend unreachable)   | no findings | no findings       |

### Findings

3. **Activity list category headings skip a level** (`heading-order`, moderate, best practice): the accordion's `<h3>` follows the page's `<h1>` (#543) with no `<h2>`. The markup is the same on desktop, so it applies there too. Filed as #550 and fixed there: the category headings are `<h2>`; axe reports nothing on the open list on desktop or phone, and the title size and heading height are unchanged.

### Not reached, and why

- **"View stats" and "About this study"** in the menu are items with no handler (`navbar.js` `MENU_ITEMS` gives them no `buttonClass`, and nothing listens on them), so there is no view to audit. On the phone the drawer click did not land on "View stats". They are deliberate placeholders (confirmed by the project owner), so nothing is filed; audit them when they are built. Until then they are focusable controls that do nothing.
- **The Activity list on desktop** was covered by the first pass, before the level-one heading existed, so it did not show the heading-order report. Re-run after #550: clean.

## Target size

The slots are the known exception to WCAG 2.2 AA 2.5.8 Target Size (Minimum): 20px along the time axis at the default zoom, under 24px. It is accepted, with the reasons and the ways round it, in `docs/design/flows/create-entry.md` (Accessibility). axe's `target-size` rule reported nothing on these views; that does not clear the exception, which is a design decision. Any later audit should name it rather than treat it as new.

## Not checked yet

These need a person with a screen reader, and stay open under #504:

- The day dialog that opens by itself under `fixed` and `weekday_weekend` (#554): what a screen reader says as it opens straight after onboarding or on a returning Respondent's first load (the dialog's name "Choose a day", the line "Choose the day you are filling in", where focus lands). It is the ordinary date dialog, whose automated axe pass is clean, but this arrival is new.
- A manual pass with NVDA on Windows, and VoiceOver on an iPad or iPhone if possible: create an Entry, edit it, move and resize it by keyboard, change day, complete a day.
- The Activity picker's announcements while arrowing through Categories and Activities (`aria-activedescendant`, #113, #203).
- Views no automated run has reached: the no-JS diary (served by the backend), the login dialog's error and signed-in states, the sync notice, the questionnaire dialog, and every state that needs a moving pointer (a block being dragged or resized).
- Colour contrast of states axe cannot see (hover, focus, the provisional block while dragging).
- Forced-colours mode, 200% text size and reflow at 320px.
