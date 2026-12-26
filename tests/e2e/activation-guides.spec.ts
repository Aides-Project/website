import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

for (const colorScheme of ['dark', 'light'] as const) {
  test('Area setup and legacy host instructions in ' + colorScheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    for (const prefix of ['', '/zh']) {
      const main = page.locator('main');
      for (const path of ['/docs/getting-started', '/docs/areas', '/docs/components']) {
        await page.goto(prefix + path);
        await expect(main).toContainText(prefix ? '加入并启用' : 'Add and enable');
        for (const width of [320, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
            ),
            prefix + path + ' at ' + width,
          ).toBe(true);
        }
      }
      for (const text of prefix
        ? ['调整权限', '删除或发送', '手动设置', '先核实保存结果']
        : ['Adjust permissions', 'deleting or sending', 'manual setup', 'check the saved result']) {
        await expect(main).toContainText(text);
      }
      const dashboard = main.getByRole('link', { name: prefix ? '仪表板' : 'dashboard', exact: true });
      await dashboard.focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(prefix + '/docs/areas');
      await expect(main).toContainText(
        prefix ? '隐藏小组件会保留设置' : 'Hiding a widget keeps its settings',
      );
    }
  });
}
