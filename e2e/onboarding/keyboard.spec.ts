import { test, expect } from '../fixtures';
import { back, expectScreen, goToScreen, lastScreen, next, onboarding } from './helpers';

test.describe('Onboarding: keyboard', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'a keyboard path; the mobile project has no keyboard');
  });

  test('the dialog opens with focus on "next", and Enter and Space both advance', async ({
    freshPage,
  }) => {
    await expect(next(freshPage)).toBeFocused();
    await freshPage.keyboard.press('Enter');
    await expectScreen(freshPage, 1);
    await expect(next(freshPage)).toBeFocused();
    await freshPage.keyboard.press('Space');
    await expectScreen(freshPage, 2);
    await expect(next(freshPage)).toBeFocused();
  });

  test('Shift+Tab reaches "back", and focus stays on it after it is used', async ({
    freshPage,
  }) => {
    await goToScreen(freshPage, 2);
    await freshPage.keyboard.press('Shift+Tab');
    await expect(back(freshPage)).toBeFocused();
    await freshPage.keyboard.press('Enter');
    await expectScreen(freshPage, 1);
    await expect(back(freshPage)).toBeFocused();
    await freshPage.keyboard.press('Enter');
    await expectScreen(freshPage, 0);
    // "back" is gone on the first screen, so focus moves to "next"
    await expect(next(freshPage)).toBeFocused();
  });

  test('Tab never reaches the diary behind the dialog', async ({ freshPage }) => {
    // a native modal lets Tab wrap round to the browser's own controls, which
    // leaves <body> active; what must never happen is focus landing on the page behind
    for (let press = 0; press < 8; press++) {
      await freshPage.keyboard.press('Tab');
      const where = await freshPage.evaluate(() => {
        const active = document.activeElement;
        return active === document.body || !!active?.closest('#dialog')
          ? 'ok'
          : active?.outerHTML.slice(0, 60);
      });
      expect(where, `after ${press + 1} Tab presses`).toBe('ok');
    }
  });

  test('a whole walkthrough with the keyboard ends with onboarding closed', async ({
    freshPage,
  }) => {
    for (let screen = 0; screen <= lastScreen; screen++) {
      await freshPage.keyboard.press('Enter');
    }
    await expect(onboarding(freshPage)).toBeHidden();
  });
});
