import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { editTime } from '../edit-entry/helpers';
import {
  EVENING,
  clickAt,
  edgeAt,
  handleCentre,
  timelineZone,
  panel,
  expectPanelTimes,
  chooseFirstActivityAndSave,
  savedEntries,
  offsetOf,
} from './helpers';

// docs/design/flows/create-entry.md, state 6: "editing the panel's time fields moves the
// block likewise" (the block follows the panel as the panel follows the block).
test.describe("editing the panel's time fields", () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse click makes the block; the fields are the same');

  /** How long the drawn block is, in minutes, read from the distance between its handles. */
  async function drawnMinutes(page: Page) {
    const start = await handleCentre(page, 'start');
    const end = await handleCentre(page, 'end');
    const zone = (await timelineZone(page).boundingBox())!;
    return Math.round(((end.x - start.x) / zone.width) * 1440);
  }

  const duration = (page: Page) => ({
    hours: panel(page).locator('#duration-hours'),
    minutes: panel(page).locator('#duration-minutes'),
  });

  test.beforeEach(async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00'); // a 30-minute block, 06:00 to 06:30
    await expectPanelTimes(diaryPage, '06:00', '06:30');
    expect(await drawnMinutes(diaryPage)).toBe(30);
  });

  test('a later End lengthens the block, and the duration follows', async ({ diaryPage }) => {
    await editTime(diaryPage, 'end', '07:00');

    await expectPanelTimes(diaryPage, '06:00', '07:00');
    expect(await drawnMinutes(diaryPage)).toBe(60);
    await expect(duration(diaryPage).hours).toHaveValue('1');
    await expect(duration(diaryPage).minutes).toHaveValue('0');
  });

  test('an earlier Start lengthens the block at its start, and the end stays', async ({
    diaryPage,
  }) => {
    await editTime(diaryPage, 'start', '05:30');

    await expectPanelTimes(diaryPage, '05:30', '06:30');
    expect(await drawnMinutes(diaryPage)).toBe(60);
    const start = await handleCentre(diaryPage, 'start');
    expect(Math.abs(start.x - (await edgeAt(diaryPage, '05:30')).x)).toBeLessThan(2);
  });

  test('a new Duration moves the End, and the block follows', async ({ diaryPage }) => {
    await duration(diaryPage).hours.fill('0');
    await duration(diaryPage).minutes.fill('45');
    await duration(diaryPage).minutes.blur();

    await expectPanelTimes(diaryPage, '06:00', '06:45');
    expect(await drawnMinutes(diaryPage)).toBe(45);
  });

  test('what Save stores is the edited span', async ({ diaryPage }) => {
    await editTime(diaryPage, 'end', '07:00');

    await chooseFirstActivityAndSave(diaryPage);

    expect(await savedEntries(diaryPage)).toEqual([
      expect.objectContaining({
        startOffsetMins: offsetOf('06:00'),
        endOffsetMins: offsetOf('07:00'),
      }),
    ]);
  });
});
