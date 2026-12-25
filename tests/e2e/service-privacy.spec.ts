import { expect, test } from '@playwright/test';

for (const prefix of ['', '/zh']) {
  test('privacy details reachable from home and service guides ' + (prefix || 'en'), async ({ page }) => {
    const main = page.locator('main');
    const open = async (route: string) => {
      const link = main.locator('a[href="' + prefix + route + '"]');
      await link.focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(prefix + route);
    };
    await page.goto(prefix + '/');
    await open('/privacy');
    const title = prefix ? '隐私' : 'Privacy';
    await expect(page).toHaveTitle(title + ' · Aides');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
    await expect(main.locator('.status, [data-draft]')).toHaveCount(0);
    await expect(main.locator('#accounts')).toContainText(prefix ? '凭据' : 'credentials');
    await expect(main.locator('#services')).toContainText(prefix ? '云端模型' : 'cloud model');
    await expect(main.locator('#retention')).toContainText(prefix ? '归档' : 'Archiving');
    await open('/docs/sources');
    await expect(main).toContainText(prefix ? '公开发行的 0.8.1' : 'public 0.8.1 build');
    await expect(main).toContainText('GitHub 1.0.0');
    await expect(main).toContainText(prefix ? '短用户码' : 'short user code');
    await expect(main).toContainText(prefix ? '本地 MLX 模型' : 'local MLX model');
    await open('/privacy#services');
    await expect(main.locator('#services')).toBeInViewport();
    await page.locator('.mast .language').click();
    await expect(page).toHaveURL((prefix ? '' : '/zh') + '/privacy#services');
    await expect(main.locator('#services')).toBeInViewport();
    await page.goto(prefix + '/marketplace');
    await open('/privacy#services');
    await expect(main.locator('#services')).toContainText(prefix ? '组件' : 'Components');
    await open('/data-deletion');
    await page.goto(prefix + '/docs/troubleshooting');
    await open('/data-deletion#pending');
    await expect(main.locator('#pending')).toBeInViewport();
  });
}
