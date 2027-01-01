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

// Under a fixed or weekday_weekend study the date dialog opens by itself each
// time the diary opens (#554, docs/design/flows/navigate.md). Most specs are
// not about that, so this closes it the way a Respondent would (Escape), and
// does nothing for a study that does not open it. Call it after any load or
// reload of a restricted study's diary once onboarding is done.
export async function dismissDayChoice(page: Page) {
  const mode = await page.evaluate(
    () =>
      (
        window as unknown as {
          GLOBALS: { DATA: { general: { day_restriction?: { mode?: string } } } };
        }
      ).GLOBALS.DATA.general.day_restriction?.mode
  );
  if (mode !== 'fixed' && mode !== 'weekday_weekend') {
    return;
  }
  const dialog = page.getByRole('dialog', { name: 'Choose a day' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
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
    await dismissDayChoice(freshPage);
    await use(freshPage);
  },
});

export { expect };
