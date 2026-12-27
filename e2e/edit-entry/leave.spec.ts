import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  closeButton,
  savedEntries,
  saveEntryAt,
  entryButton,
  openEntryAt,
  editTime,
  expectPanelTimes,
  leavePrompt,
} from './helpers';
import { clickAt } from '../create-entry/helpers';

// docs/design/flows/edit-entry.md, "Cancelling and switching": leaving an
// edited panel asks first, and the safe answer ("Keep editing") is focused.
test.describe('leaving an edited Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse and keyboard; the phone layout has its own specs');

  const keep = (page: Page) => leavePrompt(page).locator('.btn-leave-keep');
  const discard = (page: Page) => leavePrompt(page).locator('.btn-leave-discard');
  const saveAndLeave = (page: Page) => leavePrompt(page).locator('.btn-leave-save');
  const ends = async (page: Page) =>
    (await savedEntries(page)).map((entry) => entry.endOffsetMins).sort();

  /** An Entry 06:00-06:30 open with its end edited to 06:50, not saved. */
  async function editedEntry(page: Page) {
    await saveEntryAt(page, '06:00');
    await openEntryAt(page, '06:10');
    await editTime(page, 'end', '06:50');
  }

  test.describe('by clicking elsewhere', () => {
    test('asks first, and "Keep editing" returns with the edit intact', async ({ diaryPage }) => {
      await editedEntry(diaryPage);

      await clickAt(diaryPage, '09:00');

      await expect(leavePrompt(diaryPage)).toBeVisible();
      await expect(keep(diaryPage)).toBeFocused();
      await keep(diaryPage).click();
      await expect(leavePrompt(diaryPage)).toBeHidden();
      await expectPanelTimes(diaryPage, '06:00', '06:50');
      expect(await ends(diaryPage)).toEqual([150]);
    });

    test('"Discard" drops the edit and opens the block clicked', async ({ diaryPage }) => {
      await editedEntry(diaryPage);

      await clickAt(diaryPage, '09:00');
      await discard(diaryPage).click();

      await expectPanelTimes(diaryPage, '09:00', '09:30');
      expect(await ends(diaryPage)).toEqual([150]);
    });

    test('"Save" saves the edit, then opens the block clicked', async ({ diaryPage }) => {
      await editedEntry(diaryPage);

      await clickAt(diaryPage, '09:00');
      await saveAndLeave(diaryPage).click();

      await expectPanelTimes(diaryPage, '09:00', '09:30');
      expect(await ends(diaryPage)).toEqual([170]);
    });

    test('with nothing changed, another Entry opens with no question', async ({ diaryPage }) => {
      await saveEntryAt(diaryPage, '06:00');
      await saveEntryAt(diaryPage, '07:00');
      await openEntryAt(diaryPage, '06:10');

      await openEntryAt(diaryPage, '07:10');

      await expectPanelTimes(diaryPage, '07:00', '07:30');
      await expect(leavePrompt(diaryPage)).toBeHidden();
    });
  });

  test.describe('by closing the panel', () => {
    test('Escape and the chevron close a clean panel without asking', async ({ diaryPage }) => {
      await saveEntryAt(diaryPage, '06:00');
      // opened by keyboard, so focus is in the panel and it hears Escape (#421: not so after a click)
      await entryButton(diaryPage, '06:00', '06:30').focus();
      await diaryPage.keyboard.press('Enter');
      await expect(panel(diaryPage)).toHaveClass(/active/);

      // the first Escape closes the Activity list if it is open (#396), the next the panel
      await diaryPage.keyboard.press('Escape');
      if (await panel(diaryPage).evaluate((el) => el.classList.contains('active'))) {
        await diaryPage.keyboard.press('Escape');
      }
      await expect(panel(diaryPage)).not.toHaveClass(/active/);

      await openEntryAt(diaryPage, '06:10');
      await closeButton(diaryPage).click();
      await expect(panel(diaryPage)).not.toHaveClass(/active/);
      await expect(leavePrompt(diaryPage)).toBeHidden();
      expect(await ends(diaryPage)).toEqual([150]);
    });

    // #421: after a click the panel does not take focus, so Escape does nothing
    test.fixme('Escape closes a panel opened with a click (#421)', async ({ diaryPage }) => {
      await saveEntryAt(diaryPage, '06:00');
      await openEntryAt(diaryPage, '06:10');

      await diaryPage.keyboard.press('Escape');
      if (await panel(diaryPage).evaluate((el) => el.classList.contains('active'))) {
        await diaryPage.keyboard.press('Escape');
      }

      await expect(panel(diaryPage)).not.toHaveClass(/active/);
    });

    test('on an edited panel they ask, and each answer does what it says', async ({
      diaryPage,
    }) => {
      await editedEntry(diaryPage);

      await closeButton(diaryPage).click();
      await expect(leavePrompt(diaryPage)).toBeVisible();
      await keep(diaryPage).click();
      await expectPanelTimes(diaryPage, '06:00', '06:50');

      await closeButton(diaryPage).click();
      await discard(diaryPage).click();
      await expect(panel(diaryPage)).not.toHaveClass(/active/);
      expect(await ends(diaryPage)).toEqual([150]);

      await openEntryAt(diaryPage, '06:10');
      await editTime(diaryPage, 'end', '06:50');
      await closeButton(diaryPage).click();
      await saveAndLeave(diaryPage).click();
      await expect(panel(diaryPage)).not.toHaveClass(/active/);
      expect(await ends(diaryPage)).toEqual([170]);
    });
  });

  test('changing the day asks first, and "Keep editing" stays on the day', async ({
    diaryPage,
  }) => {
    await editedEntry(diaryPage);

    await diaryPage
      .getByRole('button', { name: /^Previous day/ })
      .first()
      .click();

    await expect(leavePrompt(diaryPage)).toBeVisible();
    await keep(diaryPage).click();
    await expectPanelTimes(diaryPage, '06:00', '06:50');
    await expect(diaryPage.getByRole('button', { name: /^Previous day/ }).first()).toBeVisible();
  });
});
