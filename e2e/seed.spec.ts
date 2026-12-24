import { test, expect } from './fixtures';

// The planner and generator agents start from this file. Each test gets a new
// browser context, so localStorage is empty and the Respondent is a first-time
// one (a diary lives only in localStorage). Fixtures in ./fixtures.ts:
//   freshPage  the diary with onboarding showing
//   diaryPage  the diary with onboarding completed through the UI
test.describe('Seed', () => {
  test('a first-time Respondent sees onboarding', async ({ freshPage }) => {
    await expect(freshPage.locator('el-onboarding')).toBeVisible();
  });

  test('after onboarding the diary is usable', async ({ diaryPage }) => {
    await expect(diaryPage.locator('el-onboarding')).toBeHidden();
    await expect(diaryPage.locator('el-nav-bar')).toBeVisible();
    await expect(
      diaryPage.locator('el-timeline-stack, el-horizontal-timeline-stack').first()
    ).toBeVisible();
  });

  test('onboarding is remembered after a reload', async ({ diaryPage }) => {
    await diaryPage.reload();
    await expect(diaryPage.locator('el-nav-bar')).toBeVisible();
    await expect(diaryPage.locator('el-onboarding')).toBeHidden();
  });
});
