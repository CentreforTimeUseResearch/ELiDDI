import type { Page } from '@playwright/test';
import { dismissDayChoice } from '../fixtures';

export {
  EVENING,
  saveEntryAt,
  entryButton,
  savedEntries,
  panel,
  times,
} from '../move-resize/helpers';
export { leavePrompt, openEntryAt, editTime } from '../edit-entry/helpers';

/** The Diary day showing, as the store has it: "2026-06-15". */
export const currentDay = (page: Page): Promise<string> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('state')!).state.currentDate);

/** What the hidden polite region last said: "Showing Sunday 14 June, 0 of 6 timelines started". */
export const announcement = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector('.announcer')?.textContent?.trim() ?? '');

export const previousDay = (page: Page) => page.getByRole('button', { name: /^Previous day/ });
export const nextDay = (page: Page) => page.getByRole('button', { name: /^Next day/ });
export const dateButton = (page: Page) => page.locator('.change-date-button');
export const datePicker = (page: Page) => page.getByRole('dialog', { name: 'Choose a day' });

/** Open the date dialog from the date button. */
export async function openDatePicker(page: Page) {
  await dateButton(page).click();
  await datePicker(page).waitFor();
  return datePicker(page);
}

/** What has focus, by its class list and name, for a failure message. */
export const focusedClass = (page: Page): Promise<string> =>
  page.evaluate(() => (document.activeElement as HTMLElement)?.className?.toString() ?? '');

/** An Entry to seed: [start, end] offsets from 04:00, and an Activity (default "sleeping"). */
type SeededEntry = [number, number] | [number, number, string];

type SeededDay = {
  /** Primary activity Entries. */
  primary?: SeededEntry[];
  /** Secondary activity Entries. */
  secondary?: SeededEntry[];
  /** 0 in progress, 100 complete. */
  status: number;
};

/**
 * Put Diaries straight into the stored state and reload, for a state that would
 * take many steps through the page (a completed day, a day long past). Only the
 * Primary and Secondary Dimensions get Entries; the others are empty.
 */
export async function seedDiaries(
  page: Page,
  diaries: Record<string, SeededDay>,
  currentDate: string
) {
  await page.evaluate(
    ([days, current]) => {
      const stored = JSON.parse(localStorage.getItem('state') ?? '{"version":1,"state":{}}');
      const entries = (list: SeededEntry[] = []) =>
        list.map(([startOffsetMins, endOffsetMins, activity], id) => ({
          startOffsetMins,
          endOffsetMins,
          id,
          activity: activity ?? 'sleeping',
        }));
      const out: Record<string, unknown> = {};
      for (const [date, day] of Object.entries(days as Record<string, SeededDay>)) {
        out[date] = {
          timelines: [entries(day.primary), entries(day.secondary), [], [], [], []],
          status: day.status,
        };
      }
      stored.state.diaries = out;
      stored.state.currentDate = current;
      localStorage.setItem('state', JSON.stringify(stored));
    },
    [diaries, currentDate] as const
  );
  await page.reload();
  await dismissDayChoice(page);
}

/** A horizontal swipe with one finger along `y`, in steps: a touch on the phone layout. */
export async function swipe(page: Page, fromX: number, toX: number, y = 400) {
  const session = await page.context().newCDPSession(page);
  const send = (type: string, x = 0) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    });
  await send('touchStart', fromX);
  for (let step = 1; step <= 10; step++) {
    await send('touchMove', fromX + ((toX - fromX) * step) / 10);
    await page.waitForTimeout(20);
  }
  await send('touchEnd');
}
