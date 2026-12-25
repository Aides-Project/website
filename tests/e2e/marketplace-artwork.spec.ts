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
    if (sample.illustration) {
      const art = page.locator('#readme .guide-art');
      for (const match of sample.illustration.matchAll(/"(.*?)"/g))
        await expect(art).toHaveAttribute('style', new RegExp(match[1]));
    }
    if (sample.usage && !(await page.locator('#readme .chapter-copy').count()))
      await expect(page.locator('article')).toContainText(sample.usage);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 780 });
      await page.emulateMedia({ colorScheme: width === 390 || width === 768 ? 'dark' : 'light' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test('category arrow leaves room for text and preserves the native control ' + locale, async ({ page }) => {
    if (!items.length) return;
    await page.goto(path);
    const query = page.locator('#query');
    const category = page.getByRole('combobox', { name: locale === 'zh' ? '分类' : 'Category', exact: true });
    const arrow = page.locator('.category-picker svg');
    await expect(arrow).toHaveAttribute('aria-hidden', 'true');
    await expect(arrow).toHaveCSS('pointer-events', 'none');
    await query.focus();
    await page.keyboard.press('Tab');
    await expect(category).toBeFocused();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 780 });
      const box = (await category.boundingBox())!;
      const input = (await page.locator('.filter label').boundingBox())!;
      const icon = (await arrow.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.x + box.width - icon.x - icon.width).toBeGreaterThanOrEqual(14);
      expect(Math.abs(icon.y + icon.height / 2 - box.y - box.height / 2)).toBeLessThan(1);
      if (width >= 768) {
        expect(Math.abs(input.y - box.y)).toBeLessThan(1);
        expect(Math.abs(input.height - box.height)).toBeLessThan(1);
      }
      expect(
        await arrow.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.id;
        }),
      ).toBe('category');
    }
    await category.selectOption(items[0].category);
    await query.fill(items[0].id);
    await expect(page.locator('a.entry:visible').first()).toBeVisible();
    await page.locator('#clear').click();
    await expect(category).toHaveValue('');
    await expect(query).toBeFocused();
    await expect(page.locator('#matched')).toHaveText(String(items.length));
  });

  test('mixed scripts, keyboard and back navigation ' + locale, async ({ page }) => {
    const pdf = items.find((item) => item.id === 'pdf');
    if (!pdf || !project(pdf)?.keywords.some((word) => word.includes('合并'))) return;
    await page.goto(path);
    await page.fill('#query', '合并ＰＤＦ');
    await page.selectOption('#category', pdf.category);
    const row = page.locator('a.entry[href="' + path + '/pdf"]');
    await expect(row).toBeVisible();
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#readme')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#query')).toHaveValue('合并ＰＤＦ');
    await expect(page.locator('#category')).toHaveValue(pdf.category);
    await expect(row).toBeVisible();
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
