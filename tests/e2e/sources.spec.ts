import { expect, test } from '@playwright/test';

for (const prefix of ['', '/zh']) {
  test('find optional sources without granting access ' + (prefix || 'en'), async ({ page }) => {
    await page.goto(prefix + '/docs');
    const link = page.locator('main a[href="' + prefix + '/docs/sources"]');
    await expect(link).toContainText('0.8.1');
    await link.focus();
    await page.keyboard.press('Enter');
    const main = page.locator('main');
    await expect(main.locator('h1')).toHaveText(prefix ? '账户与来源' : 'Accounts and sources');
    await expect(main.locator('a[href$="/releases/tag/0.8.1"]')).toBeVisible();
    await expect(main.locator('a[href$="/releases/tag/0.8.0"]')).toBeVisible();
    for (const label of prefix
      ? ['设置 → 账户', '仅断开此组件…', '系统设置 → 隐私与安全性', '将副本存储到…']
      : [
          'Settings → Accounts',
          'Disconnect only this component…',
          'System Settings → Privacy & Security',
          'Save a copy to…',
        ]) {
      await expect(main).toContainText(label);
    }
    await expect(main.locator('a[href^="aides:"], .sl-markdown-content a[data-download]')).toHaveCount(0);
  });
}

test('keep the file instructions selected across languages', async ({ page }) => {
  await page.goto('/docs/sources#save-a-file-copy');
  await page.locator('.mast .language').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  expect(await page.evaluate(() => decodeURIComponent(location.hash))).toBe('#存储文件副本');
});

test('development preview links and commands agree with the published references', async ({
  page,
  request,
}) => {
  const index = await (await request.get('/llms.txt')).text();
  let commands: string[] | undefined;
  for (const prefix of ['', '/zh']) {
    await page.goto(prefix + '/developers/reference');
    const main = page.locator('main');
    for (const name of ['apple', 'apple-matrix', 'drive']) {
      const path = '/schemas/v1/' + name + '.json';
      await expect(main.locator('a[href="' + path + '"]')).toBeVisible();
      expect(index).toContain('https://aides.dev' + path);
      const schema = await (await request.get(path)).json();
      expect(schema.$id).toMatch(new RegExp(path.replace('.', '\\.') + '$'));
    }
    await main.locator('a[href="' + prefix + '/developers/sources"]').click();
    await expect(main).toContainText(prefix ? '0.8.1 宿主契约' : '0.8.1 host contracts');
    await expect(main.locator('a[href="' + prefix + '/changelog/0.8.1"]')).toBeVisible();
    await expect(main).toContainText(prefix ? '本地 MLX 模型' : 'local MLX model');
    const route = main.locator('a[href$="/specifications/v1/apple-routes.json"]');
    await expect(route).toBeVisible();
    const routeURL = await route.getAttribute('href');
    if (!routeURL) throw new Error('Missing Apple route link');
    expect(index).toContain('(' + routeURL + ')');
    const blocks = await main.locator('pre').allTextContents();
    expect(blocks[0]).toContain('node --test test/apple.test.mjs');
    expect(blocks[0]).toContain('lookup-example-1.0.1.zip');
    await expect(main).toContainText('truncated');
    await expect(main).toContainText(prefix ? '20 个契约用例' : '20 cases');
    expect(JSON.parse(blocks[1])).toEqual({
      adapter: 'host',
      capability: 'apple',
      version: 1,
      profile: { id: 'apple.dictionary' },
      action: 'read',
    });
    if (commands) expect(blocks).toEqual(commands);
    commands = blocks;
    await expect(main.locator('a[href^="aides:"]')).toHaveCount(0);
    await expect(main).toContainText('googledriveagent');
    await expect(main).toContainText('WeatherKit');
    await expect(main).toContainText('ui.kind.folder');
    await expect(main).toContainText('ui.status.offline');
    const labels = main.locator('a[href$="/cli/test/drive-locales.test.mts"]');
    await expect(labels).toHaveAttribute(
      'href',
      routeURL.replace('specifications/v1/apple-routes.json', 'cli/test/drive-locales.test.mts'),
    );
    const templateLink = await main.locator('a[href$="/examples/apple"]').getAttribute('href');
    const template = templateLink?.split('/tree/')[1]?.split('/')[0];
    expect(template).toMatch(/^[0-9a-f]{64}$/);
    await page.goto(prefix + '/developers/getting-started');
    await expect(main.locator('pre').first()).toContainText('git checkout --detach ' + template);
    await page.goto(prefix + '/developers/examples');
    await expect(main.locator('a[href$="/tree/' + template + '"]')).toBeVisible();
    await expect(main).toContainText(prefix ? '12 个用例' : '12 cases');
  }
});

test.describe('source guides without scripts', () => {
  test.use({ javaScriptEnabled: false });
  for (const mode of ['dark', 'light'] as const) {
    test('readable at mobile and desktop widths in ' + mode, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      for (const prefix of ['', '/zh']) {
        for (const path of ['/developers/sources', '/docs/sources']) {
          await page.goto(prefix + path);
          await expect(page.locator('main h1')).toContainText(
            path === '/developers/sources' ? '0.8.1' : prefix ? '账户与来源' : 'Accounts and sources',
          );
          for (const width of [320, 390, 768, 1440]) {
            await page.setViewportSize({ width, height: 844 });
            const fits = await page.evaluate(
              () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
            );
            expect(fits, prefix + path + ' at ' + width).toBe(true);
          }
        }
      }
    });
  }
});
