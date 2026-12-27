import { expect, type Page } from '@playwright/test';
import { clickAt, chooseFirstActivityAndSave, panel } from '../create-entry/helpers';

export {
  closeButton,
  EVENING,
  panel,
  saveButton,
  savedEntries,
  expectPanelTimes,
} from '../create-entry/helpers';

/** Make an Entry the way a Respondent does: click empty time (a 30-minute block), choose the first Activity, Save. */
export async function saveEntryAt(page: Page, time: string, dimension = 0) {
  await clickAt(page, time, dimension);
  await expect(panel(page)).toHaveClass(/active/);
  await chooseFirstActivityAndSave(page);
}

/** The Entry's button, by its accessible name: "sleeping, 06:00 to 06:30, Primary activity". */
export const entryButton = (page: Page, start: string, end: string) =>
  page.getByRole('button', { name: new RegExp(`, ${start} to ${end}, `) });

/**
 * Open the Entry that covers `time` with a click. Playwright's own click() on the
 * Entry times out (its label sits over it), so click by coordinates, like a slot.
 */
export async function openEntryAt(page: Page, time: string, dimension = 0) {
  await clickAt(page, time, dimension);
  await expect(panel(page)).toHaveClass(/active/);
}

/** Type a time into one of the panel's fields and leave it, so the panel takes it. */
export async function editTime(page: Page, field: 'start' | 'end', value: string) {
  const input = panel(page).locator(field === 'start' ? '#startTime' : '#endTime');
  await input.fill(value);
  await input.blur();
}

export const deleteButton = (page: Page) => panel(page).locator('.btn-delete-btn');
export const leavePrompt = (page: Page) => panel(page).locator('.leave-prompt');
