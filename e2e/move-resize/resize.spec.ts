import { test, expect } from '../fixtures';
import { EVENING, saveEntryAt, dragEdge, handles, times } from './helpers';

// docs/design/flows/move-resize.md, "Resizing" and the rules for single-choice
// Dimensions. The Entry saved last has its handles up, so it is the one dragged.
test.describe('resizing an Entry by an edge', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; the phone layout resizes by touch');

  test('changes only the edge dragged', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragEdge(diaryPage, 'end', '06:50');
    expect(await times(diaryPage)).toEqual(['06:00-06:50']);

    await dragEdge(diaryPage, 'start', '05:30');
    expect(await times(diaryPage)).toEqual(['05:30-06:50']);
    await expect(handles(diaryPage)).toHaveCount(2); // still up at the new position
  });

  test('shows the time of the edge being dragged', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragEdge(diaryPage, 'end', '06:50', { release: false });

    await expect(diaryPage.locator('.resize-handle-readout')).toHaveText('06:50');
    await diaryPage.mouse.up();
  });

  test('extends across a gap and stops where the next Entry starts, which it does not trim', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '07:00');
    await saveEntryAt(diaryPage, '06:00'); // a 30-minute gap between them

    await dragEdge(diaryPage, 'end', '06:50');
    expect(await times(diaryPage)).toEqual(['06:00-06:50', '07:00-07:30']);

    await dragEdge(diaryPage, 'end', '07:20', { release: false });
    await expect(diaryPage.locator('.resize-handle-readout')).toHaveText('07:00 · limit');
    await diaryPage.mouse.up();
    expect(await times(diaryPage)).toEqual(['06:00-07:00', '07:00-07:30']);
  });

  test("moves a touching neighbour's facing edge with it, and never below 10 minutes", async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:30');
    await saveEntryAt(diaryPage, '06:00'); // the two touch at 06:30

    await dragEdge(diaryPage, 'end', '06:50');
    expect(await times(diaryPage)).toEqual(['06:00-06:50', '06:50-07:00']);

    await dragEdge(diaryPage, 'end', '07:20');
    expect(await times(diaryPage)).toEqual(['06:00-06:50', '06:50-07:00']); // the neighbour keeps its 10
  });

  test('extends a touching neighbour when the edge is pulled back', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:30');
    await saveEntryAt(diaryPage, '06:00');

    await dragEdge(diaryPage, 'end', '06:10');

    expect(await times(diaryPage)).toEqual(['06:00-06:10', '06:10-07:00']);
  });

  test('stops 10 minutes from its other edge', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragEdge(diaryPage, 'start', '06:30', { release: false });
    await expect(diaryPage.locator('.resize-handle-readout')).toContainText('limit');
    await diaryPage.mouse.up();

    expect(await times(diaryPage)).toEqual(['06:20-06:30']);
  });

  test('on a multiple-choice Dimension leaves a neighbour alone and may overlap it', async ({
    diaryPage,
  }) => {
    const WHO = 3;
    await saveEntryAt(diaryPage, '08:30', WHO);
    await saveEntryAt(diaryPage, '08:00', WHO); // touching at 08:30

    await dragEdge(diaryPage, 'end', '08:50', { dimension: WHO });

    expect(await times(diaryPage, WHO)).toEqual(['08:00-08:50', '08:30-09:00']);
  });
});
