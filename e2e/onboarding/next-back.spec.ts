import { test, expect } from '../fixtures';
import { back, expectScreen, goToScreen, lastScreen, next, savedState, screens } from './helpers';

test.describe('Onboarding: next and back', () => {
  test('next walks through every screen, and the step is saved each time', async ({
    freshPage,
  }) => {
    for (let index = 0; index <= lastScreen; index++) {
      await expectScreen(freshPage, index);
      expect((await savedState(freshPage)).onboardingStep).toBe(index);
      if (index < lastScreen) {
        await next(freshPage).click();
      }
    }
  });

  test('back returns to the previous screen and is absent on screen 1', async ({ freshPage }) => {
    await goToScreen(freshPage, 2);
    await back(freshPage).click();
    await expectScreen(freshPage, 1);
    await back(freshPage).click();
    await expectScreen(freshPage, 0);
    await expect(back(freshPage)).toHaveCount(0);
  });

  test('back from the last screen turns "start" into "next" again', async ({ freshPage }) => {
    await goToScreen(freshPage, lastScreen);
    await back(freshPage).click();
    await expectScreen(freshPage, lastScreen - 1);
    await expect(next(freshPage)).toHaveText('next');
    expect(screens.length).toBeGreaterThan(1);
  });
});
