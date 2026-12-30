import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  slotOf,
  panel,
  saveButton,
  expectPanelTimes,
  chooseFirstActivityAndSave,
  savedEntries,
} from './helpers';

// docs/design/flows/create-entry.md, phone layout: one vertical Timeline at a time (a
// Dimension select in the top bar), a bottom-sheet panel, the status message at the top
// while the sheet is open, and a tap that makes a 30-minute block. 20px per slot.
// touch.spec.ts covers the gestures; this covers the layout of the create flow itself.
const SLOT_HEIGHT = 20;

test.describe('creating an Entry on a phone', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => !isMobile, 'the phone layout; the desktop specs cover the rest');

  const zone = (page: Page) => page.locator('el-timeline [data-part="gridline-zone"]').first();
  const dimensionSelect = (page: Page) => page.locator('el-timeline-picker select');
  const newEntryMessage = (page: Page) => page.getByRole('status').filter({ hasText: 'New entry' });

  async function tapAt(page: Page, time: string, dy = SLOT_HEIGHT / 2, x?: number) {
    const box = (await zone(page).boundingBox())!;
    await page.touchscreen.tap(x ?? box.x + box.width / 2, box.y + slotOf(time) * SLOT_HEIGHT + dy);
  }

  /** The sheet has finished sliding up: what it overlaps can be measured. */
  const expectSheetOpen = (page: Page) =>
    expect.poll(() => panel(page).evaluate((el) => el.getBoundingClientRect().y)).toBeLessThan(300);

  /** Close the panel with its chevron (nothing was edited, so nothing is asked) and wait for the sheet to slide down. */
  async function closeAndSettle(page: Page) {
    await panel(page).locator('[data-openCloseButton]').tap();
    await expect(panel(page)).not.toHaveClass(/active/);
    const bottom = page.viewportSize()!.height;
    await expect
      .poll(() => panel(page).evaluate((el) => el.getBoundingClientRect().y))
      .toBeGreaterThan(bottom - 160);
  }

  test('the sheet opens inside the screen with Save and the fields reachable', async ({
    diaryPage,
  }) => {
    await tapAt(diaryPage, '06:00');
    await expectPanelTimes(diaryPage, '06:00', '06:30');
    await expectSheetOpen(diaryPage);

    const view = diaryPage.viewportSize()!;
    const sheet = (await panel(diaryPage).boundingBox())!;
    expect(sheet.x).toBeGreaterThanOrEqual(0);
    expect(sheet.x + sheet.width).toBeLessThanOrEqual(view.width + 1);
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(view.height + 1);
    for (const control of [
      panel(diaryPage).locator('[role="combobox"]'),
      panel(diaryPage).locator('#endTime'),
      saveButton(diaryPage),
    ]) {
      await expect(control).toBeInViewport();
    }
  });

  test('the status message names the block and does not cover the Duration fields', async ({
    diaryPage,
  }) => {
    await tapAt(diaryPage, '06:00');
    await expectSheetOpen(diaryPage);

    await expect(newEntryMessage(diaryPage)).toContainText('06:00 to 06:30');
    const message = (await newEntryMessage(diaryPage).boundingBox())!;
    expect(message.y).toBeLessThan(200); // at the top of the screen, as the flow says
    for (const field of ['#duration-hours', '#duration-minutes']) {
      const box = (await panel(diaryPage).locator(field).boundingBox())!;
      expect(message.y < box.y + box.height && box.y < message.y + message.height).toBe(false);
    }
  });

  test('Save by tap stores one Entry, closes the sheet and shows the block in the column', async ({
    diaryPage,
  }) => {
    await tapAt(diaryPage, '06:00');
    await expectSheetOpen(diaryPage);

    await chooseFirstActivityAndSave(diaryPage);

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual([
      expect.objectContaining({ startOffsetMins: 120, endOffsetMins: 150 }),
    ]);
    await expect(
      diaryPage.getByRole('button', { name: /^sleeping, 06:00 to 06:30/ })
    ).toBeVisible();
  });

  // The flow keeps the draft per Dimension, so a switch asks nothing and loses nothing: tapping
  // the block again brings the edited panel back. (An untouched new block is dropped on a
  // switch; the flow does not say either way, so that is not asserted.)
  test('an edited new block is kept per Dimension across a switch', async ({ diaryPage }) => {
    await tapAt(diaryPage, '06:00');
    await expectSheetOpen(diaryPage);
    const endTime = panel(diaryPage).locator('#endTime');
    await endTime.fill('06:50');
    await endTime.blur();

    await dimensionSelect(diaryPage).selectOption({ label: 'Location' });
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual([]);
    await dimensionSelect(diaryPage).selectOption({ label: 'Primary activity' });
    await tapAt(diaryPage, '06:10');

    await expectPanelTimes(diaryPage, '06:00', '06:50');
  });

  // #522: the handles of the Entry just saved are still up, 44px across, and a slot is 20px
  // tall: they used to cover the empty slot beside the Entry, so a tap there made nothing
  test('a tap on the empty slot beside a just-saved Entry makes a new block (#522)', async ({
    diaryPage,
  }) => {
    await tapAt(diaryPage, '06:00');
    await expectSheetOpen(diaryPage);
    await chooseFirstActivityAndSave(diaryPage);
    const bottom = diaryPage.viewportSize()!.height;
    await expect
      .poll(() => panel(diaryPage).evaluate((el) => el.getBoundingClientRect().y))
      .toBeGreaterThan(bottom - 160); // the sheet has slid down: it no longer covers the Timeline

    // 16px into the slot: a tap within about 11px of an Entry's edge opens that Entry (the
    // browser's touch adjustment, not the handle), so the far side of the slot is the clear test
    // on the handles' own centre line, where the hit area (a circle) reaches furthest
    const lane = (await diaryPage
      .locator('[data-part="drag-handles"] .resize-handle')
      .first()
      .boundingBox())!;
    const laneX = lane.x + lane.width / 2;
    await tapAt(diaryPage, '06:30', 16, laneX); // just after the Entry (06:00 to 06:30)
    await expectPanelTimes(diaryPage, '06:30', '07:00');
    await closeAndSettle(diaryPage);

    await tapAt(diaryPage, '05:50', 4, laneX); // just before it, 4px into its slot
    await expectPanelTimes(diaryPage, '05:50', '06:00');
  });
});
