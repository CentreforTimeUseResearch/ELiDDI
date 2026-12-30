import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  closeButton,
  saveEntryAt,
  entryButton,
  openEntryAt,
  saveButton,
} from './helpers';

// docs/design/flows/edit-entry.md, Accessibility and focus.
test.describe('an Entry opened with the pointer', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse click; taps have their own specs');

  // #421: the flow moves focus into the panel on open and back to the Entry on close.
  test('focus moves into the panel, and back to the Entry after Save (#421)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');

    await openEntryAt(diaryPage, '06:10');
    await expect(panel(diaryPage).locator('[role="combobox"]')).toBeFocused();

    await saveButton(diaryPage).click();
    await expect(entryButton(diaryPage, '06:00', '06:30')).toBeFocused();
  });

  test('closing without saving also returns focus to the Entry (#421)', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');

    await closeButton(diaryPage).click();

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(entryButton(diaryPage, '06:00', '06:30')).toBeFocused();
  });

  // #203: the Activity field promises a dialog popup, and the list it opens is one
  test('the Activity field and its list agree on the popup role (#203)', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');
    const field = panel(diaryPage).locator('[role="combobox"]');
    const list = panel(diaryPage).locator('.activity-picker-popover');

    await expect(field).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(list).toHaveAttribute('role', 'dialog');
    await field.click(); // opens the list: a closed popover is not in the accessibility tree
    await expect(list).toBeVisible();
    await expect(list).toHaveAccessibleName('What were you doing?');
    // aria-controls points at the one list, which exists
    const controlled = await field.getAttribute('aria-controls');
    await expect(diaryPage.locator(`[id="${controlled}"]`)).toHaveCount(1);
    await expect(list).toHaveAttribute('id', controlled!);
  });

  // #506: the field says whether its list is open, however the list was opened or closed
  test('the Activity field says when its list is open (#506)', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');
    const field = panel(diaryPage).locator('[role="combobox"]');
    const list = panel(diaryPage).locator('.activity-picker-popover');

    await field.click(); // the list may already be open from focus: make sure it is
    await expect(list).toBeVisible();
    await expect(field).toHaveAttribute('aria-expanded', 'true');

    await diaryPage.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(field).toHaveAttribute('aria-expanded', 'false');

    await field.click();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    await panel(diaryPage).locator('.activity-button').first().click(); // a choice closes it
    await expect(list).toBeHidden();
    await expect(field).toHaveAttribute('aria-expanded', 'false');
  });

  // #508: the chevron is the panel's Cancel: it has a name, and the first Tab stop in the panel
  test('the chevron is named for what it does, and comes before the Activity field (#508)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    const chevron = closeButton(diaryPage);
    await expect(chevron).toHaveAccessibleName('Open details');
    await expect(chevron).toHaveAttribute('aria-expanded', 'false');

    await openEntryAt(diaryPage, '06:10');
    await expect(chevron).toHaveAccessibleName('Close details');
    await expect(chevron).toHaveAttribute('aria-expanded', 'true');

    await diaryPage.keyboard.press('Shift+Tab'); // from the Activity field, which has focus
    await expect(chevron).toBeFocused();
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(chevron).toHaveAccessibleName('Open details');
  });

  test('is exposed as selected and shows its handles (#422)', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await openEntryAt(diaryPage, '06:10');

    await expect(entryButton(diaryPage, '06:00', '06:30')).toHaveAttribute('aria-current', 'true');
    await expect(diaryPage.locator('el-horizontal-timeline .resize-handle')).toHaveCount(2);
    await expect(entryButton(diaryPage, '06:00', '06:30')).toHaveClass(/selected/);
  });

  test('only the open Entry is selected, and the mark moves with the next one (#422)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');
    const first = entryButton(diaryPage, '06:00', '06:30');
    const second = entryButton(diaryPage, '07:00', '07:30');

    await openEntryAt(diaryPage, '06:10');
    await expect(first).toHaveAttribute('aria-current', 'true');
    await expect(second).not.toHaveAttribute('aria-current');

    await closeButton(diaryPage).click(); // nothing edited: no question
    await openEntryAt(diaryPage, '07:10');
    await expect(second).toHaveAttribute('aria-current', 'true');
    await expect(first).not.toHaveAttribute('aria-current');
    await expect(diaryPage.locator('el-horizontal-timeline .resize-handle')).toHaveCount(2);
  });

  test('stays marked after Save, and goes when a press lands elsewhere (#422)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');

    await saveButton(diaryPage).click();
    await expect(entryButton(diaryPage, '06:00', '06:30')).toHaveAttribute('aria-current', 'true');

    await diaryPage.mouse.click(5, 400); // empty page, not a Timeline
    await expect(entryButton(diaryPage, '06:00', '06:30')).not.toHaveAttribute('aria-current');
    await expect(diaryPage.locator('el-horizontal-timeline .resize-handle')).toHaveCount(0);
  });
});

test.describe('an Entry opened with the keyboard', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a keyboard');

  test('has the name the flow gives and Tab walks the panel in order', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    const entry = entryButton(diaryPage, '06:00', '06:30');
    await expect(entry).toHaveAccessibleName('sleeping, 06:00 to 06:30, Primary activity');

    await entry.focus();
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage).locator('[role="combobox"]')).toBeFocused();
    await expect(entry).toHaveAttribute('aria-current', 'true'); // selected by Enter too (#422)
    await diaryPage.keyboard.press('Escape'); // closes the Activity list, which is open by default

    // each time field is several tab stops, and how many depends on the browser build; keep one per field and stop at Delete
    const order: string[] = [];
    for (let stop = 0; stop < 40 && order.at(-1) !== 'btn-delete-btn'; stop++) {
      const id = await diaryPage.evaluate(() => {
        const active = document.activeElement as HTMLElement;
        return (
          active.id || active.className.split(' ').find((name) => name.startsWith('btn-')) || ''
        );
      });
      if (order.at(-1) !== id) {
        order.push(id);
      }
      await diaryPage.keyboard.press('Tab');
    }

    expect(order).toEqual([
      'activity-input_0',
      'startTime',
      'endTime',
      'timepicker-rest-of-day',
      'duration-hours',
      'duration-minutes',
      'btn-save-btn',
      'btn-delete-btn',
    ]);
  });
});
