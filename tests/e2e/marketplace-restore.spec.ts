import { expect, test, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';

const { catalog } = JSON.parse(readFileSync('src/data/registry.json', 'utf8'));

// Keep the parser-time scripts and CSP while disabling all deferred modules.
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
  test('show the filtered empty state without waiting for modules ' + path, async ({ page }) => {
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
      await expect(page.locator('.meta')).toBeVisible();
      await expect(page.locator('#no-match')).toBeVisible();
      await expect(page.locator('#matched')).toHaveText('0');
      await expect(page.locator('.results .entry:visible')).toHaveCount(0);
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
  test('restore a matching row on the first parsed frame without modules ' + path, async ({ page }) => {
    test.skip(!catalog?.entries.length, 'Needs a populated catalog');
    const { id, category } = catalog.entries.at(-1);
    await page.route(/\/marketplace\?/, withoutModules);
    await page.addInitScript(() => {
      const frames: string[][] = [];
      Object.assign(window, { framesSeen: frames });
      function observe() {
        const rows = [...document.querySelectorAll<HTMLAnchorElement>('.entry')];
        const visible = rows.filter((row) => !row.hidden && getComputedStyle(row).visibility === 'visible');
        if (visible.length || document.readyState !== 'loading') {
          frames.push(visible.map((row) => row.pathname));
        }
        if (document.readyState === 'loading') requestAnimationFrame(observe);
      }
      requestAnimationFrame(observe);
    });
    await page.goto(path + '?' + new URLSearchParams({ q: id, category }));
    await expect(page.locator('#query')).toHaveValue(id);
    await expect(page.locator('#category')).toHaveValue(category);
    await expect(page.locator('#clear')).toBeVisible();
    const matches = await page
      .locator('.entry:visible')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute('href')));
    expect(matches).toContain(path + '/' + id);
    await expect(page.locator('#matched')).toHaveText(String(matches.length));
    // Only the first pair is promoted during restoration, before the
    // viewport-aware prioritizer can run.
    const priorities = await page
      .locator('.entry:visible')
      .evaluateAll((rows) => rows.map((row) => row.querySelector('img')?.loading));
    for (const [index, priority] of priorities.entries()) {
      if (priority) expect(priority).toBe(index < 2 ? 'eager' : 'lazy');
    }
    await page.waitForFunction(() => Reflect.get(window, 'framesSeen').length);
    const frames: string[][] = await page.evaluate(() => Reflect.get(window, 'framesSeen'));
    for (const frame of frames) expect(frame).toEqual(matches);
    await page.locator('#clear').press('Enter');
    await expect(page.locator('#query')).toBeFocused();
    await expect(page.locator('.entry:visible')).toHaveCount(catalog.entries.length);
  });
  test.describe('without scripts ' + path, () => {
    test.use({ javaScriptEnabled: false });
    test('a filtered URL still exposes every listing', async ({ page }) => {
      test.skip(!catalog?.entries.length, 'Needs a populated catalog');
      await page.goto(path + '?q=missing-component-search-fixture');
      await expect(page.locator('.filter')).toBeHidden();
      await expect(page.locator('.entry:visible')).toHaveCount(catalog.entries.length);
      await expect(page.locator('#matched')).toHaveText(String(catalog.entries.length));
    });
  });
  test('a failed filter script still leaves a readable catalog ' + path, async ({ page }) => {
    await page.route(/\/marketplace\?/, async (route) => {
      // Keep the early visibility guard, but prevent the results script running.
      const response = await route.fetch();
      const html = await response.text();
      const body = html.replace(/(<body[^>]*>[\s\S]*?)<script>/, '$1<script type="text/plain">');
      expect(body).not.toBe(html);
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
