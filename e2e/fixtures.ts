import { test as base, expect, type Page } from '@playwright/test';

// The onboarding dialog is a walkthrough: "next" on every screen but the last,
// where the same button reads "start". The number of screens comes from the
// study's config, so click through until the button says "start" instead of
// counting. Words come from src/i18n/en.js (onboarding.next / onboarding.start).
export async function completeOnboarding(page: Page) {
  const onboarding = page.locator('el-onboarding');
  await expect(onboarding).toBeVisible();

  // generous upper bound so a broken "start" button fails instead of looping forever
  for (let screen = 0; screen < 50; screen++) {
    const next = onboarding.locator('[data-next]');
    const isLast = (await next.textContent())?.trim() === 'start';
    await next.click();
    if (isLast) {
      await expect(onboarding).toBeHidden();
      return;
    }
  }
  throw new Error('onboarding never reached its "start" button');
}

type Fixtures = {
  /**
   * Fix the browser's clock before the app loads, so "now" is the same on every
   * run (the diary will not let a block pass "now" on the current day). The
   * clock still ticks. Unset: the real clock. Use `test.use({ clockAt: '...' })`.
   */
  clockAt: string | undefined;
  /** A page on the diary as a first-time Respondent sees it: onboarding showing. */
  freshPage: Page;
  /** A page on the diary with onboarding done: the starting point for most scenarios. */
  diaryPage: Page;
};

export const test = base.extend<Fixtures>({
  clockAt: [undefined, { option: true }],
  freshPage: async ({ page, clockAt }, use) => {
    if (clockAt) {
      await page.clock.install({ time: new Date(clockAt) });
    }
    await page.goto('/');
    await expect(page.locator('el-dynamic-timeline')).toBeVisible();
    await use(page);
  },
  diaryPage: async ({ freshPage }, use) => {
    await completeOnboarding(freshPage);
    await use(freshPage);
  },
});

export { expect };
