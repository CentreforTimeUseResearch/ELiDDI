import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import {
  EVENING,
  clickAt,
  pointAt,
  panel,
  draftHandles,
  chooseFirstActivityAndSave,
} from './helpers';

const readout = (page: Page) => page.locator('.create-preview-readout');
const said = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

// docs/design/flows/create-entry.md, state 3: while painting, a block is shown with a readout
test.describe('the readout while painting', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch painting has its own specs');

  async function holdPaint(page: Page, from: string, to: string) {
    const start = await pointAt(page, from);
    const end = await pointAt(page, to);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move((start.x + end.x) / 2, start.y, { steps: 4 });
    await page.mouse.move(end.x, start.y, { steps: 4 });
  }

  test('shows the block and its start and end, with the panel still closed', async ({
    diaryPage,
  }) => {
    await holdPaint(diaryPage, '06:00', '07:00');

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(diaryPage.locator('.create-preview')).toHaveCount(1);
    await expect(readout(diaryPage)).toHaveText('06:00–07:10'); // end-inclusive: 07:00's slot too
    await diaryPage.mouse.up();
  });

  test('follows the pointer, in either direction', async ({ diaryPage }) => {
    await holdPaint(diaryPage, '07:00', '06:00');

    await expect(readout(diaryPage)).toHaveText('06:00–07:10');
    await diaryPage.mouse.up();
  });

  test('says when the next Entry holds the block back', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:20');
    await chooseFirstActivityAndSave(diaryPage); // an Entry from 06:20

    await holdPaint(diaryPage, '06:00', '07:00');

    await expect(readout(diaryPage)).toHaveText('06:00–06:20 · limit');
    await diaryPage.mouse.up();
  });

  // #512: the flow says the readout shows duration too; it shows only the range
  test.fixme('shows the duration as well (#512)', async ({ diaryPage }) => {
    await holdPaint(diaryPage, '06:00', '07:00');

    await expect(readout(diaryPage)).toContainText(/1\s*h/);
    await diaryPage.mouse.up();
  });
});

// docs/design/flows/create-entry.md, state 2
test.describe('hovering empty time', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'hover is pointer only');

  // #512: "the 10-minute slot under the pointer is lightly highlighted"; nothing changes
  test.fixme('highlights the slot under the pointer (#512)', async ({ diaryPage }) => {
    const { x, y } = await pointAt(diaryPage, '06:00');
    const clip = { x: x - 30, y: y - 40, width: 60, height: 80 };
    await diaryPage.mouse.move(5, 5);
    const away = await diaryPage.screenshot({ clip });

    await diaryPage.mouse.move(x, y, { steps: 3 });

    expect(await diaryPage.screenshot({ clip })).not.toEqual(away);
  });
});

// docs/design/flows/create-entry.md: "If less than 10 minutes is free there, nothing is
// created and the limit is signalled."; a block is cut short by "now" on the current day
test.describe('a click where there is no room, or little', () => {
  test.use({ clockAt: '2026-06-15T06:30:00' });
  test.skip(({ isMobile }) => isMobile, 'a mouse click; taps have their own specs');

  test('at "now" makes nothing, flashes "No room here" and says why', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:30');

    await expect(said(diaryPage, 'No room here: it is after the current time.')).toBeVisible();
    await expect(readout(diaryPage)).toHaveText('No room here');
    await expect(diaryPage.locator('.create-preview--at-limit')).toHaveCount(1);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(draftHandles(diaryPage)).toHaveCount(0);
    await expect(diaryPage.locator('.create-preview')).toHaveCount(0); // the flash goes by itself
  });

  test('later than "now" makes nothing either', async ({ diaryPage }) => {
    await clickAt(diaryPage, '07:00');

    await expect(said(diaryPage, 'No room here: it is after the current time.')).toBeVisible();
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
  });

  test('one slot before "now" makes a 10-minute block, limited by the current time', async ({
    diaryPage,
  }) => {
    await clickAt(diaryPage, '06:20');

    await expect(panel(diaryPage)).toHaveClass(/active/);
    await expect(panel(diaryPage).locator('#startTime')).toHaveValue('06:20');
    await expect(panel(diaryPage).locator('#endTime')).toHaveValue('06:30');
    await expect(
      said(diaryPage, 'New entry 06:20 to 06:30, 10 minutes. Limited by the current time.')
    ).toBeVisible();
  });
});
