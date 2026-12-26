import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { test, expect } from '../fixtures';
import { EVENING, clickAt, panel, expectPanelTimes, chooseFirstActivityAndSave } from './helpers';

// docs/design/flows/create-entry.md, Accessibility. Dimension names come from
// the study's config, like the onboarding screens do.
const dimensions: string[] = JSON.parse(readFileSync('config/config.json', 'utf8')).timeline.map(
  (dimension: { name: string }) => dimension.name
);

test.describe('names', () => {
  test.use({ clockAt: EVENING });

  test('each Timeline is a named group with a slot button for its Dimension', async ({
    diaryPage,
  }) => {
    for (const name of dimensions) {
      await expect(diaryPage.getByRole('group', { name: `${name} timeline` })).toBeVisible();
      await expect(
        diaryPage.getByRole('button', { name: `Add entry at 04:00, ${name}` })
      ).toBeAttached();
    }
  });
});

// The provisional block is announced politely ("New entry 09:10 to 09:40, 30
// minutes."), and so is what stops one, in the status bar at the foot of the
// window (role=status), which is text for everyone and a live region for a
// screen reader.
test.describe('announcements', () => {
  test.skip(({ isMobile }) => isMobile, 'a mouse click; taps have their own specs');
  const said = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

  test.describe('a new block', () => {
    test.use({ clockAt: EVENING });

    test('is announced in a polite live region', async ({ diaryPage }) => {
      await clickAt(diaryPage, '06:00');
      await expectPanelTimes(diaryPage, '06:00', '06:30');

      await expect(said(diaryPage, 'New entry 06:00 to 06:30, 30 minutes.')).toBeVisible();
      await expect(diaryPage.getByRole('status').filter({ hasText: 'Limited by' })).toHaveCount(0);
    });

    test('says what cut it short', async ({ diaryPage }) => {
      await clickAt(diaryPage, '06:30');
      await chooseFirstActivityAndSave(diaryPage); // an Entry at 06:30-07:00

      await clickAt(diaryPage, '06:10');

      await expect(
        said(diaryPage, 'New entry 06:10 to 06:30, 20 minutes. Limited by the next entry at 06:30.')
      ).toBeVisible();
    });
  });

  test.describe('the current time', () => {
    test.use({ clockAt: '2026-06-15T07:00:00' });

    test('is named when it cuts a block short', async ({ diaryPage }) => {
      await clickAt(diaryPage, '06:40');

      await expect(
        said(diaryPage, 'New entry 06:40 to 07:00, 20 minutes. Limited by the current time.')
      ).toBeVisible();
    });

    test('is the reason when a click in the future makes nothing', async ({ diaryPage }) => {
      await clickAt(diaryPage, '08:00');

      await expect(panel(diaryPage)).not.toHaveClass(/active/);
      await expect(said(diaryPage, 'No room here: it is after the current time.')).toBeVisible();
    });
  });
});
