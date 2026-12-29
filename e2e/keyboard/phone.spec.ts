import { test, expect } from '../fixtures';
import { EVENING } from './helpers';

// docs/design/flows/keyboard-interaction.md: along the time axis, "Up/Down on vertical
// Timelines". The phone layout is one vertical Timeline; a tablet or a phone with a
// keyboard attached uses these keys.
test.describe('moving along the vertical Timeline with a keyboard', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => !isMobile, 'the phone layout has the vertical Timeline');

  test('Down and Up go to the next and previous slot', async ({ diaryPage }) => {
    const stop = diaryPage
      .getByRole('group', { name: 'Primary activity timeline' })
      .locator('[role="button"][tabindex="0"]');
    await stop.focus();
    const name = () =>
      diaryPage.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
    expect(await name()).toMatch(/^Add entry at 04:00,/);

    await diaryPage.keyboard.press('ArrowDown');
    expect(await name()).toMatch(/^Add entry at 04:10,/);
    await diaryPage.keyboard.press('ArrowDown');
    expect(await name()).toMatch(/^Add entry at 04:20,/);
    await diaryPage.keyboard.press('ArrowUp');
    expect(await name()).toMatch(/^Add entry at 04:10,/);

    await diaryPage.keyboard.press('ArrowRight'); // across the time axis: nothing
    expect(await name()).toMatch(/^Add entry at 04:10,/);
    await expect(stop).toHaveCount(1);
  });
});
