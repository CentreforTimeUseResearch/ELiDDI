import { test, expect } from '../fixtures';
import {
  detailsPanelOpen,
  goToScreen,
  lastScreen,
  next,
  onboarding,
  savedState,
  skip,
} from './helpers';

test.describe('Onboarding: finishing and dismissing', () => {
  test('"start" on the last screen finishes onboarding', async ({ freshPage }) => {
    const errors: string[] = [];
    freshPage.on('pageerror', (error) => errors.push(error.message));

    await goToScreen(freshPage, lastScreen);
    await next(freshPage).click();

    await expect(onboarding(freshPage)).toBeHidden();
    await expect(freshPage.locator('el-nav-bar')).toBeVisible();
    expect((await savedState(freshPage)).onboarding).toBe(false);
    expect(await detailsPanelOpen(freshPage)).toBe(false);
    expect(errors).toEqual([]);
  });

  test('"skip" dismisses onboarding from the first screen', async ({ freshPage }) => {
    await skip(freshPage).click();
    await expect(onboarding(freshPage)).toBeHidden();
    expect((await savedState(freshPage)).onboarding).toBe(false);
  });

  test('"skip" dismisses onboarding from a middle screen and it stays dismissed', async ({
    freshPage,
  }) => {
    await goToScreen(freshPage, 2);
    await skip(freshPage).click();
    await expect(onboarding(freshPage)).toBeHidden();

    await freshPage.reload();
    await expect(freshPage.locator('el-nav-bar')).toBeVisible();
    await expect(onboarding(freshPage)).toBeHidden();
  });

  test('Escape dismisses onboarding and the store agrees', async ({ freshPage, isMobile }) => {
    test.skip(isMobile, 'Escape is a keyboard path; the mobile project has no keyboard');
    await freshPage.keyboard.press('Escape');
    await expect(onboarding(freshPage)).toBeHidden();
    expect((await savedState(freshPage)).onboarding).toBe(false);

    await freshPage.reload();
    await expect(freshPage.locator('el-nav-bar')).toBeVisible();
    await expect(onboarding(freshPage)).toBeHidden();
  });

  test('"skip" on the screen that opens the details panel closes both', async ({ freshPage }) => {
    await goToScreen(freshPage, 3);
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(true);
    await skip(freshPage).click();
    await expect(onboarding(freshPage)).toBeHidden();
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(false);
  });

  test('Escape on the screen that opens the details panel closes both', async ({
    freshPage,
    isMobile,
  }) => {
    test.skip(isMobile, 'Escape is a keyboard path; the mobile project has no keyboard');
    await goToScreen(freshPage, 3);
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(true);
    await freshPage.keyboard.press('Escape');
    await expect(onboarding(freshPage)).toBeHidden();
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(false);
    expect((await savedState(freshPage)).onboarding).toBe(false);
  });
});
