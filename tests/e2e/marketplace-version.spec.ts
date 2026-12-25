import { expect, test } from '@playwright/test';

for (const prefix of ['', '/zh']) {
  test('catalog and host versions before installation ' + (prefix || '/'), async ({ page }) => {
    await page.goto(prefix + '/');
    const components = page.locator('#components');
    await expect(components).toContainText('Aides 0.7.4');
    const note = await components.locator('.catalog-note').allTextContents();
    await components.locator('a[href="' + prefix + '/marketplace"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('article.catalog')).toBeVisible();
    await expect(page.locator('article.catalog')).toContainText(prefix ? '配置组件' : 'Configure components');
    const catalog = page.locator('[data-channel="2"]');
    if (!(await catalog.count())) {
      expect(note).toHaveLength(0);
      return;
    }
    expect(note[0]).toContain('Aides 0.8.0');
    await expect(page.locator('article .status')).toContainText('Aides 0.8.0');
    await expect(page.locator('article .status')).toContainText('Aides 0.7.4');
    const versions = page.locator('.results .version');
    expect(await versions.count()).toBe(Number(await page.locator('#matched').innerText()));
    for (const version of await versions.allInnerTexts()) expect(version).toMatch(/Aides \d+\.\d+\.\d+\+/);
    const email = page.locator('a.entry[href$="/email"]');
    if (!(await email.count())) return;
    await page.fill('#query', 'Gmail');
    await expect(email).toBeVisible();
    await expect(email).toContainText('OAuth');
    await email.focus();
    await page.keyboard.press('Enter');
    const article = page.locator('article');
    await expect(article).toContainText('Gmail');
    await expect(article.locator('#permissions')).toContainText(prefix ? '配置组件' : 'Configure components');
    if (await article.locator('#permissions code').filter({ hasText: 'gmailagent /' }).count()) {
      await expect(article).toContainText(prefix ? '本地 MLX 模型' : 'local MLX model');
    }
    await expect(article).toContainText(prefix ? '工作区主机' : 'workspace host');
    await expect(article.locator('a[data-download]')).toHaveAttribute(
      'href',
      'https://github.com/Aides-Project/aides-app/releases/latest',
    );
    await article.locator('a[href="#source"]').focus();
    await page.keyboard.press('Enter');
    await expect(article.locator('#source h2')).toBeInViewport();
  });
}
