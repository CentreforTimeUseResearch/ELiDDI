import { test, expect } from '../fixtures';
import { expectScreen, onboarding, savedState, skip } from './helpers';

test.describe('Onboarding: first visit', () => {
  test('a first-time Respondent sees onboarding on screen 1', async ({ freshPage }) => {
    await expect(onboarding(freshPage)).toBeVisible();
    await expect(skip(freshPage)).toBeVisible();
    await expectScreen(freshPage, 0);
    expect(await savedState(freshPage)).toMatchObject({ onboarding: true, onboardingStep: 0 });
  });
});
