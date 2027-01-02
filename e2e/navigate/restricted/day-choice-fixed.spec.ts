import { test, expect, completeOnboarding } from '../../fixtures';
import { FIXED_URL, WEDNESDAY, currentDay, datePicker } from './helpers';

// docs/design/flows/navigate.md, "Choosing a day when the diary opens" (#554) for a `fixed`
// study: two dates set by the researcher. With the clock on Wednesday 17 June 2026 the 16th is
// open and the 18th has not arrived, so the dialog lists one as a button and the other as text.
test.use({ baseURL: FIXED_URL, clockAt: WEDNESDAY });

test('onboarding first, then the day dialog with what to do, the open day and the day to come', async ({
  freshPage,
}) => {
  await expect(datePicker(freshPage)).toBeHidden();

  await completeOnboarding(freshPage);

  const picker = datePicker(freshPage);
  await expect(picker).toBeVisible();
  await expect(picker).toContainText('Choose the day you are filling in');
  await expect(picker.getByRole('button', { name: /^\d\d\/\d\d\/2026/ })).toHaveText([
    '16/06/2026: Not started',
  ]);
  await expect(picker).toContainText('18/06/2026: not open yet, opens on Thursday 18 June');
});

test('a returning Respondent gets it on opening the diary, without onboarding', async ({
  diaryPage,
}) => {
  await expect(datePicker(diaryPage)).toBeHidden();

  await diaryPage.reload();

  await expect(datePicker(diaryPage)).toBeVisible();
  await expect(diaryPage.locator('el-onboarding')).toBeHidden();
});

test('the open day is chosen with its button, and the day to come is not a button', async ({
  freshPage,
}) => {
  await completeOnboarding(freshPage);
  const picker = datePicker(freshPage);
  await expect(picker.locator('[data-day="2026-06-18"]')).toHaveCount(0);

  await picker.getByRole('button', { name: /^16\/06\/2026/ }).click();

  await expect(picker).toBeHidden();
  expect(await currentDay(freshPage)).toBe('2026-06-16');
});

test('Escape closes it and leaves the day that was showing', async ({ freshPage }) => {
  await completeOnboarding(freshPage);
  await expect(datePicker(freshPage)).toBeVisible();
  const before = await currentDay(freshPage);

  await freshPage.keyboard.press('Escape');

  await expect(datePicker(freshPage)).toBeHidden();
  expect(await currentDay(freshPage)).toBe(before);
});
