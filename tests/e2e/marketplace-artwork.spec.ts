import { expect, test } from '@playwright/test';
import { centerFor } from '../../src/lib/component-center';
import { readFileSync } from 'node:fs';
import type { Component } from '../../src/lib/delivery';

const { catalog } = JSON.parse(readFileSync('src/data/registry.json', 'utf8'));
const items: Component[] = catalog?.entries ?? [];

for (const locale of ['en', 'zh'] as const) {
  const path = (locale === 'zh' ? '/zh' : '') + '/marketplace';
  const project = centerFor(locale);

  test('only signed recommendations receive artwork and examples ' + locale, async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith('/component-center/')) requests.push(url.pathname);
    });
    await page.goto(path);
    const rows = page.locator('a.entry');
    await expect(rows).toHaveCount(items.length);
    const icons = new Set<string>();
    for (const [index, item] of items.entries()) {
      const row = rows.nth(index);
      const story = project(item);
      await expect(row).toHaveAttribute('href', path + '/' + item.id);
      await expect(row.locator('.component-glyph svg')).toHaveCount(1);
      const icon = row.locator('.artwork');
      if (!story?.icon) {
        await expect(icon).toHaveCount(0);
        continue;
      }
      for (const match of story.icon.matchAll(/"(.*?)"/g)) {
        icons.add(match[1]);
        await expect(icon).toHaveAttribute('style', new RegExp(match[1]));
      }
    }
    expect(requests.every((request) => icons.has(request))).toBe(true);
    if (icons.size) expect(requests.length).toBeGreaterThan(0);
    const featured = items.find((item) => project(item)?.example && project(item)?.banner);
    if (!featured) return;
    const sample = project(featured)!;
    await page.fill('#query', featured.id.toUpperCase() + ' ' + sample.example!.question.split(' ')[0]);
    const result = page.locator('a.entry[href="' + path + '/' + featured.id + '"]');
    await expect(result).toBeVisible();
    await result.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.example h2')).toHaveText(sample.example!.question);
    await expect(page.locator('.example p')).toHaveText(sample.example!.result);
    await expect(page.locator('.example a')).toHaveCount(0);
    await expect(page.locator('.example .scene-art')).toHaveCSS('background-image', /component-center/);
    await expect(page.locator('.component-glyph.large .artwork')).toHaveCSS(
      'background-image',
      /component-center/,
    );
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 780 });
      await page.emulateMedia({ colorScheme: width === 390 || width === 768 ? 'dark' : 'light' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test(
    'blocked decorative images preserve the box and guide without scripts ' + locale,
    async ({ browser }) => {
      const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 768 } });
      try {
        await page.route('**/component-center/**/*.png', (route) => route.abort());
        await page.goto(path);
        if (!items.length) {
          await expect(page.locator('.artwork')).toHaveCount(0);
          return;
        }
        const row = page.locator('a.entry').first();
        await expect(row.locator('.component-glyph svg')).toBeVisible();
        await row.click();
        await expect(page.locator('h1 .component-glyph svg')).toBeVisible();
        await expect(page.locator('article #readme')).toBeVisible();
        await expect(page.locator('article #source')).toContainText(items[0].digest);
        const sample = project(items[0])?.example;
        if (sample) await expect(page.locator('.example h2')).toHaveText(sample.question);
      } finally {
        await page.close();
      }
    },
  );
}
