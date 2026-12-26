import { type Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  clickAt,
  paint,
  panel,
  draftHandles,
  expectPanelTimes,
  savedEntries,
} from './helpers';

// docs/design/flows/create-entry.md, state 8: Escape, Cancel or dismissing the
// panel removes the provisional block; the Diary is unchanged. The panel has no
// Cancel button, only the chevron at its top (no accessible name yet, #399).
const closeButton = (page: Page) => panel(page).locator('[data-openCloseButton]');
const leavePrompt = (page: Page) =>
  panel(page).getByRole('group', { name: 'You have unsaved changes to this entry.' });

async function chooseFirstActivity(page: Page) {
  await panel(page).locator('[role="combobox"]').click();
  await panel(page).locator('.activity-button').first().click();
}

async function expectNothingLeftBehind(page: Page) {
  await expect(panel(page)).not.toHaveClass(/active/);
  await expect(draftHandles(page)).toHaveCount(0);
  expect(await savedEntries(page)).toEqual([]);
}

test.describe('cancelling a new Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse gesture; touch has its own specs');

  test('the chevron removes a block nothing was chosen for, without asking', async ({
    diaryPage,
  }) => {
    await paint(diaryPage, '06:00', '07:00');
    await expectPanelTimes(diaryPage, '06:00', '07:10');

    await closeButton(diaryPage).click();

    await expect(leavePrompt(diaryPage)).toBeHidden();
    await expectNothingLeftBehind(diaryPage);
  });

  test.describe('with an Activity already chosen', () => {
    test.beforeEach(async ({ diaryPage }) => {
      await clickAt(diaryPage, '06:00');
      await chooseFirstActivity(diaryPage);
      await closeButton(diaryPage).click();
      await expect(leavePrompt(diaryPage)).toBeVisible();
    });

    test('Keep editing goes back to the panel, as it was', async ({ diaryPage }) => {
      await leavePrompt(diaryPage).getByRole('button', { name: 'Keep editing' }).click();

      await expect(leavePrompt(diaryPage)).toBeHidden();
      await expectPanelTimes(diaryPage, '06:00', '06:30');
      await expect(panel(diaryPage).locator('[role="combobox"]')).not.toHaveValue('');
      await expect(draftHandles(diaryPage)).toHaveCount(2);
    });

    test('Discard removes the block and saves nothing', async ({ diaryPage }) => {
      await leavePrompt(diaryPage).getByRole('button', { name: 'Discard' }).click();

      await expectNothingLeftBehind(diaryPage);
    });

    test('Save makes it an Entry', async ({ diaryPage }) => {
      await leavePrompt(diaryPage).getByRole('button', { name: 'Save' }).click();

      await expect(panel(diaryPage)).not.toHaveClass(/active/);
      const entries = await savedEntries(diaryPage);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ startOffsetMins: 120, endOffsetMins: 150 });
    });
  });
});

// Escape should cancel in one press, wherever focus is (#396). Today it does
// nothing with focus on the timeline, and from the Activity field the first
// press only closes the list (the list opens when the field takes focus). From
// a time field, with the list closed, one press works.
test.describe('Escape cancels a new Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a keyboard path; the mobile project has no keyboard');

  test.fixme('with focus on the timeline after a click (#396)', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await expectPanelTimes(diaryPage, '06:00', '06:30');

    await diaryPage.keyboard.press('Escape');

    await expectNothingLeftBehind(diaryPage);
  });

  test.fixme('from the Activity field, in one press (#396)', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await panel(diaryPage).locator('[role="combobox"]').focus();

    await diaryPage.keyboard.press('Escape');

    await expectNothingLeftBehind(diaryPage);
  });

  test('from a time field', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await panel(diaryPage).locator('#startTime').focus();

    await diaryPage.keyboard.press('Escape');

    await expectNothingLeftBehind(diaryPage);
  });
});
