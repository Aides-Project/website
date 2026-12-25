import { expect, test } from '@playwright/test';

for (const prefix of ['', '/zh']) {
  const lang = prefix ? 'zh-Hans' : 'en';
  const other = prefix ? '' : '/zh';
  const routes = ['/support', '/privacy', '/security', '/data-deletion'];

  test(
    'support and policy pages are readable without scripts or sign-in ' + lang,
    async ({ browser, baseURL }) => {
      const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
      await page.goto(prefix + '/');
      for (const route of routes) {
        const path = prefix + route;
        await expect(page.locator('.footer a[href="' + path + '"]')).toBeVisible();
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        expect(response?.request().redirectedFrom()).toBeNull();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.locator('main h1')).toBeVisible();
        await expect(page.locator('a[href="' + prefix + '/terms"], [data-draft]')).toHaveCount(0);
        await expect(page.locator('body')).not.toContainText(/@aides\.dev/i);
        await expect(page.locator('main form,main [href^="mailto:"]')).toHaveCount(0);
        await expect(page.locator('.footer [data-locale]')).toHaveAttribute('href', other + route);
      }
      const unavailable = await page.request.get(prefix + '/terms', { maxRedirects: 0 });
      expect(unavailable.status()).toBe(404);
      for (const id of ['disconnect', 'providers', 'workspace', 'pending'])
        await expect(page.locator('main h2#' + id)).toBeVisible();
      const providers = page.locator('main section').filter({ has: page.locator('#providers') });
      for (const phrase of prefix
        ? [
            'Cloudflare API 令牌需在 Cloudflare 单独撤销',
            '若曾通过 OAuth',
            '刷新列表确认授权已移除',
            '若曾使用 Vercel 登录',
            'Vercel 撤权结果',
            '重试本地清理无法代替',
          ]
        : [
            'Cloudflare API token separately',
            'If you authorized Aides through OAuth',
            'confirm the grant is gone',
            'If you used Sign in with Vercel',
            'Vercel’s revocation result',
            'or Vercel Support ↗ to revoke',
            'Retrying local cleanup cannot replace',
          ])
        await expect(providers).toContainText(phrase);
      await expect(providers.getByRole('link', { name: /Cloudflare OAuth/ })).toHaveAttribute(
        'href',
        'https://developers.cloudflare.com/fundamentals/oauth/authorizing-an-application/#view-and-revoke-authorized-applications',
      );
      await expect(providers.getByRole('link', { name: /Vercel/ })).toHaveAttribute(
        'href',
        'https://vercel.com/help',
      );
      await expect(providers.locator('a[href*="token/revoke"],a[href*="oauth2/revoke"]')).toHaveCount(0);
      await expect(page.locator('main')).toContainText(prefix ? '重试清理凭据' : 'Retry credential cleanup');
      await page.locator('main a[href="' + prefix + '/support#private"]').click();
      await expect(page.locator('#private')).toBeInViewport();
      await page.close();
    },
  );

  test('keyboard navigation and responsive policy text ' + lang, async ({ page }) => {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      await page.emulateMedia({ colorScheme: width === 320 || width === 768 ? 'dark' : 'light' });
      for (const route of routes) {
        await page.goto(prefix + route);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          ),
          route + ' at ' + width,
        ).toBe(true);
      }
    }
    await page.goto(prefix + '/data-deletion');
    await page.locator('main a[href="#providers"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#providers')).toBeInViewport();
    await page.locator('.mast .language').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(other + '/data-deletion#providers');
    await expect(page.locator('#providers')).toBeInViewport();
  });
}

test('native registration logo has a direct image response', async ({ request }) => {
  const response = await request.get('/brand/mark.png', { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/png');
});
