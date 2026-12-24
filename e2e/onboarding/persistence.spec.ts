import { test, expect } from '../fixtures';
import {
  back,
  expectScreen,
  goToScreen,
  lastScreen,
  next,
  onboarding,
  savedState,
} from './helpers';

test.describe('Onboarding: persistence', () => {
  test('a reload mid-walkthrough comes back to the same screen', async ({ freshPage }) => {
    await goToScreen(freshPage, 2);
    await freshPage.reload();
    await expectScreen(freshPage, 2);

    await back(freshPage).click();
    await expectScreen(freshPage, 1);
  });

  test('a reload after "start" does not bring onboarding back', async ({ freshPage }) => {
    await goToScreen(freshPage, lastScreen);
    await next(freshPage).click();
    await freshPage.reload();
    await expect(freshPage.locator('el-nav-bar')).toBeVisible();
    await expect(onboarding(freshPage)).toBeHidden();
    expect((await savedState(freshPage)).onboarding).toBe(false);
  });

  test.describe('a saved state that is wrong', () => {
    const seedState = (state: object) => ({ version: 1, state });

    // persistence.js checks each key on its own, so a bad key falls back to its
    // default and a good one beside it is kept
    for (const [name, saved, screen] of [
      ['a negative step', { onboarding: true, onboardingStep: -1 }, 0],
      ['a fractional step', { onboarding: true, onboardingStep: 1.5 }, 0],
      [
        'a non-boolean flag (the step beside it is kept)',
        { onboarding: 'yes', onboardingStep: 2 },
        2,
      ],
    ] as const) {
      test(`${name} is ignored`, async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.addInitScript(
          (value) => localStorage.setItem('state', value),
          JSON.stringify(seedState(saved))
        );
        await page.goto('/');
        await expectScreen(page, screen);
        expect(errors).toEqual([]);
      });
    }

    test('a step past the last screen shows the last screen and does not throw', async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(
        (value) => localStorage.setItem('state', value),
        JSON.stringify(seedState({ onboarding: true, onboardingStep: 99 }))
      );
      await page.goto('/');
      await expectScreen(page, lastScreen);
      expect(errors).toEqual([]);
    });
  });
});
