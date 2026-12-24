import { test, expect } from '@playwright/test';
import { DIARY_HREF, SERVER_A, BACKEND, words } from './helpers';

test.describe('No-JS shell: content', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
  });

  test('shows the heading, the explanation and exactly one link', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(words.heading);
    await expect(page.getByText(words.explanation)).toBeVisible();
    await expect(page.getByRole('link')).toHaveCount(1);
    await expect(page.getByRole('link', { name: words.link })).toBeVisible();
  });

  test('the link goes to the backend diary and tells it this site address', async ({ page }) => {
    const link = page.getByRole('link', { name: words.link });
    const href = (await link.getAttribute('href'))!;
    expect(href).toBe(DIARY_HREF);

    const url = new URL(href);
    expect(url.origin).toBe(BACKEND);
    expect(url.pathname).toBe('/diary');
    expect(url.searchParams.get('site')).toBe(`${SERVER_A}/`);
    // the address is encoded, not left to be read as part of the URL
    expect(href).toContain('site=http%3A%2F%2Flocalhost%3A5198%2F');
    // same tab: a Respondent on a small screen should not have to find a new one
    await expect(link).not.toHaveAttribute('target', '_blank');
  });

  test('has nothing interactive but the link', async ({ page }) => {
    await expect(page.locator('button, input, select, textarea, form, dialog')).toHaveCount(0);
    await expect(page.locator('el-nav-bar, el-onboarding, el-timeline-stack')).toHaveCount(0);
  });

  // the shell used to fade in after 2.25s (a hold for JS Respondents who were
  // never meant to see it); someone without JS has nothing else to read (#390)
  test('is there straight away, with no fade-in', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const body = await page.locator('body').evaluate((el) => {
      const css = getComputedStyle(el);
      return { opacity: css.opacity, animation: css.animationName };
    });
    expect(body).toEqual({ opacity: '1', animation: 'none' });
  });
});
