import { test, expect } from '../fixtures';
import { onboarding, progress } from './helpers';

test.describe('Onboarding: screen reader semantics', () => {
  test('buttons are named for what they do', async ({ freshPage }) => {
    await expect(onboarding(freshPage).getByRole('button', { name: 'next' })).toBeVisible();
    await expect(freshPage.locator('#dialog').getByRole('button', { name: 'skip' })).toBeVisible();
  });

  // The "N of 5" is text nested inside <progress>, which assistive technology
  // ignores, and the dialog has no accessible name (see specs/onboarding.md,
  // finding 4). Fix those, then drop the fixme.
  test.fixme('progress and the dialog have accessible names', async ({ freshPage }) => {
    await expect(progress(freshPage)).toHaveAccessibleName(/1 of 5/);
    await expect(onboarding(freshPage).locator('xpath=ancestor::dialog')).toHaveAccessibleName(
      /\S/
    );
  });
});
