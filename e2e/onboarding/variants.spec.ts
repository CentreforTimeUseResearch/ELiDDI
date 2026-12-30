import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { expectScreen, goToScreen, lastScreen, next, onboarding, screens, skip } from './helpers';

// specs/onboarding.md, "Not covered": how the walkthrough behaves under the Respondent's
// own settings (forced colours, reduced motion) and with study text that is not the
// English it was written in. Spec 1.9 also promised a per-screen desktop-versus-phone
// screenshot comparison; pixel baselines would differ by platform and font, so what it was
// for (nothing pushed off screen, whatever the layout) is asserted as geometry instead.

const dialogBox = (page: Page) => page.locator('#dialog dialog');

/** The dialog and its two always-needed buttons sit fully inside the viewport. */
async function expectFitsScreen(page: Page, label: string) {
  // the dialog slides to its screen's position over 0.5 s: measure where it ends up
  await dialogBox(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const view = page.viewportSize()!;
  for (const [name, locator] of [
    ['dialog', dialogBox(page)],
    ['next', next(page)],
    ['skip', skip(page)],
  ] as const) {
    const box = (await locator.boundingBox())!;
    expect(box, `${label}: ${name} is on the page`).not.toBeNull();
    expect(box.x, `${label}: ${name} left`).toBeGreaterThanOrEqual(0);
    expect(box.y, `${label}: ${name} top`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${label}: ${name} right`).toBeLessThanOrEqual(view.width + 1);
    expect(box.y + box.height, `${label}: ${name} bottom`).toBeLessThanOrEqual(view.height + 1);
  }
}

test.describe("Onboarding: fit on every screen (the point of 1.9's comparison)", () => {
  test('the dialog and its buttons are inside the viewport on every screen', async ({
    freshPage,
  }) => {
    for (let index = 0; index < screens.length; index++) {
      if (index > 0) {
        await next(freshPage).click();
      }
      await expectScreen(freshPage, index);
      await expectFitsScreen(freshPage, `screen ${index + 1}`);
    }
  });
});

test.describe('Onboarding: forced colours (high contrast)', () => {
  test('every screen can still be read and walked through', async ({ freshPage }) => {
    await freshPage.emulateMedia({ forcedColors: 'active' });

    for (let index = 0; index < screens.length; index++) {
      if (index > 0) {
        await next(freshPage).click();
      }
      await expectScreen(freshPage, index);
      await expect(freshPage.locator('#onboarding-progress')).toBeVisible();
      await expect(next(freshPage)).toBeVisible();
      await expect(skip(freshPage)).toBeVisible();
      await expectFitsScreen(freshPage, `screen ${index + 1}`);
    }
    await next(freshPage).click();
    await expect(onboarding(freshPage)).toBeHidden();
  });

  // "skip" is a text button, like a link: forced colours show its words. "next" is a filled
  // button, and the fill is what forced colours remove, so it needs an edge of its own.
  test('"next" keeps a visible edge when forced colours take away its fill', async ({
    freshPage,
  }) => {
    await freshPage.emulateMedia({ forcedColors: 'active' });

    const edge = await next(freshPage).evaluate((el) => {
      const css = getComputedStyle(el);
      return { width: parseFloat(css.borderTopWidth), style: css.borderTopStyle };
    });
    expect(edge.style).not.toBe('none');
    expect(edge.width).toBeGreaterThan(0);
  });
});

test.describe('Onboarding: reduced motion', () => {
  test('every screen can still be walked through', async ({ freshPage }) => {
    await freshPage.emulateMedia({ reducedMotion: 'reduce' });

    await goToScreen(freshPage, lastScreen);
    await next(freshPage).click();
    await expect(onboarding(freshPage)).toBeHidden();
  });

  // #518: the dialog used to slide 0.5 s to its next position and the spotlight to fade 0.5 s,
  // whatever the setting
  test('the dialog and its backdrop do not animate (#518)', async ({ freshPage }) => {
    await freshPage.emulateMedia({ reducedMotion: 'reduce' });
    await goToScreen(freshPage, 2); // a screen with a modal top: the dialog moves

    const durations = await dialogBox(freshPage).evaluate((el) => ({
      dialog: getComputedStyle(el).transitionDuration,
      backdrop: getComputedStyle(el, '::backdrop').transitionDuration,
    }));
    expect(durations).toEqual({ dialog: '0s', backdrop: '0s' });
  });
});

// Only an English catalogue exists, so the words around the walkthrough cannot be in
// another language yet; the walkthrough's own text comes from the study's config, which can.
// The config is rewritten as the page reads it, before anything uses it. Odd screens get
// German with one very long word, even screens get Japanese with no spaces to break at.
const LONG_WORD = 'Donaudampfschifffahrtsgesellschaftskapitaensmuetzenabzeichen';
const JAPANESE = '長い説明文は画面の端で折り返されなければなりません。';

async function useStudyText(page: Page, size: number) {
  await page.addInitScript(
    ({ word, japanese, size }) => {
      let held: unknown;
      Object.defineProperty(window, 'GLOBALS', {
        configurable: true,
        get: () => held,
        set: (value: { DATA?: { instructions?: { title: string; text: string }[] } }) => {
          value?.DATA?.instructions?.forEach((screen, index) => {
            const german = index % 2 === 0;
            screen.title = german ? `Einführung für Teilnehmende ${index}` : `${word} ${word}`;
            screen.text = german
              ? `${word} `.repeat(size) + 'Lorem ipsum dolor sit amet. '.repeat(size * 3)
              : japanese.repeat(size * 4);
          });
          held = value;
        },
      });
    },
    { word: LONG_WORD, japanese: JAPANESE, size }
  );
  await page.goto('/');
  await expect(onboarding(page)).toBeVisible();
}

async function walkThrough(page: Page) {
  for (let index = 0; index < screens.length; index++) {
    if (index > 0) {
      await next(page).click();
    }
    await expect(page.locator('#onboarding-progress')).toHaveAttribute('value', String(index + 1));
    await expectFitsScreen(page, `screen ${index + 1}`);
  }
}

test.describe('Onboarding: study text in another language', () => {
  test('long German and Japanese text does not push the buttons off screen', async ({ page }) => {
    await useStudyText(page, 2); // 200 to 300 characters a screen, about double the default

    await expect(page.locator('el-onboarding h4')).toContainText('Einführung');
    await walkThrough(page);
  });

  // #519: a modal-top screen used to run off the bottom (phone) or the top (screen 4) of the screen with long text
  test('very long text still fits the screen (#519)', async ({ page }) => {
    await useStudyText(page, 6);

    await walkThrough(page);
  });
});
