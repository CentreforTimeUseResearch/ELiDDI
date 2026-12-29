import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  saveEntryAt,
  entryButton,
  panel,
  focusedName,
  focusIsOnStopIn,
  rovingStop,
} from './helpers';

// docs/design/flows/keyboard-interaction.md, "Key map": [ and ] change Dimension (round
// the ends), the panel closing and focus following; , and . change the day and t goes
// to today, like Previous day, Next day and Today, never to a day that has not begun,
// focus staying at the same time of day. Only while a Timeline has focus: not with
// Ctrl, Alt or Meta, not as Shift+t, not in a text field, the activity list or the
// panel, and not while an Entry is grabbed.
test.describe('the shortcut keys', () => {
  test.use({ clockAt: EVENING });
  test.skip(
    ({ isMobile }) => isMobile,
    'a physical keyboard; the phone has no keyboard of its own'
  );

  const dimension = (page: Page) =>
    page
      .locator('[role="tab"][aria-selected="true"]')
      .textContent()
      .then((text) => text?.trim());
  const day = (page: Page) =>
    page.evaluate(() => JSON.parse(localStorage.getItem('state')!).state.currentDate);
  const SLEEPING = 'sleeping, 06:00 to 06:30, Primary activity';

  test.beforeEach(async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await diaryPage.keyboard.press('Escape'); // nothing selected
    await entryButton(diaryPage, '06:00', '06:30').focus();
  });

  test.describe('[ and ]', () => {
    test('go to the next and previous Dimension, and focus goes to its Timeline', async ({
      diaryPage,
    }) => {
      await diaryPage.keyboard.press(']');
      expect(await dimension(diaryPage)).toBe('Secondary activity');
      expect(await focusIsOnStopIn(diaryPage, 'Secondary activity')).toBe(true);

      await diaryPage.keyboard.press('[');
      expect(await dimension(diaryPage)).toBe('Primary activity');
      expect(await focusedName(diaryPage)).toBe(SLEEPING);
    });

    test('go round the ends of the list', async ({ diaryPage }) => {
      await diaryPage.keyboard.press('[');
      expect(await dimension(diaryPage)).toBe('Enjoyment');
      expect(await focusIsOnStopIn(diaryPage, 'Enjoyment')).toBe(true);

      await diaryPage.keyboard.press(']');
      expect(await dimension(diaryPage)).toBe('Primary activity');
      expect(await focusIsOnStopIn(diaryPage, 'Primary activity')).toBe(true);
    });

    test('close the details panel, as choosing a Dimension does', async ({ diaryPage }) => {
      await diaryPage.keyboard.press('Enter'); // opens the Entry
      await expect(panel(diaryPage)).toHaveClass(/active/);
      await entryButton(diaryPage, '06:00', '06:30').focus();

      await diaryPage.keyboard.press(']');

      await expect(panel(diaryPage)).not.toHaveClass(/active/);
      expect(await dimension(diaryPage)).toBe('Secondary activity');
    });
  });

  test.describe(', . and t', () => {
    test('change the day, leaving focus at the same time of day', async ({ diaryPage }) => {
      expect(await day(diaryPage)).toBe('2026-06-15');

      await diaryPage.keyboard.press(',');
      expect(await day(diaryPage)).toBe('2026-06-14');
      expect(await focusedName(diaryPage)).toBe('Add entry at 06:00, Primary activity'); // no Entry that day

      await diaryPage.keyboard.press('.');
      expect(await day(diaryPage)).toBe('2026-06-15');
      expect(await focusedName(diaryPage)).toBe(SLEEPING);
    });

    test('never go to a day that has not begun', async ({ diaryPage }) => {
      await diaryPage.keyboard.press('.'); // today is the 15th: the 16th has not begun

      expect(await day(diaryPage)).toBe('2026-06-15');
      expect(await focusedName(diaryPage)).toBe(SLEEPING);
    });

    test('t goes back to today', async ({ diaryPage }) => {
      await press(diaryPage, ',', ',');
      expect(await day(diaryPage)).toBe('2026-06-13');

      await diaryPage.keyboard.press('t');

      expect(await day(diaryPage)).toBe('2026-06-15');
    });

    test('do what the Previous day button does', async ({ diaryPage }) => {
      await diaryPage.getByRole('button', { name: /^Previous day/ }).click();
      const byButton = await day(diaryPage);
      await diaryPage.getByRole('button', { name: /^Next day/ }).click();
      await rovingStop(diaryPage).focus();

      await diaryPage.keyboard.press(',');

      expect(await day(diaryPage)).toBe(byButton);
    });
  });

  test.describe('are not shortcuts', () => {
    for (const [name, key] of [
      ['Ctrl+,', 'Control+,'],
      ['Alt+]', 'Alt+]'],
      ['Meta+[', 'Meta+['],
    ] as const) {
      test(`with ${name}`, async ({ diaryPage }) => {
        await diaryPage.keyboard.press(key);

        expect(await dimension(diaryPage)).toBe('Primary activity');
        expect(await day(diaryPage)).toBe('2026-06-15');
        expect(await focusedName(diaryPage)).toBe(SLEEPING);
      });
    }

    test('as Shift+t', async ({ diaryPage }) => {
      await diaryPage.keyboard.press(','); // off today, so that going to today would show
      expect(await day(diaryPage)).toBe('2026-06-14');

      await diaryPage.keyboard.press('Shift+t');

      expect(await day(diaryPage)).toBe('2026-06-14');
    });

    test('in a text field: the Activity field takes the characters', async ({ diaryPage }) => {
      await diaryPage.keyboard.press('Enter'); // the Activity field has focus
      const field = panel(diaryPage).locator('[role="combobox"]');
      await expect(field).toBeFocused();

      await diaryPage.keyboard.type('t]');

      await expect(field).toHaveValue(/t\]$/);
      expect(await dimension(diaryPage)).toBe('Primary activity');
      expect(await day(diaryPage)).toBe('2026-06-15');
    });

    test('in the details panel, outside a text field', async ({ diaryPage }) => {
      await diaryPage.keyboard.press('Enter');
      await panel(diaryPage).locator('.btn-save-btn').focus();

      await press(diaryPage, ']', ',', 't');

      expect(await dimension(diaryPage)).toBe('Primary activity');
      expect(await day(diaryPage)).toBe('2026-06-15');
      await expect(panel(diaryPage)).toHaveClass(/active/);
    });

    test('while an Entry is grabbed', async ({ diaryPage }) => {
      await diaryPage.keyboard.press('Space');
      await expect(diaryPage.locator('.keyboard-status')).toContainText('Grabbed');

      await press(diaryPage, ']', ',', 't');

      expect(await dimension(diaryPage)).toBe('Primary activity');
      expect(await day(diaryPage)).toBe('2026-06-15');
      await expect(diaryPage.locator('.keyboard-status')).toContainText('Grabbed');
    });
  });

  test('the Keyboard shortcuts dialog lists them', async ({ diaryPage }) => {
    const hamburger = diaryPage.locator('.ham-menu');
    if (await hamburger.isVisible()) {
      await hamburger.click();
    }
    await diaryPage.locator('.shortcuts-button:visible').first().click();
    const dialog = diaryPage.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(dialog).toBeVisible();

    const rows = dialog
      .locator('section', { hasText: 'Switching Dimension and day' })
      .locator('dt');
    await expect(rows).toHaveText(['[', ']', ',', '.', 't']);
    const what = dialog
      .locator('section', { hasText: 'Switching Dimension and day' })
      .locator('dd');
    await expect(what).toHaveText([
      'previous Dimension',
      'next Dimension',
      'previous day',
      'next day (never a day that has not happened)',
      'today',
    ]);
  });
});

