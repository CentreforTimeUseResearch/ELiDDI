import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  saveButton,
  savedEntries,
  saveEntryAt,
  openEntryAt,
  editTime,
  expectPanelTimes,
} from './helpers';

// docs/design/flows/edit-entry.md, "Validation".
test.describe('an invalid edit', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'typing into fields; the phone layout has its own specs');

  const error = (page: import('@playwright/test').Page) => panel(page).locator('.entry-error');

  test('an end under 10 minutes after the start is explained and Save waits', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');

    await editTime(diaryPage, 'end', '06:05');

    await expect(
      panel(diaryPage)
        .getByText(/at least 10 minutes/)
        .first()
    ).toBeVisible();
    await expect(saveButton(diaryPage)).toHaveAttribute('aria-disabled', 'true');

    await editTime(diaryPage, 'end', '06:30');

    await expect(saveButton(diaryPage)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('an end over the next Entry is refused at Save, naming that Entry', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');
    await openEntryAt(diaryPage, '06:10');
    const before = await savedEntries(diaryPage);

    await editTime(diaryPage, 'end', '07:10');
    await saveButton(diaryPage).click();

    await expect(error(diaryPage)).toContainText(
      'This overlaps with your existing "sleeping" entry'
    );
    await expect(error(diaryPage)).toContainText('07:00–07:30');
    await expectPanelTimes(diaryPage, '06:00', '07:10');
    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  // #430: a future end is saved when the field's value is set directly.
  test.fixme('an end after now is refused at Save and nothing is stored (#430)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');
    const before = await savedEntries(diaryPage);

    await editTime(diaryPage, 'end', '18:30');
    await saveButton(diaryPage).click();

    await expect(panel(diaryPage)).toHaveClass(/active/);
    await expect(
      panel(diaryPage)
        .getByText(/cannot be in the future/)
        .first()
    ).toBeVisible();
    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  // #423: the flow says Save is disabled while a problem shows.
  test.fixme('an end over the next Entry or after now disables Save (#423)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');
    await openEntryAt(diaryPage, '06:10');

    await editTime(diaryPage, 'end', '07:10');
    await expect(saveButton(diaryPage)).toHaveAttribute('aria-disabled', 'true');

    await editTime(diaryPage, 'end', '18:30');
    await expect(saveButton(diaryPage)).toHaveAttribute('aria-disabled', 'true');
  });
});
