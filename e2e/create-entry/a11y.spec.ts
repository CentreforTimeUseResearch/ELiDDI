import { readFileSync } from 'node:fs';
import { test, expect } from '../fixtures';
import { EVENING, clickAt, panel, expectPanelTimes } from './helpers';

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

// The provisional block should be announced politely ("New entry 09:10 to
// 09:40, 30 minutes"), and so should a limit. No live region holds any text
// today (#397).
test.describe('announcements', () => {
  test.skip(({ isMobile }) => isMobile, 'a mouse click; taps have their own specs');

  test.describe('a new block', () => {
    test.use({ clockAt: EVENING });

    test.fixme('is announced in a polite live region (#397)', async ({ diaryPage }) => {
      await clickAt(diaryPage, '06:00');
      await expectPanelTimes(diaryPage, '06:00', '06:30');

      await expect(
        diaryPage.getByRole('status').filter({ hasText: 'New entry 06:00 to 06:30, 30 minutes' })
      ).toBeAttached();
    });
  });

  test.describe('a click in the future', () => {
    test.use({ clockAt: '2026-06-15T07:00:00' });

    test.fixme('says why nothing was made (#397)', async ({ diaryPage }) => {
      await clickAt(diaryPage, '08:00');

      await expect(panel(diaryPage)).not.toHaveClass(/active/);
      await expect(diaryPage.getByRole('status').filter({ hasText: /\S/ })).toBeAttached();
    });
  });
});
