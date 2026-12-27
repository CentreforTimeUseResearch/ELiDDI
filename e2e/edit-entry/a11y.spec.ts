import { test, expect } from '../fixtures';
import { EVENING, panel, saveEntryAt, entryButton, openEntryAt, saveButton } from './helpers';

// docs/design/flows/edit-entry.md, Accessibility and focus.
test.describe('an Entry opened with the pointer', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse click; taps have their own specs');

  // #421: the flow moves focus into the panel on open and back to the Entry on close.
  test.fixme('focus moves into the panel, and back to the Entry after Save (#421)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');

    await openEntryAt(diaryPage, '06:10');
    await expect(panel(diaryPage).locator('[role="combobox"]')).toBeFocused();

    await saveButton(diaryPage).click();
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
