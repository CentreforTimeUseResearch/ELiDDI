import { test, expect } from '../fixtures';
import {
  EVENING,
  panel,
  saveEntryAt,
  dragEdge,
  dragBody,
  handleCentre,
  pressAndMove,
  times,
} from './helpers';

const SLOT_PX = 20; // one 10-minute slot on the horizontal Timeline

// docs/design/flows/move-resize.md, "Limit reached": the drag stops at the day
// edges and at "now" on the current day, and says so in text. The end of the
// day is off screen to the right: it is covered with the scrolling specs. The 10-minute
// limits (the Entry's own, a neighbour's) are in resize.spec.ts and move.spec.ts.
test.describe('the limits of a drag', () => {
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; the phone layout drags by touch');

  test.describe('the day edges', () => {
    test.use({ clockAt: EVENING });

    test('stop a drag at the start of the day', async ({ diaryPage }) => {
      await saveEntryAt(diaryPage, '04:00');

      // the start handle, pulled two slots beyond the edge of the day
      const handle = await handleCentre(diaryPage, 'start');
      await pressAndMove(diaryPage, handle, { x: handle.x - 2 * SLOT_PX });
      await diaryPage.mouse.up();
      expect(await times(diaryPage)).toEqual(['04:00-04:30']);

      await dragBody(diaryPage, '04:10', '04:00'); // nowhere earlier to go
      expect(await times(diaryPage)).toEqual(['04:00-04:30']);
      await expect(panel(diaryPage)).not.toHaveClass(/active/);
    });

    // #457: the stop at the start of the day is not said to be a limit
    test.fixme('say "limit" in the readout when the start of the day holds an edge (#457)', async ({
      diaryPage,
    }) => {
      await saveEntryAt(diaryPage, '04:00');

      const handle = await handleCentre(diaryPage, 'start');
      await pressAndMove(diaryPage, handle, { x: handle.x - 2 * SLOT_PX });

      await expect(diaryPage.locator('.resize-handle-readout')).toHaveText('04:00 · limit');
      await diaryPage.mouse.up();
    });

    test('still let the Entry grow away from the edge', async ({ diaryPage }) => {
      await saveEntryAt(diaryPage, '04:00');

      await dragEdge(diaryPage, 'end', '04:50');

      expect(await times(diaryPage)).toEqual(['04:00-04:50']);
    });
  });

  test.describe('"now" on the current day', () => {
    test.use({ clockAt: '2026-06-15T06:40:00' });

    test('stops an edge at the current time, and says so', async ({ diaryPage }) => {
      await saveEntryAt(diaryPage, '06:00');

      await dragEdge(diaryPage, 'end', '07:30', { release: false });
      await expect(diaryPage.locator('.resize-handle-readout')).toHaveText('06:40 · limit');
      await diaryPage.mouse.up();

      expect(await times(diaryPage)).toEqual(['06:00-06:40']);
    });

    test('stops a move at the current time', async ({ diaryPage }) => {
      await saveEntryAt(diaryPage, '06:00');

      await dragBody(diaryPage, '06:10', '06:50');

      // 06:00-06:30 may move 10 minutes later at most: it would end at 06:40
      expect(await times(diaryPage)).toEqual(['06:10-06:40']);
    });
  });
});
