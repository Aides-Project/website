import { expect, test, type Page } from '@playwright/test';

async function checkAppearance(page: Page, mode: string, scheme: 'light' | 'dark') {
  await expect(page.locator('html')).toHaveAttribute('data-appearance', mode);
  await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
  const active = page.locator('.mast #theme [data-mode]:visible');
  await expect(active).toHaveAttribute('data-mode', mode);
  for (const mark of await page.locator('.brand img').all()) {
    await expect(mark).toHaveAttribute('src', '/brand/mark.svg');
    await expect(mark).toHaveCSS('filter', scheme === 'dark' ? 'invert(1)' : 'none');
  }
  const icon = page.locator('head > link[rel~="icon"]');
  await expect(icon).toHaveAttribute('href', '/brand/favicon-' + scheme + '-v2.png');
  const image = await icon.evaluate(async (link: HTMLLinkElement) => {
    const img = new Image();
    img.src = link.href;
    await img.decode();
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return [img.naturalWidth, ctx.getImageData(32, 32, 1, 1).data[0], ctx.getImageData(21, 22, 1, 1).data[0]];
  });
  expect(image).toEqual(scheme === 'light' ? [64, 255, 0] : [64, 0, 255]);
}

test('tab and site marks follow the system, then the keyboard selection across languages', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/changelog');
  await expect(page.locator('footer #theme, select#theme')).toHaveCount(0);
  const button = page.locator('.mast .language + #theme');
  await expect(button).toHaveAccessibleName('Theme: System. Switch to Light');
  await checkAppearance(page, 'auto', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await checkAppearance(page, 'auto', 'dark');
  await button.press('Enter');
  await checkAppearance(page, 'light', 'light');
  await expect(button).toBeFocused();
  await button.press('Space');
  await page.emulateMedia({ colorScheme: 'light' });
  await checkAppearance(page, 'dark', 'dark');
  await page.locator('.mast .language').click();
  await expect(page).toHaveURL('/zh/changelog');
  await expect(button).toHaveAccessibleName('深色外观，切换为跟随系统');
  await checkAppearance(page, 'dark', 'dark');
  await page.goto('/zh/docs/permissions');
  await checkAppearance(page, 'dark', 'dark');
  await button.click();
  await checkAppearance(page, 'auto', 'light');
  await expect(button).toHaveAccessibleName('外观跟随系统，切换到浅色');
  await page.reload();
  await page.emulateMedia({ colorScheme: 'dark' });
  await checkAppearance(page, 'auto', 'dark');
});

test('stored explicit choices win, invalid settings fall back and adjacent tabs sync', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('aides-theme', 'light'));
  await page.reload();
  await checkAppearance(page, 'light', 'light');
  const other = await context.newPage();
  await other.goto('/developers');
  await other.locator('.mast #theme').click();
  await checkAppearance(page, 'dark', 'dark');
  await other.evaluate(() => localStorage.setItem('aides-theme', 'invalid'));
  await checkAppearance(page, 'auto', 'dark');
  await other.close();
});

test('narrow headers keep the switch available even without storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new Error('blocked');
      },
    });
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 720 });
    for (const path of ['/zh/', '/changelog', '/docs', '/zh/missing-page']) {
      await page.goto(path);
      await expect(page.locator('.mast .language')).toBeVisible();
      await expect(page.locator('.mast .brand img')).toBeVisible();
      await checkAppearance(page, 'auto', 'dark');
      await page.locator('.mast #theme').click();
      await checkAppearance(page, 'light', 'light');
      await page.locator('.mast [data-search]').click();
      await expect(page.locator('#search')).toBeVisible();
    }
  }
});

test('no script keeps language navigation and hides the inactive theme button', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  for (const path of ['/changelog', '/zh/docs']) {
    await page.goto(path);
    await expect(page.locator('.mast .language')).toBeVisible();
    await expect(page.locator('#theme')).toBeHidden();
    await expect(page.locator('head > link[rel~="icon"]')).toHaveAttribute(
      'href',
      '/brand/favicon-light-v2.png',
    );
  }
  await page.close();
});
