import { test, expect, completeOnboarding } from '../../fixtures';
import { RESTRICTED_URL, WEDNESDAY, currentDay, datePicker, dateButton } from './helpers';

// docs/design/flows/navigate.md, "Choosing a day when the diary opens" (#554): under a
// restriction that limits the days, the date dialog opens by itself once each time the diary
// opens, after onboarding, so the Respondent sees which days they may fill in before they
// start. Returning Respondents get it too. Not forced: Escape leaves the day showing.
test.describe('under weekday_weekend', () => {
  test.use({ baseURL: RESTRICTED_URL, clockAt: WEDNESDAY });

  test('onboarding first, then the day dialog, with what to do and the days', async ({
    freshPage,
  }) => {
    await expect(datePicker(freshPage)).toBeHidden();

    await completeOnboarding(freshPage);

    const picker = datePicker(freshPage);
    await expect(picker).toBeVisible();
    await expect(picker).toContainText('Choose the day you are filling in');
    await expect(picker.getByRole('button', { name: /^\d\d\/\d\d\/2026/ })).toHaveText([
      '15/06/2026: Not started',
      '16/06/2026: Not started',
      '17/06/2026: Not started',
    ]);
  });

  test('a returning Respondent gets it on opening the diary, without onboarding', async ({
    diaryPage,
  }) => {
    await expect(datePicker(diaryPage)).toBeHidden();

    await diaryPage.reload();

    await expect(datePicker(diaryPage)).toBeVisible();
    await expect(diaryPage.locator('el-onboarding')).toBeHidden();
  });

  test('choosing a day closes it and shows that day', async ({ freshPage }) => {
    await completeOnboarding(freshPage);

    await datePicker(freshPage)
      .getByRole('button', { name: /^15\/06\/2026/ })
      .click();

    await expect(datePicker(freshPage)).toBeHidden();
    expect(await currentDay(freshPage)).toBe('2026-06-15');
  });

  test('Escape closes it and leaves the day that was showing', async ({ freshPage }) => {
    await completeOnboarding(freshPage);
    const before = await currentDay(freshPage);
    await expect(datePicker(freshPage)).toBeVisible();

    await freshPage.keyboard.press('Escape');

    await expect(datePicker(freshPage)).toBeHidden();
    expect(await currentDay(freshPage)).toBe(before);
  });

  test('once closed it stays closed while the diary is open, and the next open brings it back', async ({
    freshPage,
  }) => {
    await completeOnboarding(freshPage);
    await freshPage.keyboard.press('Escape');
    await expect(datePicker(freshPage)).toBeHidden();

    // choosing another day, or opening the dialog by hand and closing it, does not start it over
    await dateButton(freshPage).click();
    await expect(datePicker(freshPage)).toBeVisible();
    await freshPage.keyboard.press('Escape');
    await expect(datePicker(freshPage)).toBeHidden();

    await freshPage.reload();
    await expect(datePicker(freshPage)).toBeVisible();
  });
});

test.describe('under mode any (the default study)', () => {
  test('there is nothing to choose between, so no dialog opens', async ({ freshPage }) => {
    await completeOnboarding(freshPage);

    await expect(datePicker(freshPage)).toBeHidden();
    await freshPage.reload();
    await expect(freshPage.locator('el-dynamic-timeline')).toBeVisible();
    await expect(datePicker(freshPage)).toBeHidden();
  });
});
