import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { centerFor } from '../../src/lib/component-center';
import { readFileSync } from 'node:fs';
import type { Component } from '../../src/lib/delivery';
import type { PublicImage } from '../../src/lib/public-image';

const { catalog } = JSON.parse(readFileSync('src/data/registry.json', 'utf8'));
const items: Component[] = catalog?.entries ?? [];
const projection = /^\/component-(center|artwork)\//;

function requestsFor(page: Page) {
  const requests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (projection.test(pathname)) requests.push(pathname);
  });
  return requests;
}

// Inspect the browser's actual selection after the lazy slot enters view.
// A responsive width need not select the same scale as a density descriptor.
async function decoded(picture: Locator, image: PublicImage, fallback = false, enhanced = true) {
  const img = picture.locator('img');
  await picture.scrollIntoViewIfNeeded();
  if (enhanced) await expect(picture).toHaveAttribute('data-state', 'ready');
  await expect(picture).toHaveCSS('background-image', 'none');
  await expect(img).toHaveAttribute('alt', '');
  await expect(img).toHaveAttribute('aria-hidden', 'true');
  await expect(img).toHaveAttribute('width', String(image.width));
  await expect(img).toHaveAttribute('height', String(image.height));
  await expect(img).toHaveCSS('opacity', '1');
  const path = await img.evaluate(async (el: HTMLImageElement) => {
    await el.decode();
    const url = new URL(el.currentSrc);
    return el.naturalWidth && url.origin === location.origin ? url.pathname : '';
  });
  const selected = image.variants.find((v) => path === (fallback ? v.src : (v.webp ?? v.src)));
  expect(selected, path).toBeDefined();
  return path;
}

