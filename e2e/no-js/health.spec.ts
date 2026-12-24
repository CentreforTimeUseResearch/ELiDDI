import { test, expect } from '@playwright/test';
import { BACKEND, SERVER_A } from './helpers';

test.describe('No-JS shell: a clean load', () => {
  test('no console problems, no failed requests, nothing from elsewhere', async ({ page }) => {
    const problems: string[] = [];
    const hosts = new Set<string>();
    const badResponses: string[] = [];
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
    page.on('request', (r) => hosts.add(new URL(r.url()).origin));
    page.on('response', (r) => r.status() >= 400 && badResponses.push(`${r.status()} ${r.url()}`));

    await page.goto('/', { waitUntil: 'load' });

    expect(problems).toEqual([]);
    expect(badResponses).toEqual([]);
    // the link is not followed on load: the backend is only contacted when asked
    expect([...hosts]).toEqual([SERVER_A]);
    expect(hosts.has(BACKEND)).toBe(false);
  });
});
