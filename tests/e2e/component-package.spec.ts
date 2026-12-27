import { expect, test } from '@playwright/test';

for (const prefix of ['', '/zh']) {
  test('follow package paths without changing connector identities ' + (prefix || 'en'), async ({ page }) => {
    await page.goto(prefix + '/developers/components');
    const main = page.locator('main');
    for (const text of [
      'component/connectors/',
      'connectors[].entry',
      'connectors/station.json',
      'execution.script',
      'connectors/scripts/compare.js',
      'connector:station',
      '0.8.6',
    ]) {
      await expect(main).toContainText(text);
    }
    const link = main.locator('td a[href="' + prefix + '/developers/reference"]');
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(prefix + '/developers/reference$'));
    await expect(main.locator('a[href="/schemas/v1/connector.json"]')).toBeVisible();
  });
}

test.describe('component guides without scripts', () => {
  test.use({ javaScriptEnabled: false });
  for (const mode of ['dark', 'light'] as const) {
    test('keep both guides within the viewport in ' + mode, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      for (const prefix of ['', '/zh']) {
        for (const route of ['/developers/components', '/developers/reference']) {
          await page.goto(prefix + route);
          await expect(page.locator('main h1')).toBeVisible();
          for (const width of [320, 390, 768, 1440]) {
            await page.setViewportSize({ width, height: 844 });
            const fits = await page.evaluate(
              () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
            );
            expect(fits, prefix + route + ' at ' + width).toBe(true);
          }
        }
      }
    });
  }
});
