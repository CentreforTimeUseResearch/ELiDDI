import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures';
import {
  RESTRICTED_URL,
  WEDNESDAY,
  seedDiaries,
  announcement,
  panel,
  viewOnlyNote,
} from './helpers';
import { pointAt, dragBody, entryButton } from '../../move-resize/helpers';

// docs/design/flows/navigate.md, "Completed Diaries are view-only": a completed day can be
// opened and read but no Entry on it can be created, changed, moved or deleted, by pointer
// or keyboard, and the Respondent is told why. Editing would return it to in progress and
// lift the lock. A day still in progress is not affected.
test.use({ baseURL: RESTRICTED_URL, clockAt: WEDNESDAY });

const CANNOT_CHANGE = 'This day is complete, so it cannot be changed.';

test.describe('a completed day', () => {
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  const stored = (page: Page) =>
    page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('state')!).state.diaries));

  test.beforeEach(async ({ diaryPage }) => {
    await seedDiaries(
      diaryPage,
      { '2026-06-15': { primary: [[120, 150]], status: 100 } },
      '2026-06-15'
    );
  });

  test('says in words above the timelines that it cannot be changed', async ({ diaryPage }) => {
    await expect(viewOnlyNote(diaryPage)).toHaveText(CANNOT_CHANGE);
    await expect(entryButton(diaryPage, '06:00', '06:30')).toBeVisible(); // it can be read
  });

  test('a click on an empty slot, or on the Entry, opens nothing and says why', async ({
    diaryPage,
  }) => {
    const before = await stored(diaryPage);

    const slot = await pointAt(diaryPage, '09:00');
    await diaryPage.mouse.click(slot.x, slot.y);
    expect(await announcement(diaryPage)).toBe(CANNOT_CHANGE);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);

    const entry = await pointAt(diaryPage, '06:10');
    await diaryPage.mouse.click(entry.x, entry.y);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await stored(diaryPage)).toBe(before);
  });

  test('the Entry cannot be dragged', async ({ diaryPage }) => {
    const before = await stored(diaryPage);

    await dragBody(diaryPage, '06:10', '06:40');

    expect(await stored(diaryPage)).toBe(before);
    await expect(viewOnlyNote(diaryPage)).toBeVisible(); // the reason stays on the page
  });

  for (const key of ['Enter', 'Space', 'Delete', 'Backspace']) {
    test(`${key} on the Entry does nothing and says why`, async ({ diaryPage }) => {
      const before = await stored(diaryPage);
      await entryButton(diaryPage, '06:00', '06:30').focus();

      await diaryPage.keyboard.press(key);

      expect(await announcement(diaryPage)).toBe(CANNOT_CHANGE);
      await expect(panel(diaryPage)).not.toHaveClass(/active/);
      await expect(diaryPage.locator('.keyboard-status', { hasText: 'Grabbed' })).toHaveCount(0);
      expect(await stored(diaryPage)).toBe(before);
    });
  }

  test('Enter on an empty slot makes no block', async ({ diaryPage }) => {
    await entryButton(diaryPage, '06:00', '06:30').focus();
    await diaryPage.keyboard.press('End'); // the last slot

    await diaryPage.keyboard.press('Enter');

    expect(await announcement(diaryPage)).toBe(CANNOT_CHANGE);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
  });

  test('Reset asks, then says it cannot be done, and the Entry stays', async ({ diaryPage }) => {
    const before = await stored(diaryPage);
    await diaryPage.locator('.reset-diary-button:visible').first().click();
    const dialog = diaryPage.getByRole('dialog', { name: 'Clear this day' });

    await dialog.getByRole('button', { name: 'Clear this day' }).click();

    expect(await announcement(diaryPage)).toBe('This day is complete, so it cannot be reset.');
    expect(await stored(diaryPage)).toBe(before);
  });
});

test.describe('a day still in progress', () => {
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  test('can still be opened and changed', async ({ diaryPage }) => {
    await seedDiaries(
      diaryPage,
      { '2026-06-16': { primary: [[120, 150]], status: 0 } },
      '2026-06-16'
    );
    await expect(viewOnlyNote(diaryPage)).toBeHidden();

    await entryButton(diaryPage, '06:00', '06:30').focus();
    await diaryPage.keyboard.press('Enter');

    await expect(panel(diaryPage)).toHaveClass(/active/);
  });
});
