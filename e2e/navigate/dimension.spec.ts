import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { EVENING, currentDay, previousDay, swipe } from './helpers';

// docs/design/flows/navigate.md, state 6 and the accessibility notes: on desktop the
// Dimension row labels are a vertical tab list named "Dimensions" (one Tab stop, Down and
// Up move and select and wrap, Home and End go to the ends); on a phone a native select
// named "Dimension" and a horizontal swipe change it, a swipe never changes the day, and
// the choice is kept across a day change.
const DIMENSIONS = [
  'Primary activity',
  'Secondary activity',
  'Location',
  'Who',
  'Device',
  'Enjoyment',
];

test.describe('switching Dimension on a desktop', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'the tab list is the desktop control');

  const tabs = (page: Page) => page.getByRole('tablist', { name: 'Dimensions' }).getByRole('tab');
  const selected = (page: Page) => page.locator('[role="tab"][aria-selected="true"]');

  test('the labels are a tab list of the six, with one Tab stop and the Primary one selected', async ({
    diaryPage,
  }) => {
    await expect(tabs(diaryPage)).toHaveText(DIMENSIONS);
    await expect(selected(diaryPage)).toHaveText('Primary activity');
    await expect(diaryPage.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
    await expect(diaryPage.getByRole('tablist', { name: 'Dimensions' })).toHaveAttribute(
      'aria-orientation',
      'vertical'
    );
  });

  test('Down and Up move and select, round the ends; Home and End go to the ends', async ({
    diaryPage,
  }) => {
    await selected(diaryPage).focus();

    await diaryPage.keyboard.press('ArrowDown');
    await expect(selected(diaryPage)).toHaveText('Secondary activity');
    await expect(selected(diaryPage)).toBeFocused();

    await diaryPage.keyboard.press('End');
    await expect(selected(diaryPage)).toHaveText('Enjoyment');
    await diaryPage.keyboard.press('ArrowDown'); // round to the start
    await expect(selected(diaryPage)).toHaveText('Primary activity');
    await diaryPage.keyboard.press('ArrowUp'); // and round to the end
    await expect(selected(diaryPage)).toHaveText('Enjoyment');
    await diaryPage.keyboard.press('Home');
    await expect(selected(diaryPage)).toHaveText('Primary activity');
  });

  test('a click on a label selects it, and the choice is kept when the day changes', async ({
    diaryPage,
  }) => {
    await tabs(diaryPage).filter({ hasText: 'Location' }).click();
    await expect(selected(diaryPage)).toHaveText('Location');

    await previousDay(diaryPage).click();

    await expect(selected(diaryPage)).toHaveText('Location');
  });
});

test.describe('switching Dimension on a phone', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => !isMobile, 'the phone layout');

  const select = (page: Page) => page.getByRole('combobox', { name: 'Dimension' });

  test('the select lists the six, and keeps focus as it changes', async ({ diaryPage }) => {
    await expect(select(diaryPage).locator('option')).toHaveText(DIMENSIONS);
    await select(diaryPage).focus();

    await select(diaryPage).selectOption({ label: 'Location' });

    await expect(select(diaryPage)).toHaveValue('2');
    await expect(select(diaryPage)).toBeFocused();
  });

  test('a swipe along the Timelines moves to the next and the previous Dimension, never to another day', async ({
    diaryPage,
  }) => {
    await expect(select(diaryPage)).toHaveValue('0');

    await swipe(diaryPage, 350, 60); // towards the next
    await expect(select(diaryPage)).toHaveValue('1');
    await swipe(diaryPage, 350, 60);
    await expect(select(diaryPage)).toHaveValue('2');
    await swipe(diaryPage, 60, 350); // back
    await expect(select(diaryPage)).toHaveValue('1');

    expect(await currentDay(diaryPage)).toBe('2026-06-15');
  });
});
