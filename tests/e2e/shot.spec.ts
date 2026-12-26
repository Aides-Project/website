import { expect, test } from '@playwright/test';

for (const prefix of ['', '/zh']) {
  test(
    'localized screenshot reserves space and loads full size on zoom ' + (prefix || '/'),
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const full = '/screenshots/chat' + (prefix ? '-zh' : '') + '.webp';
      const small = full.replace('.webp', '-640.webp');
      const requests: string[] = [];
      const gate = Promise.withResolvers<void>();
      await page.route('**/screenshots/**', async (route) => {
        requests.push(new URL(route.request().url()).pathname);
        await gate.promise;
        await route.continue();
      });
      const link = page.locator('.hero a.shot');
      const img = link.locator('picture.public-image > img');
      let height: number;
      try {
        await page.goto(prefix + '/', { waitUntil: 'domcontentloaded' });
        await expect(link).toHaveAttribute('href', full);
        await expect(img).toHaveAttribute('alt', prefix ? /对话|讨论/ : /conversation|readers/);
        await expect(img).toHaveAttribute('loading', 'eager');
        height = (await link.boundingBox())!.height;
        expect(height).toBeGreaterThan(100);
      } finally {
        gate.resolve();
      }
      await img.evaluate((node: HTMLImageElement) => node.decode());
      expect(Math.abs((await link.boundingBox())!.height - height)).toBeLessThan(1);
      expect(requests).toContain(small);
      expect(requests).not.toContain(full);
      await link.focus();
      await page.keyboard.press('Enter');
      const zoom = page.locator('dialog.zoom picture.public-image > img');
      await expect(zoom).toBeVisible();
      expect(
        await zoom.evaluate(async (node: HTMLImageElement) => {
          await node.decode();
          return new URL(node.currentSrc).pathname;
        }),
      ).toBe(full);
      await expect(zoom).toHaveAttribute('alt', (await img.getAttribute('alt'))!);
      await page.keyboard.press('Escape');
      await expect(link).toBeFocused();
    },
  );
}
