import { expect, test } from '@playwright/test';

for (const prefix of ['', '/zh']) {
  test('find optional sources without granting access ' + (prefix || 'en'), async ({ page }) => {
    await page.goto(prefix + '/docs');
    const link = page.locator('main a[href="' + prefix + '/docs/sources"]');
    await expect(link).toContainText('0.8.1');
    await link.focus();
    await page.keyboard.press('Enter');
    const main = page.locator('main');
    await expect(main.locator('h1')).toContainText(prefix ? '预览' : 'preview');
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
