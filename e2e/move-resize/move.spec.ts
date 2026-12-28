import { test, expect } from '../fixtures';
import { EVENING, panel, saveEntryAt, dragBody, handles, times } from './helpers';

// docs/design/flows/move-resize.md, "Moving": a press on an Entry's body that
// moves is a drag, not a click (no panel), and release commits it in one step.
// One slot is 10 minutes and 20px wide on the horizontal Timeline.
const SLOT_PX = 20;

test.describe('moving an Entry by its body', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; the phone layout moves by touch');

  test('keeps its duration, opens no panel, and leaves its handles up', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragBody(diaryPage, '06:10', '06:40');

    expect(await times(diaryPage)).toEqual(['06:30-07:00']);
    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    await expect(handles(diaryPage)).toHaveCount(2);
  });

  // the Entry follows the 10-minute slot the pointer is in, measured from the
  // slot it was pressed in: a pointer that has not left a slot has not moved it
  test('snaps to whole 10-minute slots, following the slot the pointer is in', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragBody(diaryPage, '06:10', { time: '06:40', dx: 0.4 * SLOT_PX }); // still in the 06:40 slot
    expect(await times(diaryPage)).toEqual(['06:30-07:00']);

    await dragBody(diaryPage, '06:40', { time: '07:10', dx: 0.6 * SLOT_PX }); // across into the 07:20 slot
    expect(await times(diaryPage)).toEqual(['07:10-07:40']);
  });

  test('works in either direction', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragBody(diaryPage, '06:10', '05:30');

    expect(await times(diaryPage)).toEqual(['05:20-05:50']);
  });

  test('shows the new times while it moves', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragBody(diaryPage, '06:10', '06:50', { release: false });

    await expect(diaryPage.locator('.resize-handle-readout')).toHaveText('06:40–07:10');
    expect(await times(diaryPage)).toEqual(['06:00-06:30']); // nothing is stored until release
    await diaryPage.mouse.up();
    expect(await times(diaryPage)).toEqual(['06:40-07:10']);
  });

  test('trims a neighbour it slides over, down to 10 minutes, and stops there', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');

    await dragBody(diaryPage, '06:10', '07:10', { release: false });
    await expect(diaryPage.locator('.resize-handle-readout')).toContainText('limit');
    await diaryPage.mouse.up();

    // nothing deleted or swapped: the moved Entry stops where the neighbour has 10 minutes left
    expect(await times(diaryPage)).toEqual(['06:50-07:20', '07:20-07:30']);
  });

  test('on a multiple-choice Dimension overlaps its neighbour, which is not adjusted', async ({
    diaryPage,
  }) => {
    const WHO = 3;
    await saveEntryAt(diaryPage, '08:30', WHO);
    await saveEntryAt(diaryPage, '08:00', WHO);

    await dragBody(diaryPage, '08:10', '08:40', { dimension: WHO });

    expect(await times(diaryPage, WHO)).toEqual(['08:30-09:00', '08:30-09:00']);
  });
});
