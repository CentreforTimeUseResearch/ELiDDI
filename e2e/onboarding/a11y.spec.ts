import { test, expect } from '../fixtures';
import { next, onboarding, progress, screens } from './helpers';

test.describe('Onboarding: screen reader semantics', () => {
  test('buttons are named for what they do', async ({ freshPage }) => {
    await expect(onboarding(freshPage).getByRole('button', { name: 'next' })).toBeVisible();
    await expect(freshPage.locator('#dialog').getByRole('button', { name: 'skip' })).toBeVisible();
  });

  test('the progress bar has a name and says "N of total" as its value', async ({ freshPage }) => {
    await expect(progress(freshPage)).toHaveAccessibleName('Progress');
    await expect(progress(freshPage)).toHaveAttribute('aria-valuetext', `1 of ${screens.length}`);

    await next(freshPage).click();
    await expect(progress(freshPage)).toHaveAttribute('aria-valuetext', `2 of ${screens.length}`);
  });

  test('the dialog has an accessible name', async ({ freshPage }) => {
    await expect(freshPage.getByRole('dialog', { name: 'Instructions' })).toBeVisible();
  });
});
