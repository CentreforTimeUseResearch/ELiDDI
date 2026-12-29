import { test, expect } from '../fixtures';
import { EVENING, panel, savedEntries, focusedName, reachSlot, saveEntryAt } from './helpers';

// docs/design/flows/keyboard-interaction.md, key map "On slot": Enter creates the default
// block and opens the panel; Space starts a create that Shift+arrow extends; Escape
// cancels. Choosing an Activity and saving by keyboard is create-entry/keyboard.spec.ts.
test.describe('creating an Entry from a slot with the keyboard', () => {
  test.use({ clockAt: EVENING });
  test.skip(
    ({ isMobile }) => isMobile,
    'a physical keyboard; the phone has no keyboard of its own'
  );

  const slotName = (time: string) => `Add entry at ${time}, Primary activity`;

  test.beforeEach(async ({ diaryPage }) => {
    // one Entry, so that the Timeline's keyboard is the one in use and there is a stop to rove from
    await saveEntryAt(diaryPage, '06:00');
    await diaryPage.keyboard.press('Escape');
    await reachSlot(diaryPage, '09:00');
    expect(await focusedName(diaryPage)).toBe(slotName('09:00'));
  });

  test('Escape cancels it: nothing is stored and focus is back on the slot', async ({
    diaryPage,
  }) => {
    const before = await savedEntries(diaryPage);
    await diaryPage.keyboard.press('Enter');
    await expect(panel(diaryPage)).toHaveClass(/active/);

    await diaryPage.keyboard.press('Escape'); // the Activity list
    await diaryPage.keyboard.press('Escape'); // the panel

    await expect(panel(diaryPage)).not.toHaveClass(/active/);
    expect(await savedEntries(diaryPage)).toEqual(before);
    expect(await focusedName(diaryPage)).toBe(slotName('09:00'));
  });

  // #474: Space does nothing on a slot, and Shift+arrow only moves focus
  test.fixme('Space starts a create that Shift+arrow extends (#474)', async ({ diaryPage }) => {
    await diaryPage.keyboard.press('Space');
    await diaryPage.keyboard.press('Shift+ArrowRight');
    await diaryPage.keyboard.press('Shift+ArrowRight');
    await diaryPage.keyboard.press('Enter');

    await expect(panel(diaryPage)).toHaveClass(/active/);
    await expect(panel(diaryPage).locator('#startTime')).toHaveValue('09:00');
    await expect(panel(diaryPage).locator('#endTime')).not.toHaveValue('09:30'); // not the default block
  });
});
