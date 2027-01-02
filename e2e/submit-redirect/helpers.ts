import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { completeOnboarding } from '../fixtures';
import { EATING } from '../dialogs/helpers';

// What a study that sets general.diary_days / general.redirect_after_day looks like to the
// Respondent (docs/design/flows/submit-redirect.md). The study's config is rewritten as the page
// reads it, before anything uses it (as e2e/onboarding/variants.spec.ts does for study text), so
// these specs need no dev server of their own: only the default one (accounts off) and the
// weekday_weekend one that already exist.

/**
 * The study's `general` settings to set or change, on top of the config the server serves.
 * `null` removes a setting, for a study that predates it.
 */
export type General = Record<string, unknown>;

/**
 * Open the diary with `general` merged into the study's config, a fixed clock, and onboarding
 * done (`onboard: false` for a study whose questionnaire gate is in the way of onboarding).
 */
export async function openStudy(page: Page, general: General, clockAt: string, onboard = true) {
  await page.clock.install({ time: new Date(clockAt) });
  await page.addInitScript((extra) => {
    let held: unknown;
    Object.defineProperty(window, 'GLOBALS', {
      configurable: true,
      get: () => held,
      set: (value: { DATA?: { general?: Record<string, unknown> } }) => {
        if (value?.DATA?.general) {
          const merged: Record<string, unknown> = { ...value.DATA.general, ...extra };
          for (const key of Object.keys(merged)) if (merged[key] === null) delete merged[key];
          value.DATA.general = merged;
        }
        held = value;
      },
    });
  }, general);
  await page.goto('/');
  if (onboard) {
    await completeOnboarding(page);
  }
}

/** A day that passes the checks that must pass and the advice, so nothing else is asked. */
export const VALID_DAY = {
  primary: [
    [0, 600, 'sleeping'],
    [600, 660, EATING],
    [660, 1440, 'resting'],
  ] as [number, number, string][],
  secondary: [[700, 760, 'reading']] as [number, number, string][],
  status: 0,
};

export const thankYou = (page: Page) => page.getByRole('region', { name: 'Thank you' });
export const completeButton = (page: Page) => page.locator('.validation-complete');
export const dayButton = (page: Page) => page.locator('.change-date-button');

/** Press "Diary complete" for the day showing. */
export async function pressComplete(page: Page) {
  await page.getByRole('button', { name: /Diary checks/ }).click();
  await expect(completeButton(page)).toBeEnabled();
  await completeButton(page).click();
}

/** The Diaries in the stored state as { date: status } (0 in progress, 100 complete). */
export const storedDays = (page: Page): Promise<Record<string, number>> =>
  page.evaluate(() => {
    const { diaries } = JSON.parse(localStorage.getItem('state')!).state;
    return Object.fromEntries(
      Object.entries(diaries as Record<string, { status: number }>).map(([date, diary]) => [
        date,
        diary.status,
      ])
    );
  });
