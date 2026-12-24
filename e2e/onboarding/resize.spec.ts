import { test, expect } from '../fixtures';
import { expectScreen, goToScreen, next, onboarding } from './helpers';

test.describe('Onboarding: resizing', () => {
  test('resizing between desktop and mobile widths keeps the screen and stays operable', async ({
    freshPage,
    isMobile,
  }) => {
    test.skip(isMobile, 'sets its own viewport sizes; the desktop project covers it');
    await goToScreen(freshPage, 2);

    await freshPage.setViewportSize({ width: 390, height: 844 });
    await expectScreen(freshPage, 2);
    await expect(onboarding(freshPage)).toBeVisible();

    await freshPage.setViewportSize({ width: 1280, height: 800 });
    await expectScreen(freshPage, 2);

    await next(freshPage).click();
    await expectScreen(freshPage, 3);
  });
});
