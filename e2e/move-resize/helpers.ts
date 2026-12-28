import { expect, type Page } from '@playwright/test';
import { edgeAt, handleCentre, pointAt, pressAndMove, savedEntries } from '../create-entry/helpers';

export {
  EVENING,
  panel,
  savedEntries,
  edgeAt,
  pointAt,
  pressAndMove,
  handleCentre,
  finger,
  slotOf,
  offsetOf,
  scrollLeft,
  maxScrollLeft,
} from '../create-entry/helpers';
export { saveEntryAt, entryButton } from '../edit-entry/helpers';

/** The handles showing on a Dimension's Timeline: two for the selected Entry, none otherwise. */
export const handles = (page: Page, dimension = 0) =>
  page
    .locator('el-horizontal-timeline')
    .nth(dimension)
    .locator('[data-part="drag-handles"] .resize-handle');

/** What the Timeline has stored, as "06:00-06:30" strings in time order: easy to read in a failure. */
export async function times(page: Page, dimension = 0) {
  const clock = (offset: number) => {
    const minutes = (offset + 4 * 60) % (24 * 60);
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  };
  return (await savedEntries(page, dimension))
    .sort((a, b) => a.startOffsetMins - b.startOffsetMins || a.id - b.id)
    .map((entry) => `${clock(entry.startOffsetMins)}-${clock(entry.endOffsetMins)}`);
}

/**
 * Press an Entry's body at `from`, move in steps to `to` (a time, or a time
 * plus a pixel offset along the axis), and release unless `release` is false.
 */
export async function dragBody(
  page: Page,
  from: string,
  to: string | { time: string; dx: number },
  { dimension = 0, release = true } = {}
) {
  const start = await pointAt(page, from, dimension);
  const target = typeof to === 'string' ? { time: to, dx: 0 } : to;
  const end = await pointAt(page, target.time, dimension);
  await pressAndMove(page, start, { x: end.x + target.dx });
  if (release) {
    await page.mouse.up();
  }
}

/**
 * Press the selected Entry's `which` handle and drag it to the line at `to`
 * (an edge between two slots), and release unless `release` is false. The
 * handles must be showing: the Entry saved last, or opened, or just moved.
 */
export async function dragEdge(
  page: Page,
  which: 'start' | 'end',
  to: string,
  { dimension = 0, release = true } = {}
) {
  await expect(handles(page, dimension)).toHaveCount(2);
  const from = await handleCentre(page, which, dimension);
  const target = await edgeAt(page, to, dimension);
  await pressAndMove(page, from, target);
  if (release) {
    await page.mouse.up();
  }
}
