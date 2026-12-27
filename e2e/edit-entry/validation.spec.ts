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

  test('an end over the next Entry turns Save off, naming that Entry, until it is corrected (#423)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');
    await openEntryAt(diaryPage, '06:10');
    const before = await savedEntries(diaryPage);

    await editTime(diaryPage, 'end', '07:10');

    await expect(saveButton(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    const hint = panel(diaryPage).locator('.save-hint');
    await expect(hint).toContainText('This overlaps with your existing "sleeping" entry');
    await expect(hint).toContainText('07:00–07:30');
    await saveButton(diaryPage).click({ force: true });
    await expectPanelTimes(diaryPage, '06:00', '07:10');
    expect(await savedEntries(diaryPage)).toEqual(before);

    await editTime(diaryPage, 'end', '07:00'); // ends where the next one starts: no overlap
    await expect(saveButton(diaryPage)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(hint).toBeHidden();
  });

  test('an end after now turns Save off, says why, and nothing is stored (#430)', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await openEntryAt(diaryPage, '06:10');
    const before = await savedEntries(diaryPage);

    await editTime(diaryPage, 'end', '18:30');

    await expect(saveButton(diaryPage)).toHaveAttribute('aria-disabled', 'true');
    await expect(panel(diaryPage).locator('.save-hint')).toHaveText(
      'An entry cannot end after the current time, 18:00'
    );
    // aria-disabled, not disabled: still focusable and pressable, and a press changes nothing
    await saveButton(diaryPage).click({ force: true });
    await expect(panel(diaryPage)).toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual(before);

    await editTime(diaryPage, 'end', '18:00'); // now itself is fine
    await expect(saveButton(diaryPage)).not.toHaveAttribute('aria-disabled', 'true');
  });
});
