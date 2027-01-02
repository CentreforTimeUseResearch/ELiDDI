import { test, expect, type Page } from '@playwright/test';
import { dismissDayChoice } from '../fixtures';
import { VALID_DAY, openStudy, pressComplete, thankYou } from './helpers';

// docs/design/flows/submit-redirect.md, "questionnaire": after a submitted day the browser goes
// to the study's questionnaire app with the login token and `form=after_day` in the fragment,
// never in the query. The backend and the questionnaire app are stubbed with page.route:
// nothing leaves the machine and the page really does leave the diary.

const BACKEND = 'https://backend.example.test';
const QUESTIONNAIRE = 'https://q.example.test/app/';
const TOKEN = 'SECRET-login-token';
const RESPONDENT = 'r1';
const NOW = '2026-06-16T12:00:00';
const DAY = '2026-06-15';

const STUDY = {
  server_accounts: true,
  backend_url: BACKEND,
  questionnaire: { url: QUESTIONNAIRE },
  redirect_after_day: 'questionnaire',
  diary_days: 2,
};

const json = (body: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
  body: JSON.stringify(body),
});

/**
 * Put a day in this Respondent's copy on the device. With server accounts the diary is saved
 * under `state.<respondentId>`, not `state`, so the shared seedDiaries does not reach it.
 */
async function seedCopy(page: Page, day: typeof VALID_DAY, date: string) {
  await page.evaluate(
    ([key, seeded, when]) => {
      const stored = JSON.parse(localStorage.getItem(key) ?? '{"version":1,"state":{}}');
      const entries = (list: [number, number, string][]) =>
        list.map(([startOffsetMins, endOffsetMins, activity], id) => ({
          startOffsetMins,
          endOffsetMins,
          id,
          activity,
        }));
      stored.state.diaries = {
        [when]: {
          timelines: [entries(seeded.primary), entries(seeded.secondary), [], [], [], []],
          status: seeded.status,
        },
      };
      stored.state.currentDate = when;
      localStorage.setItem(key, JSON.stringify(stored));
    },
    [`state.${RESPONDENT}`, day, date] as const
  );
  await page.reload();
  await dismissDayChoice(page);
}

/** A Respondent who is logged in, with the backend saying how far they are with the before-diary questionnaire. */
async function loggedIn(page: Page, { progress = 'submitted' } = {}) {
  await page.addInitScript(
    ([token, respondentId]) => {
      sessionStorage.setItem(
        'eliddi.session',
        JSON.stringify({ token, respondentId, expiresAt: '2026-12-31T00:00:00Z' })
      );
    },
    [TOKEN, RESPONDENT]
  );
  const seen: { path: string; method: string; auth: string | undefined }[] = [];
  await page.route(`${BACKEND}/**`, (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    seen.push({
      path: pathname,
      method: request.method(),
      auth: request.headers()['authorization'],
    });
    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
        },
      });
    }
    if (pathname === '/progress') return route.fulfill(json({ questionnaire: progress }));
    if (pathname === '/state' && request.method() === 'GET') return route.fulfill(json({}, 404));
    if (pathname === '/state') return route.fulfill(json({ revision: 1 }));
    return route.fulfill(json({}));
  });
  await page.route(`${QUESTIONNAIRE}**`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>questionnaire</p>' })
  );
  return seen;
}

test.describe('the questionnaire destination', () => {
  test.skip(({ isMobile }) => isMobile, 'the redirect is the same on the phone');

  async function submitDay(page: Page) {
    const seen = await loggedIn(page);
    await openStudy(page, STUDY, NOW);
    await seedCopy(page, VALID_DAY, DAY);
    await pressComplete(page);
    await page.waitForURL(`${QUESTIONNAIRE}**`);
    return { url: new URL(page.url()), seen };
  }

  test('goes to the questionnaire app with the login token and the post-day form', async ({
    page,
  }) => {
    const { url } = await submitDay(page);

    expect(url.origin + url.pathname).toBe(QUESTIONNAIRE);
    const fragment = new URLSearchParams(url.hash.slice(1));
    expect(fragment.get('token')).toBe(TOKEN);
    expect(fragment.get('form')).toBe('after_day');
    expect(fragment.get('done')).toBe('1');
    expect(fragment.get('of')).toBe('2');
    expect(fragment.get('return')).toMatch(/^http:\/\/localhost:\d+\/$/);
  });

  test('puts nothing, and above all not the token, in the query string', async ({ page }) => {
    const { url } = await submitDay(page);

    expect(url.search).toBe('');
  });

  test('sent the day to the backend with the token before leaving, with no thank-you view', async ({
    page,
  }) => {
    const { seen } = await submitDay(page);

    const submit = seen.find((call) => call.path === '/submit' && call.method === 'POST');
    expect(submit?.auth).toBe(`Bearer ${TOKEN}`);
    await expect(thankYou(page)).toHaveCount(0);
  });

  // The before-diary gate opens the main questionnaire: no form. The post-day link differs from
  // it only by form=after_day, and the backend's /progress reads only the main one (ADR 0013).
  test('the before-diary gate link names no form, so it is the main questionnaire', async ({
    page,
  }) => {
    await loggedIn(page, { progress: 'not started' });
    await openStudy(page, STUDY, NOW, false);

    await page.getByRole('button', { name: 'Start the questionnaire' }).click();
    await page.waitForURL(`${QUESTIONNAIRE}**`);

    const url = new URL(page.url());
    expect(url.search).toBe('');
    const fragment = new URLSearchParams(url.hash.slice(1));
    expect(fragment.get('token')).toBe(TOKEN);
    expect(fragment.has('form')).toBe(false);
  });
});
