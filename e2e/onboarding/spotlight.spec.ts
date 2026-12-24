import { test, expect } from '../fixtures';
import { expectScreen, next, screens, skip } from './helpers';

test.describe('Onboarding: spotlight and position', () => {
  test('the spotlight and modal position follow the screen, and the buttons stay reachable', async ({
    freshPage,
  }) => {
    const viewport = freshPage.viewportSize()!;
    for (let index = 0; index < screens.length; index++) {
      if (index > 0) {
        await next(freshPage).click();
      }
      await expectScreen(freshPage, index);
      const [x, y, size] = screens[index].spotlight;
      const style = await freshPage.locator('#dialog').evaluate((el) => {
        const css = getComputedStyle(el);
        return {
          x: css.getPropertyValue('--spotlight1-x').trim(),
          y: css.getPropertyValue('--spotlight1-y').trim(),
          size: css.getPropertyValue('--spotlight-size').trim(),
          top: css.getPropertyValue('--modal-y-pos').trim(),
        };
      });
      expect(style, `screen ${index + 1}`).toEqual({
        x: `${x}%`,
        y: `${y}%`,
        size: `${size}%`,
        top: `${screens[index].modalTop ?? 0}px`,
      });

      // "next" (or "start") and "skip" must be inside the viewport to be pressed
      for (const button of [next(freshPage), skip(freshPage)]) {
        const box = (await button.boundingBox())!;
        expect(box, `screen ${index + 1}`).not.toBeNull();
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      }
    }
  });
});
