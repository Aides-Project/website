import { test, expect } from '@playwright/test';
for (const [locale, phrase] of [
  ['', 'Operation receipts'],
  ['/zh', '操作回执'],
]) {
  test('keyboard search and return focus ' + phrase, async ({ page }) => {
    await page.goto(locale + '/docs/permissions');
    const trigger = page.locator('.mast [data-search]');
    await trigger.focus();
    await page.keyboard.press('Control+k');
    await page.locator('#search input').fill(phrase);
    await expect(page.locator('#results a').first()).toHaveAttribute('href', locale + '/docs/permissions');
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Meta+k');
    await expect(page.locator('#search input')).toBeFocused();
  });
  test('rapid search reopen keeps the new query ' + phrase, async ({ page }) => {
    await page.goto(locale + '/marketplace');
    const trigger = page.locator('.mast [data-search]');
    const input = page.locator('#search input');
    // Keep Pagefind in flight until the previous dialog's queued close event fires.
    const gate = Promise.withResolvers<void>();
    await page.route('**/pagefind/pagefind.js', async (route) => {
      await gate.promise;
      await route.continue();
    });
    await trigger.focus();
    await page.keyboard.press('Control+k');
    await input.fill('unmatchedpreviousquery');
    await input.evaluate((field: HTMLInputElement, query) => {
      const closed = new Promise<void>((resolve) =>
        field.closest('dialog')!.addEventListener('close', () => resolve(), { once: true }),
      );
      // Reopen and type within the same task, before the browser can deliver close.
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
      field.value = query;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      return closed;
    }, phrase);
    gate.resolve();
    await expect(input).toBeFocused();
    await expect(page.locator('#results a').first()).toHaveAttribute('href', locale + '/docs/permissions');
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  });
  test('chat first, components next and GitHub downloads ' + phrase, async ({ page }) => {
    const target = 'https://github.com/Aides-Project/aides-app/releases/latest';
    await page.goto(locale + '/');
    await expect(page.locator('.hero img')).toHaveAttribute(
      'src',
      '/screenshots/chat' + (locale ? '-zh' : '') + '.webp',
    );
    await expect(page.locator('.hero + #components .scene')).toHaveCount(4);
    await expect(
      page.locator('#components-terminal, a[href*="/comp-terminal"], a[href$="/marketplace/terminal"]'),
    ).toHaveCount(0);
    await expect(page.locator('main a[data-download]')).toHaveCount(2);
    for (const link of await page.locator('a[data-download]').all())
      await expect(link).toHaveAttribute('href', target);
    await page.goto(locale + '/#areas-calendar');
    await expect(page.locator('#components-calendar')).toBeVisible();
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (value: string) => {
            document.documentElement.dataset.copied = value;
          },
        },
      }),
    );
    await page.goto(locale + '/download');
    await expect(page.locator('article a[data-download]')).toHaveAttribute('href', target);
    await page.locator('article button[data-copy]').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-copied', target);
  });
  test('localized navigation ' + phrase, async ({ page }) => {
    await page.goto(locale + '/');
    await page.getByRole('tab').first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.gallery .scene:visible')).toHaveCount(1);
    await page.locator('.hero a.shot').click();
    await expect(page.locator('dialog.zoom')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('.mast #theme').click();
    await page.locator('.mast #theme').click();
    await page.locator('.mast .language').click();
    await expect(page.locator('html')).toHaveAttribute('lang', locale ? 'en' : 'zh-Hans');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('dialog.zoom')).toBeAttached();
    await expect(page.locator('dialog.zoom')).not.toHaveAttribute('open', '');
    await page.locator('.hero a.shot').click();
    await expect(page.locator('dialog.zoom')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.zoom')).toBeHidden();
  });
  test('mobile guides and real 404 ' + phrase, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(locale + '/docs');
    await page.locator('.sl-menu-button').click();
    await page.locator('.sidebar-pane a[href="' + locale + '/developers/getting-started"]').click();
    await expect(page.locator('main pre').first()).toBeVisible();
    await expect(page.locator('.code-block button').first()).toBeVisible();
    const response = await page.goto(locale + '/missing-test-page');
    expect(response?.status()).toBe(404);
    await expect(page.locator('html')).toHaveAttribute('lang', locale ? 'zh-Hans' : 'en');
    await page.locator('article [data-search]').click();
    await expect(page.locator('#search')).toBeVisible();
  });
}
test('stable anchors switch language', async ({ page }) => {
  await page.goto('/docs/permissions#operation-receipts');
  await page.locator('.mast .language').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  expect(await page.evaluate(() => decodeURIComponent(location.hash))).toBe('#操作回执');
});
test('marketplace with and without active releases', async ({ page }) => {
  await page.goto('/marketplace');
  const rows = page.locator('a[data-category]');
  if (!(await rows.count())) {
    await expect(page.locator('main h2').first()).toHaveText(/No official|temporarily unavailable/);
    expect(await page.locator('a[href^="aides:"]').count()).toBe(0);
    return;
  }
  const title = await rows.first().locator('h2').innerText();
  await page.fill('#query', 'unmatched target');
  await expect(page.locator('#no-match')).toBeVisible();
  await page.locator('#clear').click();
  await page.fill('#query', title);
  await expect(rows.first()).toBeVisible();
  await page.locator('.mast .language').click();
  await expect(page.locator('#query')).toHaveValue(title);
  const category = (await rows.first().getAttribute('data-category'))!;
  await page.selectOption('#category', category);
  await expect(page.locator('#matched')).toHaveText(String(await page.locator('a.entry:visible').count()));
  await page.locator('#clear').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#query')).toBeFocused();
  await expect(page.locator('#category')).toHaveValue('');
  await expect(page.locator('#matched')).toHaveText(String(await rows.count()));
  await rows.first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('h1')).toContainText(title);
  await expect(page.locator('article code').last()).toHaveText(/^[a-f0-9]{64}$/);
});
test('public pages work at multiple widths', async ({ page }) => {
  const visited = new Set<string>();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ colorScheme: width === 320 || width === 768 ? 'dark' : 'light' });
    for (const route of [
      '/',
      '/zh/',
      '/download',
      '/marketplace',
      '/zh/marketplace',
      '/developers/reference',
      '/zh/developers/reference',
      '/developers/oauth',
      '/zh/developers/oauth',
      '/zh/docs/components',
      '/security',
    ]) {
      const result = await page.goto(route);
      // WebKit surfaces the conditional response on a warm navigation.
      expect(visited.has(route) ? [200, 304] : [200], route).toContain(result?.status());
      visited.add(route);
      await expect(page.locator('h1')).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
        route + ' at ' + width,
      ).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});
