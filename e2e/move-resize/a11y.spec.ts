import { test, expect } from '../fixtures';
import { editTime } from '../edit-entry/helpers';
import { EVENING, saveEntryAt, entryButton, dragBody, dragEdge, panel, times } from './helpers';

// docs/design/flows/move-resize.md, Accessibility: drag progress and limits are
// announced through a polite live region (#452), and a drag is never the only
// way to move an Entry: the keyboard grab mode and the panel's time fields give
// the same change.
test.describe('moving an Entry without a pointer, and the announcements of a drag', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse and a keyboard; the phone has its own specs');

  const statusText = (page: import('@playwright/test').Page) =>
    page.locator('[role="status"], [aria-live="polite"]').allTextContents();

  test('a move is announced through a live region (#452)', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragBody(diaryPage, '06:10', '06:40');

    expect((await statusText(diaryPage)).join(' ')).toContain('Moved to 06:30 to 07:00.');
  });

  test('a resize says which neighbour moved with it (#452)', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:30');
    await saveEntryAt(diaryPage, '06:00'); // touching at 06:30

    await dragEdge(diaryPage, 'end', '06:50');

    expect((await statusText(diaryPage)).join(' ')).toContain(
      'Resized to 06:00 to 06:50. The next entry now starts at 06:50.'
    );
  });

  test('reaching a limit is announced, with its reason (#452)', async ({ diaryPage }) => {
    await saveEntryAt(diaryPage, '06:00');

    await dragEdge(diaryPage, 'start', '06:30', { release: false });
    const said = (await statusText(diaryPage)).join(' ');
    await diaryPage.mouse.up();

    expect(said).toContain('Limit reached: an entry must last at least 10 minutes.');
  });

  test.describe('compared with a drag', () => {
    // the same 30-minute Entry at 06:00 on Primary and on Secondary: one moved by
    // the pointer to 06:30-07:00, the other by another way, and they must agree
    const SECONDARY = 1;
    const secondary = (page: import('@playwright/test').Page) =>
      page.locator('el-horizontal-timeline').nth(SECONDARY);

    test.beforeEach(async ({ diaryPage }) => {
      await saveEntryAt(diaryPage, '06:00', SECONDARY);
      await saveEntryAt(diaryPage, '06:00');
      await dragBody(diaryPage, '06:10', '06:40'); // the pointer: 06:30-07:00
      expect(await times(diaryPage)).toEqual(['06:30-07:00']);
    });

    test('the keyboard grab mode makes the same move as a drag', async ({ diaryPage }) => {
      await secondary(diaryPage)
        .getByRole('button', { name: /, 06:00 to 06:30, / })
        .focus();
      await diaryPage.keyboard.press('Space');
      for (let i = 0; i < 3; i++) await diaryPage.keyboard.press('ArrowRight');
      await diaryPage.keyboard.press('Enter');

      expect(await times(diaryPage, SECONDARY)).toEqual(await times(diaryPage));
    });

    test("the panel's time fields make the same change as a drag", async ({ diaryPage }) => {
      const box = (await secondary(diaryPage)
        .locator('[data-part="gridline-zone"]')
        .boundingBox())!;
      await diaryPage.mouse.click(box.x + (12.5 * box.width) / 144, box.y + box.height / 2); // 06:00 slot 2
      await expect(panel(diaryPage)).toHaveClass(/active/);
      await editTime(diaryPage, 'end', '07:00');
      await editTime(diaryPage, 'start', '06:30');
      await panel(diaryPage).locator('.btn-save-btn').click();

      expect(await times(diaryPage, SECONDARY)).toEqual(await times(diaryPage));
    });

    test('a drag, an Escape and a release raise no console errors', async ({ diaryPage }) => {
      const errors: string[] = [];
      diaryPage.on(
        'console',
        (message) => message.type() === 'error' && errors.push(message.text())
      );
      diaryPage.on('pageerror', (error) => errors.push(error.message));

      await dragBody(diaryPage, '06:40', '07:10');
      await dragEdge(diaryPage, 'end', '07:30', { release: false });
      await diaryPage.keyboard.press('Escape');
      await diaryPage.mouse.up();
      await dragEdge(diaryPage, 'end', '07:20');

      expect(errors).toEqual([]);
    });
  });
});
