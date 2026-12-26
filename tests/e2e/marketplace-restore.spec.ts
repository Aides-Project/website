import { expect, test, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';

const { catalog } = JSON.parse(readFileSync('src/data/registry.json', 'utf8'));

// Keep the head script and CSP, but freeze the page before deferred modules
// can change the controls. Astro can emit the filter module inline or externally.
async function withoutModules(route: Route) {
  const response = await route.fetch();
  const html = await response.text();
  expect(html).toContain('<script type="module"');
  const body = html.replaceAll('<script type="module"', '<script type="text/plain"');
  await route.fulfill({ response, body });
}

for (const path of ['/marketplace', '/zh/marketplace']) {
  test('hide Clear on the first unfiltered mobile paint ' + path, async ({ page }) => {
    test.skip(!catalog?.entries.length, 'Needs a populated catalog');
    await page.setViewportSize({ width: 390, height: 900 });
    await page.emulateMedia({ colorScheme: path.startsWith('/zh') ? 'dark' : 'light' });
    await page.route(path, withoutModules, { times: 1 });
    await page.goto(path);
    const category = page.locator('#category');
    const clear = page.locator('#clear');
    await expect(category).toBeVisible();
    await expect(page.locator('.entry').first()).toBeVisible();
    await expect(clear).toBeAttached();
    await expect(clear).toBeHidden();

    await page.reload();
    await expect(clear).toBeHidden();
    await category.selectOption({ index: 1 });
    await expect(clear).toBeVisible();
    await clear.press('Enter');
    await expect(clear).toBeHidden();
    await expect(category).toHaveValue('');
    await expect(page.locator('#query')).toBeFocused();
    await expect(page).toHaveURL(path);
  });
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
    await page.route(/\/marketplace\?/, withoutModules);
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
