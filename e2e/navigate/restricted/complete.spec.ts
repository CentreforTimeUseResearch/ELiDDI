import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures';
import { RESTRICTED_URL, WEDNESDAY, seedDiaries, storedDays, viewOnlyNote } from './helpers';

// docs/design/flows/navigate.md, "Several in progress": completing a day discards the other
// days started of its kind. When "Diary complete" is pressed the Respondent is first told
// which, in a dialog naming each day whose focus starts on Go back and which Escape cancels;
// nothing is deleted unless the submission then succeeds, and only from this device.
// The study's submit address and its thank-you page are stubbed: nothing leaves the machine.
test.use({ baseURL: RESTRICTED_URL, clockAt: WEDNESDAY });

const SUBMIT_URL = 'https://pipe.jspsych.org/api/data/';
const EATING = 'eating, drinking, meal, at home or work'; // an Entry stores its Activity's label

// a day that passes the checks that must pass (no gap in Primary, Primary and Secondary
// differ) and the advice (4 hours of sleep, something eaten), so nothing else is asked
const VALID_DAY = {
  primary: [
    [0, 600, 'sleeping'],
    [600, 660, EATING],
    [660, 1440, 'resting'],
  ] as [number, number, string][],
  secondary: [[700, 760, 'reading']] as [number, number, string][],
  status: 0,
};
const STARTED_DAY = { primary: [[120, 150]] as [number, number][], status: 0 };

test.describe('completing a day', () => {
  test.skip(({ isMobile }) => isMobile, 'written for the desktop layout');

  const discardDialog = (page: Page) =>
    page.getByRole('dialog', { name: 'Complete this day and delete the others?' });
  const completeButton = (page: Page) => page.locator('.validation-complete');

  /** Stub the submit address, counting what is sent, and keep the thank-you redirect on the spot. */
  async function stubSubmission(page: Page, status = 200) {
    const sent: string[] = [];
    // the page is on another origin from the study's server: a preflight comes first
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST, OPTIONS',
    };
    await page.route(SUBMIT_URL, (route) => {
      if (route.request().method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: cors });
      }
      sent.push(route.request().postData() ?? '');
      return route.fulfill({ status, headers: cors, body: '{}' });
    });
    await page.route('**/pages/thank-you.html', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<p>thank you</p>' })
    );
    return sent;
  }

  /** A completed day sends the Respondent to the thank-you page: wait for it (stubbed), then read what is stored. */
  async function storedAfterThankYou(page: Page) {
    await page.waitForURL('**/pages/thank-you.html');
    return storedDays(page);
  }

  async function pressComplete(page: Page) {
    await page.getByRole('button', { name: /Diary checks/ }).click();
    await expect(completeButton(page)).toBeEnabled();
    await completeButton(page).click();
  }

  test.describe('with another weekday in progress', () => {
    test.beforeEach(async ({ diaryPage }) => {
      await seedDiaries(
        diaryPage,
        { '2026-06-15': STARTED_DAY, '2026-06-16': VALID_DAY },
        '2026-06-16'
      );
    });

    test('names the day it would delete, with Go back focused', async ({ diaryPage }) => {
      await stubSubmission(diaryPage);

      await pressComplete(diaryPage);

      await expect(discardDialog(diaryPage)).toBeVisible();
      await expect(discardDialog(diaryPage)).toContainText(
        'You can complete only one weekday day.'
      );
      await expect(discardDialog(diaryPage).getByRole('listitem')).toHaveText(['Monday 15 June']);
      await expect(discardDialog(diaryPage).getByRole('button', { name: 'Go back' })).toBeFocused();
    });

    test('Go back and Escape each change nothing', async ({ diaryPage }) => {
      const sent = await stubSubmission(diaryPage);
      await pressComplete(diaryPage);
      await discardDialog(diaryPage).getByRole('button', { name: 'Go back' }).click();
      await expect(discardDialog(diaryPage)).toBeHidden();

      await completeButton(diaryPage).click();
      await expect(discardDialog(diaryPage)).toBeVisible();
      await diaryPage.keyboard.press('Escape');
      await expect(discardDialog(diaryPage)).toBeHidden();

      expect(await storedDays(diaryPage)).toEqual({ '2026-06-15': 0, '2026-06-16': 0 });
      expect(sent).toEqual([]);
    });

    test('"Complete and delete" completes the day and deletes only the other', async ({
      diaryPage,
    }) => {
      const sent = await stubSubmission(diaryPage);
      await pressComplete(diaryPage);

      await discardDialog(diaryPage).getByRole('button', { name: 'Complete and delete' }).click();

      expect(await storedAfterThankYou(diaryPage)).toEqual({ '2026-06-16': 100 });
      expect(sent).toHaveLength(1); // the day completed, once; the one deleted was never sent
    });

    test('a failed submission deletes nothing and leaves the day in progress', async ({
      diaryPage,
    }) => {
      const sent = await stubSubmission(diaryPage, 500);
      await pressComplete(diaryPage);

      await discardDialog(diaryPage).getByRole('button', { name: 'Complete and delete' }).click();

      await expect(diaryPage.locator('.validation-submit-status')).not.toHaveText('');
      expect(sent).toHaveLength(1);
      expect(await storedDays(diaryPage)).toEqual({ '2026-06-15': 0, '2026-06-16': 0 });
    });
  });

  test('with no other day to discard it goes straight on, and the day becomes view-only', async ({
    diaryPage,
  }) => {
    await seedDiaries(diaryPage, { '2026-06-16': VALID_DAY }, '2026-06-16');
    const sent = await stubSubmission(diaryPage);

    await pressComplete(diaryPage);

    await expect(discardDialog(diaryPage)).toBeHidden();
    expect(await storedAfterThankYou(diaryPage)).toEqual({ '2026-06-16': 100 });
    expect(sent).toHaveLength(1);
  });

  test('a weekend day started is not discarded by completing a weekday', async ({ diaryPage }) => {
    // Sunday the 14th is in the window when the clock is Tuesday 16th 04:00 to Wednesday 03:59
    await diaryPage.clock.setFixedTime(new Date('2026-06-16T12:00:00'));
    await seedDiaries(
      diaryPage,
      { '2026-06-14': STARTED_DAY, '2026-06-16': VALID_DAY },
      '2026-06-16'
    );
    await stubSubmission(diaryPage);

    await pressComplete(diaryPage);

    await expect(discardDialog(diaryPage)).toBeHidden(); // a weekend day is another kind
    expect(await storedAfterThankYou(diaryPage)).toEqual({ '2026-06-14': 0, '2026-06-16': 100 });
  });

  test('the completed day is read-only afterwards', async ({ diaryPage }) => {
    await seedDiaries(diaryPage, { '2026-06-16': VALID_DAY }, '2026-06-16');
    await stubSubmission(diaryPage);

    await pressComplete(diaryPage);

    expect(await storedAfterThankYou(diaryPage)).toEqual({ '2026-06-16': 100 });
    await diaryPage.goto('/'); // back to the diary from the thank-you page
    await expect(viewOnlyNote(diaryPage)).toHaveText(
      'This day is complete, so it cannot be changed.'
    );
  });
});
