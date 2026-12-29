import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { EVENING, saveEntryAt, entryButton, savedEntries, times } from './helpers';

// docs/design/flows/keyboard-interaction.md, "Grab mode": Space on an Entry picks it
// up; arrows move it 10 minutes, Shift+arrow its end edge, Alt+Shift+arrow its start
// edge, PageUp/PageDown an hour, Home/End the limit; Enter or Space confirms, Escape
// cancels; nothing is stored until it is confirmed, and every step is said in the
// status bar. The limits are the pointer's (move-resize.md).
test.describe('grabbing an Entry with the keyboard', () => {
  test.use({ clockAt: EVENING });
  test.skip(
    ({ isMobile }) => isMobile,
    'a physical keyboard; the phone has no keyboard of its own'
  );

  const status = (page: Page) => page.locator('.keyboard-status');

  /** Make 30-minute Entries at these times, then pick up the one at `grabbed`. */
  async function grab(page: Page, starts: string[], grabbed: string) {
    for (const start of starts) {
      await saveEntryAt(page, start);
    }
    await page.keyboard.press('Escape'); // nothing selected
    await entryButton(page, grabbed, thirtyAfter(grabbed)).focus();
    await page.keyboard.press('Space');
    await expect(status(page)).toContainText('Grabbed');
  }

  function thirtyAfter(time: string) {
    const [hours, minutes] = time.split(':').map(Number);
    const total = hours * 60 + minutes + 30;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  const pressAndSay = async (page: Page, key: string, said: string | RegExp) => {
    await page.keyboard.press(key);
    await expect(status(page)).toHaveText(said);
  };

  test('Space picks it up, and the status bar says what it is and which keys to use', async ({
    diaryPage,
  }) => {
    await grab(diaryPage, ['06:00'], '06:00');

    await expect(status(diaryPage)).toHaveText(
      'Grabbed sleeping, 06:00 to 06:30. Left and Right arrow keys move it. ' +
        'Shift with an arrow key changes its end; Alt and Shift with an arrow key change its start. ' +
        'Enter to confirm, Escape to cancel.'
    );
    await expect(status(diaryPage)).toHaveAttribute('role', 'status');
    await expect(status(diaryPage)).toHaveAttribute('aria-live', 'polite');
    await expect(status(diaryPage)).toBeVisible();
  });

  test('each key changes the Entry by the amount it says, and each step is said', async ({
    diaryPage,
  }) => {
    await grab(diaryPage, ['06:00'], '06:00');

    await pressAndSay(diaryPage, 'ArrowRight', 'Now 06:10 to 06:40.');
    await pressAndSay(diaryPage, 'ArrowLeft', 'Now 06:00 to 06:30.');
    await pressAndSay(diaryPage, 'Shift+ArrowRight', 'Now 06:00 to 06:40.'); // the end edge
    await pressAndSay(diaryPage, 'Alt+Shift+ArrowLeft', 'Now 05:50 to 06:40.'); // the start edge
    await pressAndSay(diaryPage, 'PageDown', 'Now 06:50 to 07:40.'); // an hour, all of it
    await pressAndSay(
      diaryPage,
      'Shift+PageUp', // an hour back for the end edge: it stops 10 minutes after the start
      'Now 06:50 to 07:00. Limit reached: an entry must last at least 10 minutes.'
    );

    await diaryPage.keyboard.press('Enter');
    expect(await times(diaryPage)).toEqual(['06:50-07:00']);
  });

  test('Home and End go to the limit, and say which it is', async ({ diaryPage }) => {
    await grab(diaryPage, ['06:00'], '06:00');

    await pressAndSay(diaryPage, 'Home', 'Now 04:00 to 04:30. Limit reached: start of the day.');
    await pressAndSay(
      diaryPage,
      'End',
      "Now 17:30 to 18:00. Limit reached: can't go past now." // the clock is 18:00
    );
  });

  test('a neighbour that touches gives way, to 10 minutes, and it is said', async ({
    diaryPage,
  }) => {
    await grab(diaryPage, ['06:30', '06:00'], '06:00'); // 06:00-06:30 and 06:30-07:00

    await pressAndSay(
      diaryPage,
      'ArrowRight',
      'Now 06:10 to 06:40. The next entry now starts at 06:40.'
    );
    await pressAndSay(
      diaryPage,
      'End',
      /^Now 06:\d0 to 06:\d0\. The next entry now starts at 06:50\. Limit reached: the neighbouring entry can't be shorter than 10 minutes\.$/
    );

    await diaryPage.keyboard.press('Enter');
    expect(await times(diaryPage)).toEqual(['06:20-06:50', '06:50-07:00']);
  });

  test('Escape puts every Entry back, however many kinds of change were made', async ({
    diaryPage,
  }) => {
    await grab(diaryPage, ['06:30', '06:00'], '06:00');
    const before = await savedEntries(diaryPage);

    await diaryPage.keyboard.press('ArrowRight'); // a move, then
    await diaryPage.keyboard.press('Shift+ArrowRight'); // a resize: a new run
    await pressAndSay(diaryPage, 'Escape', 'Cancelled. sleeping is back at 06:00 to 06:30.');

    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  test('nothing is stored until it is confirmed', async ({ diaryPage }) => {
    await grab(diaryPage, ['06:00'], '06:00');
    const before = await savedEntries(diaryPage);

    await diaryPage.keyboard.press('ArrowRight');
    await diaryPage.keyboard.press('ArrowRight');

    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  test('confirming with nothing changed says so, and stores nothing', async ({ diaryPage }) => {
    await grab(diaryPage, ['06:00'], '06:00');
    const before = await savedEntries(diaryPage);

    await pressAndSay(diaryPage, 'Enter', 'No change. sleeping stays at 06:00 to 06:30.');

    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  test('moving on and then back restores a neighbour that was trimmed', async ({ diaryPage }) => {
    await grab(diaryPage, ['06:30', '06:00'], '06:00');
    const before = await savedEntries(diaryPage);

    await pressAndSay(
      diaryPage,
      'ArrowRight',
      'Now 06:10 to 06:40. The next entry now starts at 06:40.'
    );
    await pressAndSay(diaryPage, 'ArrowLeft', 'Now 06:00 to 06:30.');
    await pressAndSay(diaryPage, 'Enter', 'No change. sleeping stays at 06:00 to 06:30.');

    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  test('Enter and Space both confirm', async ({ diaryPage }) => {
    await grab(diaryPage, ['06:00'], '06:00');
    await diaryPage.keyboard.press('ArrowRight');
    await pressAndSay(diaryPage, 'Enter', 'Done. sleeping is now 06:10 to 06:40.');
    expect(await times(diaryPage)).toEqual(['06:10-06:40']);

    await entryButton(diaryPage, '06:10', '06:40').focus();
    await diaryPage.keyboard.press('Space');
    await diaryPage.keyboard.press('ArrowRight');
    await pressAndSay(diaryPage, 'Space', 'Done. sleeping is now 06:20 to 06:50.');
    expect(await times(diaryPage)).toEqual(['06:20-06:50']);
  });

  test('Tab cancels it, and the Entry is as it was', async ({ diaryPage }) => {
    await grab(diaryPage, ['06:00'], '06:00');
    const before = await savedEntries(diaryPage);
    await diaryPage.keyboard.press('ArrowRight');

    await diaryPage.keyboard.press('Tab');

    await expect(status(diaryPage)).toHaveText('Cancelled. sleeping is back at 06:00 to 06:30.');
    expect(await savedEntries(diaryPage)).toEqual(before);
  });

  test('a click cancels it, and the Entry is as it was', async ({ diaryPage }) => {
    await grab(diaryPage, ['06:00'], '06:00');
    const before = await savedEntries(diaryPage);
    await diaryPage.keyboard.press('ArrowRight');

    await diaryPage.mouse.click(5, 600);

    await expect(status(diaryPage)).not.toHaveClass(/is-active/);
    expect(await savedEntries(diaryPage)).toEqual(before);
  });
});
