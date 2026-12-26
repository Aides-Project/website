import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const { catalog } = JSON.parse(readFileSync('src/data/registry.json', 'utf8'));

for (const path of ['/marketplace', '/zh/marketplace']) {
  test('restore filters before exposing catalog rows ' + path, async ({ page }) => {
    test.skip(!catalog?.entries.length, 'Needs a populated catalog');
    const gate = Promise.withResolvers<void>();
    await page.route('**/_astro/*.js', async (route) => {
      await gate.promise;
      await route.continue();
    });
    const rows = page.locator('.results .entry');
    try {
      await page.goto(path + '?q=missing-component-search-fixture', { waitUntil: 'commit' });
      await expect(page.locator('h1')).toBeVisible();
      await expect(rows).toHaveCount(catalog.entries.length);
      await expect(page.locator('.meta')).toBeHidden();
      await expect(rows.first()).toBeHidden();
    } finally {
      gate.resolve();
    }
    await expect(page.locator('#no-match')).toBeVisible();
    await expect(page.locator('#matched')).toHaveText('0');
    await page.locator('#clear').click();
    await expect(page.locator('#clear')).toBeHidden();
    await expect(page.locator('#query')).toBeFocused();
    await expect(rows.first()).toBeVisible();
    await expect(page.locator('#matched')).toHaveText(String(catalog.entries.length));
    await expect(page).toHaveURL(path);
  });
  test('a failed filter module still leaves a readable catalog ' + path, async ({ page }) => {
    // Astro can inline the filter module. Keep the head script and CSP, but
    // suppress module execution whether the production bundle is inline or external.
    await page.route(/\/marketplace\?/, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replaceAll('<script type="module"', '<script type="text/plain"');
      await route.fulfill({ response, body });
    });
    await page.goto(path + '?q=weather');
    await expect(page.locator('h1')).toBeVisible();
    if (catalog?.entries.length) {
      await expect(page.locator('.entry').first()).toBeVisible();
      await expect(page.locator('.entry').last()).toBeVisible();
    } else {
      await expect(page.locator('main h2').first()).toBeVisible();
    }
  });
}
