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

  // #422: the flow exposes the selected Entry and shows its edge handles.
  test.fixme('is exposed as selected and shows its handles (#422)', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await openEntryAt(diaryPage, '06:10');

    await expect(entryButton(diaryPage, '06:00', '06:30')).toHaveAttribute('aria-pressed', 'true');
    await expect(diaryPage.locator('el-horizontal-timeline .resize-handle')).toHaveCount(2);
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
