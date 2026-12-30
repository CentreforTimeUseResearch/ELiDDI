import type { Page } from '@playwright/test';

export const SUBMIT_URL = 'https://pipe.jspsych.org/api/data/';
/** An Entry stores its Activity's label, which the sleep and eating checks look up. */
export const EATING = 'eating, drinking, meal, at home or work';

/**
 * Stub the study's submit address, counting what is sent, and the thank-you page a
 * completed day goes to, so nothing leaves the machine. The page is on another
 * origin from the study's server, so the stub answers the preflight too (without
 * CORS headers the browser blocks the POST and the day is never completed).
 */
export async function stubSubmission(page: Page, status = 200) {
  const sent: string[] = [];
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
  };
  await page.route(SUBMIT_URL, (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: cors });
    }
    sent.push(route.request().postData() ?? '');
    return route.fulfill({ status, headers: cors, body: '{}' });
  });
  await page.route('**/pages/thank-you.html', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>thank you</p>' })
  );
  return sent;
}
