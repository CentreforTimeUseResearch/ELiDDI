import { test, expect } from '../fixtures';
import {
  EVENING,
  clickAt,
  paint,
  dragHandle,
  panel,
  closeButton,
  chooseFirstActivityAndSave,
} from './helpers';
import { editTime, leavePrompt } from '../edit-entry/helpers';

// The create flow end to end (click, paint, adjust, edit the fields, cancel, save) raises no
// uncaught error and writes nothing to the console as an error.
test.describe('the create flow', () => {
  test.use({ clockAt: EVENING });
  test.skip(({ isMobile }) => isMobile, 'a mouse flow');

  test('raises no errors', async ({ diaryPage }) => {
    const errors: string[] = [];
    diaryPage.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    diaryPage.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(`console: ${message.text()}`);
      }
    });

    await clickAt(diaryPage, '06:00'); // a block, then adjusted by hand and by field
    await dragHandle(diaryPage, 'end', '07:00');
    await editTime(diaryPage, 'start', '05:30');
    await closeButton(diaryPage).click(); // cancelled: it asks first, as there is an edit
    await leavePrompt(diaryPage).getByRole('button', { name: 'Discard' }).click();
    await expect(panel(diaryPage)).not.toHaveClass(/active/);

    await paint(diaryPage, '06:00', '07:00'); // painted, saved
    await chooseFirstActivityAndSave(diaryPage);
    await clickAt(diaryPage, '08:00'); // a second one, refused by nothing, cancelled by Escape
    await diaryPage.keyboard.press('Escape');

    expect(errors).toEqual([]);
  });
});
