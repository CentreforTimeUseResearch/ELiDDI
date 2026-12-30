import { test, expect } from '../fixtures';
import {
  EVENING,
  clickAt,
  closeButton,
  expectPanelTimes,
  saveButton,
  timelineZone,
} from './helpers';

// docs/design/flows/create-entry.md, "Pointer targets": the controls that act on a block are at
// least 24x24 CSS px; the slots are a deliberate exception, 20px along the time axis at the
// default zoom (144 of them make one day), with zoom to 125% or more making them 25px or more.
// (#525: the flow used to ask 24px of them, which the diary has never met.)
const SLOTS_IN_DAY = 144;
const MIN_TARGET = 24;

test.describe('pointer target sizes', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'the desktop rows; the phone has no zoom and 20px slots');

  const slotWidth = async (page: import('@playwright/test').Page) =>
    (await timelineZone(page).boundingBox())!.width / SLOTS_IN_DAY;

  test('a slot is 20px wide at the default zoom, and 24px or more once zoomed in', async ({
    diaryPage,
  }) => {
    expect(await slotWidth(diaryPage)).toBeCloseTo(20, 0);

    await diaryPage.getByRole('button', { name: 'Zoom in' }).click();

    await expect.poll(() => slotWidth(diaryPage)).toBeGreaterThanOrEqual(MIN_TARGET);
  });

  test('Save and the panel chevron are at least 24x24', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await expectPanelTimes(diaryPage, '06:00', '06:30');

    for (const [name, control] of [
      ['Save', saveButton(diaryPage)],
      ['the chevron', closeButton(diaryPage)],
    ] as const) {
      const box = (await control.boundingBox())!;
      expect(box.width, `${name} width`).toBeGreaterThanOrEqual(MIN_TARGET);
      expect(box.height, `${name} height`).toBeGreaterThanOrEqual(MIN_TARGET);
    }
  });
});
