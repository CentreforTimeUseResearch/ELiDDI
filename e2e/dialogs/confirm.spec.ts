import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { EVENING, seedDiaries } from '../navigate/helpers';
import { storedDays } from '../navigate/restricted/helpers';
import { thankYou } from '../submit-redirect/helpers';
import { EATING, stubSubmission } from './helpers';

// docs/design/flows/navigate.md and the validation panel: "Diary complete" needs the checks
// that must pass; when advice checks (enough sleep, something eaten) are not met the
// Respondent is asked "Are you sure?", with the unmet checks listed, before anything is sent.
// (#388 deferred this: its accessible name was only unit-tested.) The study's submit address
// is stubbed: nothing leaves the machine.
test.use({ clockAt: EVENING });
test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

const DAY = '2026-06-15'; // Monday: the EVENING clock's Diary day
type Seeded = [number, number, string][];

// passes the checks that must pass (no gap in Primary, Primary and Secondary differ), but
// has no sleep and nothing eaten: the two advice checks fail
const THIN_DAY = {
  primary: [[0, 1440, 'resting']] as Seeded,
  secondary: [[700, 760, 'reading']] as Seeded,
  status: 0,
};
// the same day with 10 hours of sleep and a meal: nothing to ask
const FULL_DAY = {
  primary: [
    [0, 600, 'sleeping'],
    [600, 660, EATING],
    [660, 1440, 'resting'],
  ] as Seeded,
  secondary: THIN_DAY.secondary,
  status: 0,
};
// a gap in Primary: a check that must pass fails
const GAPPY_DAY = { ...THIN_DAY, primary: [[0, 600, 'sleeping']] as Seeded };

const confirmDialog = (page: Page) => page.getByRole('dialog', { name: 'Are you sure?' });
const completeButton = (page: Page) => page.locator('.validation-complete');

async function openChecks(page: Page) {
  await page.getByRole('button', { name: /Diary checks/ }).click();
}

async function pressComplete(page: Page) {
  await openChecks(page);
  await expect(completeButton(page)).toBeEnabled();
  await completeButton(page).click();
}

test.describe('the "Are you sure?" confirmation', () => {
  test('is named, and lists the advice checks that are not met', async ({ diaryPage }) => {
    await seedDiaries(diaryPage, { [DAY]: THIN_DAY }, DAY);
    await stubSubmission(diaryPage);

    await pressComplete(diaryPage);

    await expect(confirmDialog(diaryPage)).toBeVisible();
    await expect(confirmDialog(diaryPage)).toContainText('These checks are not met:');
    const unmet = confirmDialog(diaryPage).getByRole('listitem');
    await expect(unmet).toHaveCount(2);
    await expect(unmet.nth(0)).toContainText('At least 4 hours of sleep');
    await expect(unmet.nth(1)).toContainText('Eating or drinking recorded');
    await expect(
      confirmDialog(diaryPage).getByRole('button', { name: 'Submit anyway' })
    ).toBeVisible();
    await expect(confirmDialog(diaryPage).getByRole('button', { name: 'Go back' })).toBeVisible();
  });

  test('Go back and Escape each leave the day in progress and send nothing', async ({
    diaryPage,
  }) => {
    await seedDiaries(diaryPage, { [DAY]: THIN_DAY }, DAY);
    const sent = await stubSubmission(diaryPage);
    await pressComplete(diaryPage);

    await confirmDialog(diaryPage).getByRole('button', { name: 'Go back' }).click();
    await expect(confirmDialog(diaryPage)).toBeHidden();

    await completeButton(diaryPage).click();
    await expect(confirmDialog(diaryPage)).toBeVisible();
    await diaryPage.keyboard.press('Escape');
    await expect(confirmDialog(diaryPage)).toBeHidden();

    expect(await storedDays(diaryPage)).toEqual({ [DAY]: 0 });
    expect(sent).toEqual([]);
  });

  test('"Submit anyway" sends the day once and completes it', async ({ diaryPage }) => {
    await seedDiaries(diaryPage, { [DAY]: THIN_DAY }, DAY);
    const sent = await stubSubmission(diaryPage);
    await pressComplete(diaryPage);

    await confirmDialog(diaryPage).getByRole('button', { name: 'Submit anyway' }).click();

    await expect(thankYou(diaryPage)).toBeVisible();
    expect(await storedDays(diaryPage)).toEqual({ [DAY]: 100 });
    expect(sent).toHaveLength(1);
  });

  test('a failed submission leaves the day in progress', async ({ diaryPage }) => {
    await seedDiaries(diaryPage, { [DAY]: THIN_DAY }, DAY);
    const sent = await stubSubmission(diaryPage, 500);
    await pressComplete(diaryPage);

    await confirmDialog(diaryPage).getByRole('button', { name: 'Submit anyway' }).click();

    await expect(diaryPage.locator('.validation-submit-status')).not.toHaveText('');
    expect(sent).toHaveLength(1);
    expect(await storedDays(diaryPage)).toEqual({ [DAY]: 0 });
  });

  test('is not asked when every check is met', async ({ diaryPage }) => {
    await seedDiaries(diaryPage, { [DAY]: FULL_DAY }, DAY);
    const sent = await stubSubmission(diaryPage);

    await pressComplete(diaryPage);

    await expect(thankYou(diaryPage)).toBeVisible();
    expect(sent).toHaveLength(1);
    expect(await storedDays(diaryPage)).toEqual({ [DAY]: 100 });
  });

  test('is not reached when a check that must pass fails: Complete cannot be pressed', async ({
    diaryPage,
  }) => {
    await seedDiaries(diaryPage, { [DAY]: GAPPY_DAY }, DAY);
    const sent = await stubSubmission(diaryPage);

    await openChecks(diaryPage);

    await expect(completeButton(diaryPage)).toBeDisabled();
    await expect(confirmDialog(diaryPage)).toBeHidden();
    expect(sent).toEqual([]);
  });
});
