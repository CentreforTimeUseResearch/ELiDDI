import { test, expect } from '../fixtures';
import {
  EVENING,
  saveEntryAt,
  entryButton,
  dragBody,
  dragEdge,
  handles,
  handleCentre,
  pressAndMove,
  pointAt,
  times,
  panel,
} from './helpers';
import { clickAt, expectPanelTimes } from '../create-entry/helpers';

// docs/design/flows/move-resize.md, "Enhanced behaviour": the handles stay up
// while the Respondent presses their own Entry, one of its handles, or the
// details panel; any other press dismisses them, as does Escape. And no move or
// resize starts while the panel is open.
test.describe('the handles of the selected Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse; the phone layout uses touch');

  // a press that is not a click (nothing opens or is made by it)
  const press = (locator: import('@playwright/test').Locator) =>
    locator.dispatchEvent('pointerdown');

  test.beforeEach(async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '07:00');
    await saveEntryAt(diaryPage, '06:00'); // its handles are up
    await expect(handles(diaryPage)).toHaveCount(2);
  });

  test('stay for a press on the Entry itself, one of its handles, or the panel', async ({
    diaryPage,
  }) => {
    await press(entryButton(diaryPage, '06:00', '06:30'));
    await expect(handles(diaryPage)).toHaveCount(2);

    await press(handles(diaryPage).first());
    await expect(handles(diaryPage)).toHaveCount(2);

    await press(panel(diaryPage));
    await expect(handles(diaryPage)).toHaveCount(2);
  });

  for (const [name, target] of [
    ['another Entry', (page) => entryButton(page, '07:00', '07:30')],
    [
      'empty time on the same Timeline',
      (page) => page.locator('[data-part="gridline-zone"]').first(),
    ],
    [
      'another Timeline',
      (page) =>
        page.locator('el-horizontal-timeline').nth(1).locator('[data-part="gridline-zone"]'),
    ],
    ['the navbar', (page) => page.locator('el-nav-bar')],
  ] as const) {
    test(`go on a press on ${name}`, async ({ diaryPage }) => {
      await press(target(diaryPage));

      await expect(handles(diaryPage)).toHaveCount(0);
    });
  }

  test('go on a real click on the page background', async ({ diaryPage }) => {
    await diaryPage.mouse.click(5, 600);

    await expect(handles(diaryPage)).toHaveCount(0);
  });

  test('go on Escape', async ({ diaryPage }) => {
    await diaryPage.keyboard.press('Escape');

    await expect(handles(diaryPage)).toHaveCount(0);
  });

  test('and no drag, by body or handle, starts while the details panel is open', async ({
    diaryPage,
  }) => {
    const first = await pointAt(diaryPage, '06:10');
    await diaryPage.mouse.click(first.x, first.y); // opens the Entry in the panel
    await expect(panel(diaryPage)).toHaveClass(/active/);
    const before = await times(diaryPage);

    await dragBody(diaryPage, '06:10', '06:40');
    expect(await times(diaryPage)).toEqual(before);

    await dragEdge(diaryPage, 'end', '06:50');
    expect(await times(diaryPage)).toEqual(before);
    await expect(panel(diaryPage)).toHaveClass(/active/); // still open, nothing lost
  });

  test('a handle is still dragged once the panel is closed', async ({ diaryPage }) => {
    const handle = await handleCentre(diaryPage, 'end');

    await pressAndMove(diaryPage, handle, { x: handle.x + 20 });
    await diaryPage.mouse.up();

    expect(await times(diaryPage)).toEqual(['06:00-06:40', '07:00-07:30']);
  });

  // The handles are 44px across and a slot is 20px: a handle that reached 22px past the
  // edge covered the whole slot beside its Entry, so a click there pressed the handle
  // and made nothing. They reach a few pixels past the edge now, as far as the grip.
  test('a click on the empty slot just after the Entry makes a new block', async ({
    diaryPage,
  }) => {
    await clickAt(diaryPage, '06:30');

    await expectPanelTimes(diaryPage, '06:30', '07:00'); // cut short by the 07:00 Entry
  });

  test('a click on the empty slot just before the Entry makes a new block', async ({
    diaryPage,
  }) => {
    await clickAt(diaryPage, '05:50');

    await expectPanelTimes(diaryPage, '05:50', '06:00');
  });

  test('a handle is still grabbed a few pixels outside its Entry, on the grip', async ({
    diaryPage,
  }) => {
    const handle = await handleCentre(diaryPage, 'end');

    await pressAndMove(diaryPage, { x: handle.x + 4, y: handle.y }, { x: handle.x + 24 });
    await diaryPage.mouse.up();

    expect(await times(diaryPage)).toEqual(['06:00-06:40', '07:00-07:30']);
  });
});
