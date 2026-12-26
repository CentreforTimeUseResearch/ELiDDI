import { expect, test } from '../fixtures';
import { savedState } from '../onboarding/helpers';

test.describe('Cancelling a new Entry', () => {
  test.beforeEach(async ({ diaryPage }) => {
    await diaryPage.clock.setFixedTime(new Date(2026, 11, 26, 16));
    await diaryPage.reload();
  });

  for (const gesture of ['click', 'drag'] as const) {
    test(`Escape after a ${gesture} leaves the Diary unchanged`, async ({
      diaryPage: page,
      isMobile,
    }) => {
      test.skip(isMobile, 'This scenario uses a mouse gesture.');
      const before = (await savedState(page)).diaries;
      const timeline = page.locator('el-horizontal-timeline').first();
      const zone = timeline.locator('[data-part="gridline-zone"]').first();
      await zone.scrollIntoViewIfNeeded();
      const area = await zone.boundingBox();
      expect(area).not.toBeNull();
      const { x, y, width, height } = area!;
      const start = { x: x + width * 0.18, y: y + height / 2 };

      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      if (gesture === 'drag') await page.mouse.move(x + width * 0.27, start.y, { steps: 5 });
      await page.mouse.up();

      await expect(page.locator('el-details-panel')).toHaveClass(/active/);
      await expect(timeline.locator('.create-preview')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('el-details-panel')).not.toHaveClass(/active/);
      await expect(timeline.locator('.create-preview')).toHaveCount(0);
      expect((await savedState(page)).diaries).toEqual(before);
    });
  }
  for (const field of ['Activity', 'Start time'] as const) {
    test(`Escape from the ${field} field leaves the Diary unchanged`, async ({
      diaryPage: page,
    }) => {
      const before = (await savedState(page)).diaries;
      const timeline = page.locator('el-horizontal-timeline:visible, el-timeline:visible').first();
      const panel = page.locator('el-details-panel');
      await timeline
        .getByRole('button', { name: /Add entry at/ })
        .first()
        .press('Enter');
      await expect(panel).toHaveClass(/active/);
      await expect(timeline.locator('.create-preview')).toBeVisible();

      const activity = panel.getByRole('combobox');
      const popover = panel.locator('[popover]');
      await expect(activity).toBeFocused();
      await expect(popover).toBeVisible();

      if (field === 'Activity') {
        await page.keyboard.press('Escape');
        await expect(popover).toBeHidden();
        await expect(panel).toHaveClass(/active/);
      } else {
        await panel.getByRole('textbox', { name: /Start time/ }).focus();
      }

      await page.keyboard.press('Escape');
      await expect(panel).not.toHaveClass(/active/);
      await expect(timeline.locator('.create-preview')).toHaveCount(0);
      expect((await savedState(page)).diaries).toEqual(before);
    });
  }
});
