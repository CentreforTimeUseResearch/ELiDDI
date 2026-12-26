import { test, expect } from '../fixtures';
import {
  EVENING,
  clickAt,
  paint,
  edgeAt,
  handleCentre,
  dragHandle,
  dragBlock,
  pressAndMove,
  draftHandles,
  expectPanelTimes,
  chooseFirstActivityAndSave,
  savedEntries,
} from './helpers';

// docs/design/flows/create-entry.md, state 6: while the panel is open the
// provisional block can still be changed by pointer, like a saved Entry. The
// panel's times follow on release. Limits are the ones that apply to painting,
// except that no saved Entry is trimmed: a draft stops at its neighbours.
test.describe('adjusting the block before saving', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch has its own specs');

  test('the start can go earlier, then the end later, and both are kept', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await expectPanelTimes(diaryPage, '06:00', '06:30');

    await dragHandle(diaryPage, 'start', '05:30');
    await expectPanelTimes(diaryPage, '05:30', '06:30');

    await dragHandle(diaryPage, 'end', '07:00');
    await expectPanelTimes(diaryPage, '05:30', '07:00');
  });

  test('pressing the body and dragging moves the block, keeping its length', async ({
    diaryPage,
  }) => {
    await paint(diaryPage, '06:00', '07:00'); // 06:00-07:10
    await expectPanelTimes(diaryPage, '06:00', '07:10');

    await dragBlock(diaryPage, '06:30', '07:00');

    await expectPanelTimes(diaryPage, '06:30', '07:40');
  });

  test('a press on empty time elsewhere paints a fresh block in its place', async ({
    diaryPage,
  }) => {
    await clickAt(diaryPage, '07:00');
    await expectPanelTimes(diaryPage, '07:00', '07:30');

    await paint(diaryPage, '04:30', '05:00');

    await expectPanelTimes(diaryPage, '04:30', '05:10');
    await expect(draftHandles(diaryPage)).toHaveCount(2);
  });

  test('Escape in the middle of a drag puts the block back', async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await expectPanelTimes(diaryPage, '06:00', '06:30');
    const before = await handleCentre(diaryPage, 'start');

    await pressAndMove(diaryPage, before, await edgeAt(diaryPage, '05:00'));
    const during = await handleCentre(diaryPage, 'start');
    expect(during.x).toBeLessThan(before.x); // the drag was live
    await diaryPage.keyboard.press('Escape');
    await diaryPage.mouse.up();

    const after = await handleCentre(diaryPage, 'start');
    expect(after.x).toBeCloseTo(before.x, 0);
    await expectPanelTimes(diaryPage, '06:00', '06:30');
  });
});

// "Dragging the provisional block never changes a saved Entry; it stops at its
// neighbours (single-choice), the day edges and 'now'."
test.describe('a draft next to a saved Entry', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; touch has its own specs');

  test.beforeEach(async ({ diaryPage }) => {
    await clickAt(diaryPage, '06:00');
    await chooseFirstActivityAndSave(diaryPage); // an Entry at 06:00-06:30
    await clickAt(diaryPage, '07:00');
    await expectPanelTimes(diaryPage, '07:00', '07:30');
  });

  test('its start handle stops where the Entry ends', async ({ diaryPage }) => {
    const entries = await savedEntries(diaryPage);

    await dragHandle(diaryPage, 'start', '06:10');

    await expectPanelTimes(diaryPage, '06:30', '07:30');
    expect(await savedEntries(diaryPage)).toEqual(entries);
  });

  test('moving the block over the Entry stops at its edge, length kept', async ({ diaryPage }) => {
    const entries = await savedEntries(diaryPage);

    await dragBlock(diaryPage, '07:10', '06:10');

    await expectPanelTimes(diaryPage, '06:30', '07:00');
    expect(await savedEntries(diaryPage)).toEqual(entries);
  });
});
