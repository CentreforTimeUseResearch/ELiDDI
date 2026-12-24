import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

type Instruction = {
  title: string;
  spotlight: [number, number, number];
  modalTop?: string;
  showPanel?: string;
};

// The walkthrough comes from the study's config, so tests read the same file
// the dev server was started from instead of repeating its headings.
const config = JSON.parse(readFileSync('config/config.json', 'utf8'));
export const screens: Instruction[] = config.instructions;
export const lastScreen = screens.length - 1;

export const onboarding = (page: Page) => page.locator('el-onboarding');
export const next = (page: Page) => onboarding(page).locator('[data-next]');
export const back = (page: Page) => onboarding(page).locator('[data-back]');
export const skip = (page: Page) => page.locator('#dialog [data-close]');
export const progress = (page: Page) => page.locator('#onboarding-progress');

/** The persisted part of the store (src/store/persistence.js), or undefined before the first save. */
export async function savedState(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('state');
    return raw ? JSON.parse(raw).state : undefined;
  });
}

/** Asserts that onboarding is showing the screen at this zero-based index. */
export async function expectScreen(page: Page, index: number) {
  await expect(page.locator('el-onboarding h4')).toHaveText(screens[index].title);
  await expect(progress(page)).toHaveAttribute('max', String(screens.length));
  await expect(progress(page)).toHaveAttribute('value', String(index + 1));
  await expect(progress(page)).toHaveText(`${index + 1} of ${screens.length}`);
  if (index === 0) {
    await expect(back(page)).toHaveCount(0);
  } else {
    await expect(back(page)).toBeVisible();
  }
  if (index === lastScreen) {
    await expect(next(page)).toHaveText('start');
    await expect(next(page)).toHaveClass(/last/);
  } else {
    await expect(next(page)).toHaveText('next');
  }
}

/** From screen 1, clicks "next" until the screen at this index is showing. */
export async function goToScreen(page: Page, index: number) {
  for (let i = 0; i < index; i++) {
    await next(page).click();
  }
  await expectScreen(page, index);
}

/**
 * Whether the details panel (which the "Add activity details" screen opens) is
 * on screen. It is always in the page and slides in from beyond the right edge.
 */
export async function detailsPanelOpen(page: Page) {
  return page.evaluate(() => {
    const panel = document.querySelector('el-details-panel');
    if (!panel) {
      return false;
    }
    const { left, right } = panel.getBoundingClientRect();
    return left < window.innerWidth && right > 0;
  });
}
