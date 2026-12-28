import { test, expect } from '../fixtures';
import {
  EVENING,
  saveEntryAt,
  savedEntries,
  dragBody,
  dragEdge,
  handles,
  times,
  panel,
} from './helpers';

// docs/design/flows/move-resize.md, "Cancelled" and "Committed": a drag only
// shows a draft; the store changes on release, in one step, or not at all.
test.describe('cancelling and committing a drag', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse drag; the phone layout drags by touch');

  test('Escape in the middle of a resize puts every Entry back exactly', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:30');
    await saveEntryAt(diaryPage, '06:00'); // touching: a resize trims the other one
    const before = await savedEntries(diaryPage);

    await dragEdge(diaryPage, 'end', '06:50', { release: false });
    await expect(diaryPage.locator('.resize-handle-readout')).toHaveText('06:50');
    await diaryPage.keyboard.press('Escape');
    await diaryPage.mouse.up();

    expect(await savedEntries(diaryPage)).toEqual(before);
    await expect(handles(diaryPage)).toHaveCount(2); // the handles stay up, where they were
    await expect(diaryPage.locator('.resize-handle-readout')).toHaveCount(0);
    expect(await times(diaryPage)).toEqual(['06:00-06:30', '06:30-07:00']);
  });

  test('Escape in the middle of a move that trims a neighbour restores both', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:00');
    await saveEntryAt(diaryPage, '07:00');
    const before = await savedEntries(diaryPage);

    await dragBody(diaryPage, '06:10', '07:10', { release: false });
    await diaryPage.keyboard.press('Escape');
    await diaryPage.mouse.up();

    expect(await savedEntries(diaryPage)).toEqual(before);
    await expect(panel(diaryPage)).not.toHaveClass(/active/); // and the release opens nothing
  });

  test('stores nothing until release, then everything that changed together', async ({
    diaryPage,
  }) => {
    await saveEntryAt(diaryPage, '06:30');
    await saveEntryAt(diaryPage, '06:00');
    const before = await savedEntries(diaryPage);

    await dragEdge(diaryPage, 'end', '06:50', { release: false });
    expect(await savedEntries(diaryPage)).toEqual(before); // a draft on screen only

    await diaryPage.mouse.up();
    expect(await times(diaryPage)).toEqual(['06:00-06:50', '06:50-07:00']); // both, never one
  });

  test('puts a completed Diary back to in progress', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');
    await diaryPage.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('state')!);
      stored.state.diaries[stored.state.currentDate].status = 100;
      localStorage.setItem('state', JSON.stringify(stored));
    });
    await diaryPage.reload();

    await dragBody(diaryPage, '06:10', '06:40');

    expect(await times(diaryPage)).toEqual(['06:30-07:00']);
    const status = await diaryPage.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('state')!);
      return stored.state.diaries[stored.state.currentDate].status;
    });
    expect(status).toBe(0);
  });
});