// the diary day turns over at 04:00, not at midnight: at 02:00 on the 16th it is still the 15th
test.describe('the shortcut keys and the 04:00 boundary', () => {
  test.skip(
    ({ isMobile }) => isMobile,
    'a physical keyboard; the phone has no keyboard of its own'
  );
  const day = (page: Page) =>
    page.evaluate(() => JSON.parse(localStorage.getItem('state')!).state.currentDate);

  test.describe('at 02:00', () => {
    test.use({ clockAt: '2026-06-16T02:00:00' });

    test('. does not go to the 16th, which has not begun', async ({ diaryPage }) => {
      expect(await day(diaryPage)).toBe('2026-06-15');
      await rovingStop(diaryPage).focus();

      await diaryPage.keyboard.press('.');

      expect(await day(diaryPage)).toBe('2026-06-15');
    });
  });

  test.describe('at 05:00', () => {
    test.use({ clockAt: '2026-06-16T05:00:00' });

    test('. goes to the 16th, which has begun, and t comes back to it', async ({ diaryPage }) => {
      expect(await day(diaryPage)).toBe('2026-06-16');
      await rovingStop(diaryPage).focus();

      await diaryPage.keyboard.press(',');
      expect(await day(diaryPage)).toBe('2026-06-15');
      await diaryPage.keyboard.press('.');
      expect(await day(diaryPage)).toBe('2026-06-16');
      await diaryPage.keyboard.press(',');
      await diaryPage.keyboard.press('t');
      expect(await day(diaryPage)).toBe('2026-06-16');
    });
  });
});

async function press(page: Page, ...keys: string[]) {
  for (const key of keys) {
    await page.keyboard.press(key);
  }
}
