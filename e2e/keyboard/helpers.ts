import type { Page } from '@playwright/test';

export {
  EVENING,
  saveEntryAt,
  entryButton,
  savedEntries,
  panel,
  times,
  slotOf,
  offsetOf,
} from '../move-resize/helpers';

/** The Timeline's group, by its Dimension's name: "Primary activity". */
export const timelineGroup = (page: Page, dimension = 'Primary activity') =>
  page.getByRole('group', { name: `${dimension} timeline` });

/** The one stop the Timeline's keyboard roves between, whichever slot or Entry it is on. */
export const rovingStop = (page: Page, dimension = 'Primary activity') =>
  timelineGroup(page, dimension).locator('[role="button"][tabindex="0"]');

/** The name of what has focus: "sleeping, 06:00 to 06:30, Primary activity", or "" for nothing. */
export const focusedName = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    return element?.getAttribute('aria-label') ?? element?.textContent?.trim() ?? '';
  });

/** Whether focus is on a stop inside the Timeline's group, not on the group itself. */
export const focusIsOnStopIn = (page: Page, dimension: string) =>
  page.evaluate((name) => {
    const element = document.activeElement;
    const group = element?.closest('[role="group"]');
    return (
      element?.getAttribute('role') === 'button' &&
      group?.getAttribute('aria-label') === `${name} timeline`
    );
  }, dimension);

/** The status bar's text: what a screen reader is told, and what is shown at the bottom. */
export const statusText = (page: Page) =>
  page.evaluate(() => document.querySelector('.keyboard-status')?.textContent ?? '');

/** Focus the Timeline's stop (whichever it has) and press `keys` in turn. */
export async function press(page: Page, ...keys: string[]) {
  for (const key of keys) {
    await page.keyboard.press(key);
  }
}

/**
 * Put focus on the empty slot at `time` the way a keyboard user gets there:
 * from the start of the day, an hour at a time, then ten minutes at a time.
 * The slot must not be inside an Entry (an Entry is one stop for its whole span).
 */
export async function reachSlot(page: Page, time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  const sinceStart = ((hours * 60 + minutes - 4 * 60 + 24 * 60) % (24 * 60)) / 10;
  await rovingStop(page).focus();
  await page.keyboard.press('Home');
  for (let hour = 0; hour < Math.floor(sinceStart / 6); hour++) {
    await page.keyboard.press('PageDown');
  }
  for (let slot = 0; slot < sinceStart % 6; slot++) {
    await page.keyboard.press('ArrowRight');
  }
}
