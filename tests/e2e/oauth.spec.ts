import { expect, test } from '@playwright/test';

test('OAuth examples preserve the contract and active section across languages', async ({ page }) => {
  await page.goto('/developers/reference');
  const link = page.getByRole('link', { name: 'OAuth v1 example', exact: true });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main h1')).toHaveText('OAuth service profiles');
  await expect(page.locator('main')).toContainText('Development preview');
  const blocks = await page.locator('main pre').allTextContents();
  expect(JSON.parse(blocks[0])).toEqual({
    adapter: 'host',
    version: 1,
    capability: 'service',
    action: 'read',
    profile: { id: 'oauth.demo' },
  });
  expect(blocks[1]).toContain('oauth "$fixtures/payload.json" "$zip" "$fixtures/source.json"');
  await page.goto('/developers/oauth#test-a-workspace-grant');
  await page.locator('.mast .language').click();
  await expect(page.locator('main h1')).toHaveText('OAuth 服务配置');
  expect(await page.evaluate(() => decodeURIComponent(location.hash))).toBe('#测试工作区授权');
  await expect(page.locator('main')).toContainText('开发预览');
  expect(await page.locator('main pre').allTextContents()).toEqual(blocks);
});

test.describe('offline OAuth instructions', () => {
  test.use({ javaScriptEnabled: false });
  for (const prefix of ['', '/zh']) {
    test('guide remains readable without JavaScript ' + (prefix || 'en'), async ({ page }) => {
      await page.goto(prefix + '/developers');
      await page.locator('main a[href="' + prefix + '/developers/oauth"]').click();
      const main = page.locator('main');
      await expect(main).toContainText('minimumCapability');
      await expect(main).toContainText('test/oauth.test.mjs');
      await expect(main).toContainText(
        prefix ? '工作区主机兑换授权码' : 'The workspace host exchanges the code',
      );
      await expect(main.locator('a[href$="/specifications/oauth/v1/README.md"]')).toBeVisible();
      await expect(main.locator('a[href$="/examples/oauth"]')).toBeVisible();
      await expect(main.locator('a[href^="aides:"]')).toHaveCount(0);
    });
  }
});
