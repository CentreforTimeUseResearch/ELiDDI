import { test, expect } from '../fixtures';

// #543: the diary has one level-one heading, so a screen reader user moving by
// headings has somewhere to start. It is visually hidden: the nav bar already
// says where the Respondent is.
test('the diary has one level-one heading', async ({ diaryPage }) => {
  await expect(diaryPage.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(diaryPage.getByRole('heading', { level: 1 })).toHaveText('Time use diary');
});
