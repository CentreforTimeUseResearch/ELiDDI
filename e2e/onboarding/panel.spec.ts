import { test, expect } from '../fixtures';
import { back, detailsPanelOpen, goToScreen, lastScreen, next, savedState } from './helpers';

test.describe('Onboarding: the details panel', () => {
  test('the "Add activity details" screen opens the panel, and leaving it closes it', async ({
    freshPage,
  }) => {
    await goToScreen(freshPage, 2);
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(false);

    await next(freshPage).click();
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(true);

    await next(freshPage).click();
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(false);

    await back(freshPage).click();
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(true);

    await back(freshPage).click();
    await expect.poll(() => detailsPanelOpen(freshPage)).toBe(false);
    // walking through onboarding never creates an Entry
    const { diaries } = await savedState(freshPage);
    expect(
      Object.values<{ timelines: unknown[][] }>(diaries).flatMap((d) => d.timelines.flat())
    ).toEqual([]);
    expect(lastScreen).toBeGreaterThan(3);
  });
});
