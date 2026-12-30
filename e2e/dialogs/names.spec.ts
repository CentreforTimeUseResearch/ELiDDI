import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';

// #388: a dialog with no accessible name is announced as just "dialog".
// Onboarding's is covered in e2e/onboarding/a11y.spec.ts; the login and
// questionnaire dialogs need an account or a questionnaire, and are covered
// in src/components/dialogNames.test.js, which mounts the app and also scans
// the source so a new dialog cannot be added without a name. The submit
// confirmation ("Are you sure?") has its own specs in confirm.spec.ts, and the
// discard dialog in e2e/navigate/restricted/complete.spec.ts, both on a seeded
// diary that passes the checks that must pass.

// below 1200px the menu items are in a drawer behind the hamburger button
async function openMenuItem(page: Page, itemClass: string) {
  const hamburger = page.locator('.ham-menu');
  if (await hamburger.isVisible()) {
    await hamburger.click();
  }
  await page.locator(`${itemClass}:visible`).first().click();
}

test.describe('Dialogs have accessible names', () => {
  test('the date picker', async ({ diaryPage }) => {
    await diaryPage.locator('.change-date-button').click();
    await expect(diaryPage.getByRole('dialog', { name: 'Choose a day' })).toBeVisible();
  });

  test('the keyboard shortcuts', async ({ diaryPage }) => {
    await openMenuItem(diaryPage, '.shortcuts-button');
    await expect(diaryPage.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  });

  test('the reset confirmation', async ({ diaryPage }) => {
    await openMenuItem(diaryPage, '.reset-diary-button');
    await expect(diaryPage.getByRole('dialog', { name: 'Clear this day' })).toBeVisible();
  });
});