for (const locale of ['en', 'zh'] as const) {
  const path = (locale === 'zh' ? '/zh' : '') + '/marketplace';
  const project = centerFor(locale);
  const stories = items.map((item) => project(item));
  const icons = stories.map((story) => story?.images.icon);
  const candidates = items.filter((_, i) => {
    const story = stories[i];
    return story?.example && icons[i] && story.images.banner && story.images.illustration;
  });
  // Prefer an end-of-list lazy icon and exercise the optimized path when present.
  const featured =
    candidates.findLast((item) => project(item)?.images.banner?.variants[0].webp) ?? candidates.at(-1);
  const sample = featured && project(featured);
  const webp = items.find((_, i) => stories[i]?.images.banner?.variants[0].webp);

  test('only signed recommendations receive artwork and examples ' + locale, async ({ page }) => {
    // A clean checkout is intentionally empty. A populated replay must never pass vacuously.
    if (process.env.AIDES_ARTWORK_E2E === '1') expect(featured, 'Missing artwork sample').toBeDefined();
    const requests = requestsFor(page);
    const sheets: Request[] = [];
    page.on('request', (req) => {
      const src = new URL(req.url()).pathname;
      if (src.startsWith('/icon-previews/')) sheets.push(req);
    });
    await page.goto(path);
    const rows = page.locator('a.entry');
    await expect(rows).toHaveCount(items.length);
    const allowed = new Set(icons.flatMap((icon) => icon?.variants.map((v) => v.src) ?? []));
    const actual = await rows.evaluateAll((rows) =>
      rows.map((row) => {
        const img = row.querySelector('.component-glyph picture[data-image] img');
        return {
          href: row.getAttribute('href'),
          srcset: img?.getAttribute('srcset'),
          box: !!row.querySelector('.component-glyph > svg'),
        };
      }),
    );
    expect(actual).toEqual(
      items.map((item, i) => ({
        href: path + '/' + item.id,
        srcset: icons[i]?.variants.map((v) => v.src + ' ' + v.scale + 'x').join(', '),
        box: !icons[i],
      })),
    );
    if (!featured || !sample) {
      expect(requests.every((url) => allowed.has(url))).toBe(true);
      return;
    }
    await page.fill('#query', featured.id.toUpperCase() + ' ' + sample.example!.question.split(' ')[0]);
    const result = page.locator('a.entry[href="' + path + '/' + featured.id + '"]');
    await expect(result).toBeVisible();
    const image = result.locator('picture');
    const icon = await decoded(image, sample.images.icon!);
    const original = await image.elementHandle();
    await page.locator('#clear').click();
    await page.fill('#query', featured.id);
    expect(await image.evaluate((el, node) => el === node, original)).toBe(true);
    expect(requests.every((url) => allowed.has(url))).toBe(true);
    expect(requests.filter((url) => url === icon)).toHaveLength(1);
    // Chromium can report another request event for the CSS disk-cache hit
    // after a preload. Await both consumers and count same-origin bytes on
    // the wire. Even a redundant conditional request has nonzero transferSize.
    for (const request of sheets) {
      const response = await request.response();
      expect(response?.ok()).toBe(true);
      await response?.finished();
    }
    const expected = await page
      .locator('link[href^="/icon-previews/"]')
      .evaluateAll((links: HTMLLinkElement[]) => links.map((link) => link.href));
    const transfers = await page.evaluate(() =>
      (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .filter(
          (entry) => new URL(entry.name).pathname.startsWith('/icon-previews/') && entry.transferSize > 0,
        )
        .map((entry) => entry.name),
    );
    expect(expected.length).toBeLessThanOrEqual(1);
    expect([...new Set(sheets.map((request) => request.url()))]).toEqual(expected);
    expect(transfers).toEqual(expected);
    await result.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.example h2')).toHaveText(sample.example!.question);
    await expect(page.locator('.example p')).toHaveText(sample.example!.result);
    await expect(page.locator('.example a')).toHaveCount(0);
    expect(await decoded(page.locator('h1 picture'), sample.images.icon!)).toBe(icon);
    if (sample.usage && !(await page.locator('#readme .chapter-copy').count()))
      await expect(page.locator('article')).toContainText(sample.usage);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 780 });
      await page.emulateMedia({ colorScheme: width === 390 || width === 768 ? 'dark' : 'light' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  const deferred = items.findLast((_, index) => index >= 4 && icons[index]);
  if (deferred) {
    test('a filtered lazy icon has a shared preview until its PNG is ready ' + locale, async ({ page }) => {
      const row = page.locator('a.entry[href="' + path + '/' + deferred.id + '"]');
      const slot = row.locator('.component-glyph');
      const gate = Promise.withResolvers<void>();
      const sheets: string[] = [];
      page.on('request', (req) => {
        const src = new URL(req.url()).pathname;
        if (src.startsWith('/icon-previews/')) sheets.push(src);
      });
      const icon = project(deferred)!.images.icon!;
      const paths = icon.variants.map((v) => v.src);
      await page.route(
        (url) => paths.includes(url.pathname),
        async (route) => {
          await gate.promise;
          await route.continue();
        },
      );
      const png = requestsFor(page);
      try {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        const query = page.locator('#query');
        await query.fill(deferred.id);
        await expect(query).toBeFocused();
        await slot.scrollIntoViewIfNeeded();
        await expect(slot.locator('picture')).toHaveAttribute('data-state', 'loading');
        await expect(slot).toHaveCSS('background-image', /\/icon-previews\/[a-f0-9]{64}\.webp/);
        await expect(slot.locator('svg')).toBeHidden();
        await expect(slot.locator('img')).toHaveCSS('opacity', '0');
      } finally {
        gate.resolve();
      }
      await decoded(slot.locator('picture'), icon);
      await expect(slot).toHaveCSS('background-image', 'none');
      expect(new Set(sheets).size).toBe(1);
      expect(png.filter((src) => paths.includes(src))).toHaveLength(1);
    });
  }

  if (featured && sample) {
    for (const [scale, width] of [
      [1, 1440],
      [2, 390],
      [2, 768],
    ]) {
      test.describe('responsive ' + width + 'px at ' + scale + 'x ' + locale, () => {
        test.use({
          viewport: { width, height: 844 },
          deviceScaleFactor: scale,
          colorScheme: scale === 1 ? 'light' : 'dark',
          reducedMotion: scale === 1 ? 'no-preference' : 'reduce',
        });
        test('one candidate per slot including direct guide links', async ({ page }) => {
          const requests = requestsFor(page);
          await page.goto(path + '/' + featured.id + '#readme');
          await expect(page.locator('#readme')).toBeInViewport();
          const { icon, banner, illustration } = sample.images;
          const guide = await decoded(page.locator('.guide-art picture'), illustration!);
          const scene = await decoded(page.locator('.scene-art picture'), banner!);
          const glyph = await decoded(page.locator('h1 picture'), icon!);
          expect(glyph).toBe((icon!.variants.find((v) => v.scale === scale) ?? icon!.variants[0]).src);
          // The small banner fits 390px at 2x but not 768px at 2x.
          const chosen = width === 768 ? banner!.variants.at(-1)! : banner!.variants[0];
          expect(scene).toBe(chosen.webp ?? chosen.src);
          expect(requests.sort()).toEqual([glyph, guide, scene].sort());
        });
      });
    }

    test('delayed art reserves its geometry without a generic box ' + locale, async ({ page }) => {
      const gate = Promise.withResolvers<void>();
      await page.route(/\/component-(center|artwork)\/v1\/assets\//, async (route) => {
        await gate.promise;
        await route.continue();
      });
      const pictures = page.locator('article picture[data-image]');
      const layout = () =>
        pictures.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
      await page.goto(path + '/' + featured.id, { waitUntil: 'domcontentloaded' });
      const glyph = page.locator('h1 picture');
      let before;
      try {
        await expect(glyph).toHaveAttribute('data-state', 'loading');
        await expect(glyph).toHaveCSS('background-image', /data:image\/webp/);
        await expect(page.locator('h1 .component-glyph svg')).toBeHidden();
        before = await layout();
      } finally {
        gate.resolve();
      }
      await expect(glyph).toHaveAttribute('data-state', 'ready');
      await expect(glyph).toHaveCSS('background-image', 'none');
      expect(await layout()).toEqual(before);
    });

    for (const scripts of [false, true]) {
      test('blocked images keep the guide readable, JS=' + scripts + ' ' + locale, async ({ browser }) => {
        const page = await browser.newPage({
          javaScriptEnabled: scripts,
          viewport: { width: 320, height: 768 },
        });
        try {
          await page.route('**/*', (route) =>
            route.request().resourceType() === 'image' ? route.abort() : route.continue(),
          );
          await page.goto(path);
          const row = page.locator('a.entry[href="' + path + '/' + featured.id + '"]');
          await row.scrollIntoViewIfNeeded();
          await expect(row.locator('.component-glyph svg')).toBeVisible({ visible: scripts });
          await row.click();
          await expect(page.locator('h1 .component-glyph svg')).toBeVisible({ visible: scripts });
          await expect(page.locator('article #readme')).toBeVisible();
          await expect(page.locator('article #source')).toContainText(featured.digest);
          await expect(page.locator('.example h2')).toHaveText(sample.example!.question);
          await expect(page.locator('.scene-art picture')).toBeVisible();
          await expect(page.locator('.guide-art picture')).toBeVisible();
        } finally {
          await page.close();
        }
      });
    }

    test.describe('no script ' + locale, () => {
      test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 768 } });
      test('browser selects native artwork and links remain usable', async ({ page }) => {
        await page.goto(path);
        const result = page.locator('a.entry[href="' + path + '/' + featured.id + '"]');
        await decoded(result.locator('picture'), sample.images.icon!, false, false);
        await result.click();
        await decoded(page.locator('.scene-art picture'), sample.images.banner!, false, false);
        await page.locator('a[href="#readme"]').first().click();
        await expect(page.locator('#readme')).toBeInViewport();
        await decoded(page.locator('.guide-art picture'), sample.images.illustration!, false, false);
        await expect(page.locator('h1 .component-glyph svg')).toBeHidden();
      });
    });
  }

  if (webp) {
    test('bad WebP retries only its matching PNG ' + locale, async ({ page }) => {
      const requests = requestsFor(page);
      await page.route('**/component-artwork/v1/assets/*.webp', (route) =>
        route.fulfill({
          status: locale === 'en' ? 404 : 200,
          contentType: 'image/webp',
          body: 'invalid',
        }),
      );
      await page.goto(path + '/' + webp.id);
      const banner = project(webp)!.images.banner!;
      const selected = await decoded(page.locator('.scene-art picture'), banner, true);
      const alternate = banner.variants.find((v) => v.src === selected)!.webp;
      const urls = banner.variants.flatMap((v) => [v.src, v.webp]);
      expect(requests.filter((path) => urls.includes(path))).toEqual([alternate, selected]);
    });
  }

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
}
