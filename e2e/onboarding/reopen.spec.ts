import { test, expect } from '../fixtures';
import { expectScreen, goToScreen, lastScreen, next, onboarding, savedState } from './helpers';

test.describe('Onboarding: opening it again', () => {
  test('the Instructions menu item reopens it from screen 1, and the diary is untouched', async ({
    diaryPage,
  }) => {
    const before = (await savedState(diaryPage)).diaries;

    // below 1200px the item is in the drawer behind the hamburger button
    const hamburger = diaryPage.locator('.ham-menu');
    if (await hamburger.isVisible()) {
      await hamburger.click();
    }
    await diaryPage.locator('.instructions-button:visible').first().click();

    await expect(onboarding(diaryPage)).toBeVisible();
    await expectScreen(diaryPage, 0);

    await goToScreen(diaryPage, lastScreen);
    await next(diaryPage).click();
    await expect(onboarding(diaryPage)).toBeHidden();
    expect((await savedState(diaryPage)).diaries).toEqual(before);
  });
});
