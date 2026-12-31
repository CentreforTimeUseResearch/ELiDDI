import { test, expect } from '@playwright/test';
import { stubSubmission } from '../dialogs/helpers';
import { seedDiaries, currentDay, nextDay } from '../navigate/helpers';
import {
  VALID_DAY,
  completeButton,
  dayButton,
  openStudy,
  pressComplete,
  storedDays,
  thankYou,
} from './helpers';

// docs/design/flows/submit-redirect.md, "thank_you_page": after each submitted day the diary
// shows its own view with "n of N days" and, while days remain, the way back. Five days is
// the issue's first use case (#528). Submission is stubbed: nothing leaves the machine.

const DAYS = ['2026-06-11', '2026-06-12', '2026-06-13', '2026-06-14', '2026-06-15'];
const NOW = '2026-06-16T12:00:00'; // every day above is in the past
const FIVE_DAYS = { diary_days: 5, redirect_after_day: 'thank_you_page' };

async function seedFiveDays(page: import('@playwright/test').Page) {
  await seedDiaries(page, Object.fromEntries(DAYS.map((day) => [day, VALID_DAY])), DAYS[0]);
}

test.describe('a five-day study', () => {
  test.skip(({ isMobile }) => isMobile, 'the layout is in the phone spec');

  test.beforeEach(async ({ page }) => {
    await openStudy(page, FIVE_DAYS, NOW);
    await seedFiveDays(page);
    await stubSubmission(page);
  });

  test('says how many days are done and how many are left after each, and the last is the end', async ({
    page,
  }) => {
    for (let done = 1; done <= 4; done++) {
      await pressComplete(page);

      await expect(thankYou(page)).toContainText(`You have completed ${done} of 5 days.`);
      await expect(thankYou(page)).toContainText(
        done === 4 ? '1 day left.' : `${5 - done} days left.`
      );
      await thankYou(page).getByRole('button', { name: 'Back to the diary' }).click();
      await nextDay(page).click();
    }

    await pressComplete(page);

    await expect(thankYou(page)).toContainText('You have completed all 5 days. Thank you.');
    await expect(thankYou(page).getByRole('button', { name: 'Back to the diary' })).toBeHidden();
  });

  test('Back to the diary shows the submitted day again, without leaving the page', async ({
    page,
  }) => {
    const url = page.url();
    await pressComplete(page);
    await expect(thankYou(page)).toBeVisible();

    await thankYou(page).getByRole('button', { name: 'Back to the diary' }).click();

    await expect(thankYou(page)).toBeHidden();
    await expect(page.locator('el-timeline-stack, el-horizontal-timeline-stack')).toBeVisible();
    expect(await currentDay(page)).toBe(DAYS[0]);
    expect(page.url()).toBe(url);
    expect((await storedDays(page))[DAYS[0]]).toBe(100);
  });

  test('is shown once: a reload shows the diary', async ({ page }) => {
    await pressComplete(page);
    await expect(thankYou(page)).toBeVisible();

    await page.reload();

    await expect(page.locator('el-dynamic-timeline')).toBeVisible();
    await expect(thankYou(page)).toBeHidden();
    expect((await storedDays(page))[DAYS[0]]).toBe(100);
  });

  test('moves focus to the heading, and back to the day button on Back', async ({ page }) => {
    await pressComplete(page);

    await expect(thankYou(page).getByRole('heading', { name: 'Thank you' })).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(thankYou(page).getByRole('button', { name: 'Back to the diary' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dayButton(page)).toBeFocused();
  });
});

test.describe('a submission that fails', () => {
  test.skip(({ isMobile }) => isMobile, 'a desktop flow; nothing differs on the phone');

  test('shows no thank-you view and completes nothing', async ({ page }) => {
    await openStudy(page, FIVE_DAYS, NOW);
    await seedFiveDays(page);
    await stubSubmission(page, 500);

    await pressComplete(page);

    await expect(page.locator('.validation-submit-status')).toContainText('error 500');
    await expect(thankYou(page)).toBeHidden();
    expect((await storedDays(page))[DAYS[0]]).toBe(0);
  });
});

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'the phone layout');

  test('the view fits the screen with its button inside it and big enough to tap', async ({
    page,
  }) => {
    await openStudy(page, FIVE_DAYS, NOW);
    await seedFiveDays(page);
    await stubSubmission(page);

    await pressComplete(page);

    await expect(thankYou(page)).toContainText('You have completed 1 of 5 days.');
    const view = page.viewportSize()!;
    const back = (await thankYou(page)
      .getByRole('button', { name: 'Back to the diary' })
      .boundingBox())!;
    expect(back.x).toBeGreaterThanOrEqual(0);
    expect(back.x + back.width).toBeLessThanOrEqual(view.width);
    expect(back.y + back.height).toBeLessThanOrEqual(view.height);
    expect(back.height).toBeGreaterThanOrEqual(44);
    expect((await thankYou(page).boundingBox())!.width).toBeLessThanOrEqual(view.width);

    await page.touchscreen.tap(back.x + back.width / 2, back.y + back.height / 2);

    await expect(thankYou(page)).toBeHidden();
    await expect(page.locator('el-timeline-stack')).toBeVisible();
  });
});