test('no JavaScript still exposes source and guides', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto('/');
  await expect(page.locator('.hero [data-download]')).toBeVisible();
  await expect(page.locator('#components-library')).toBeVisible();
  await page.goto('/developers/getting-started');
  await expect(page.locator('main pre').first()).toBeVisible();
  for (const prefix of ['', '/zh']) {
    await page.goto(prefix + '/developers/reference');
    await expect(page.locator('main')).toContainText('hostCapabilities');
    await expect(page.locator('main')).toContainText('hostRequirements');
    await expect(page.locator('main pre').last()).toContainText('summary');
    await page.goto(prefix + '/marketplace');
    await expect(page.locator('#query')).toBeHidden();
    const rows = page.locator('a.entry');
    if (await rows.count()) {
      await expect(rows.last()).toBeVisible();
      await rows.last().click();
      await expect(page.locator('article code').last()).toHaveText(/^[a-f0-9]{64}$/);
    }
  }
  await page.close();
});

test('stale component URLs cannot issue an installation', async ({ page }) => {
  const result = await page.goto('/zh/marketplace/unlisted-test-component');
  expect(result?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('组件暂不可用');
  await expect(page.locator('a[href^="aides:"]')).toHaveCount(0);
  await page.locator('.mast .language').click();
  await expect(page).toHaveURL(/\/marketplace$/);
});
test('copy uses the unmodified command and handles an unavailable clipboard', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          if (document.body.dataset.copied) throw new Error('denied');
          document.body.dataset.copied = value;
        },
      },
    });
  });
  await page.goto('/developers/getting-started');
  const blocks = page.locator('.code-block');
  await blocks.first().getByRole('button').click();
  await expect(page.locator('body')).toHaveAttribute(
    'data-copied',
    await blocks.first().locator('pre').innerText(),
  );
  await expect(blocks.first().getByRole('button')).toHaveText('Copied');
  await blocks.nth(1).getByRole('button').click();
  await expect(blocks.nth(1).getByRole('button')).toHaveText('Select and copy manually');
});
test('header stays usable with doubled page content', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  for (const path of ['/', '/zh/', '/docs/permissions', '/developers', '/download']) {
    await page.goto(path);
    await page.addStyleTag({ content: 'html { zoom: 200% }' });
    const bounds = await page.locator('.mast .button').boundingBox();
    expect(bounds!.x + bounds!.width, path).toBeLessThanOrEqual(1440);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      path,
    ).toBe(true);
  }
});
