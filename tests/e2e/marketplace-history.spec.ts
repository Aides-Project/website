import { expect, test } from '@playwright/test';

for (const prefix of ['', '/zh']) {
  for (const javaScriptEnabled of [true, false]) {
    test(
      'browse published versions ' + (prefix || '/en') + (javaScriptEnabled ? '' : ' without scripts'),
      async ({ browser }) => {
        const page = await browser.newPage({ javaScriptEnabled, viewport: { width: 320, height: 768 } });
        try {
          await page.goto(prefix + '/marketplace');
          const listing = page.locator('a.entry').first();
          if (!(await listing.count())) return;
          const description = await listing.locator('p').first().innerText();
          const path = await listing.getAttribute('href');
          await listing.focus();
          await page.keyboard.press('Enter');
          await expect(page.locator('article .sub')).toHaveText(description);
          await expect(page.locator('#readme a').first()).toHaveAttribute(
            'href',
            /\/blob\/[0-9a-f]{40,64}\/README\.md$/,
          );
          await page.locator('a[href="#changelog"]').focus();
          await page.keyboard.press('Enter');
          await expect(page.locator('#changelog h2')).toBeInViewport();
          const revisions = page.locator('#changelog details');
          await expect(revisions.first()).toHaveAttribute('open', '');
          const count = await revisions.count();
          const last = revisions.last();
          if (count > 1) await expect(last).not.toHaveAttribute('open', '');
          await last.locator('summary').focus();
          await page.keyboard.press('Enter');
          await expect(last.locator('h3')).toBeVisible({ visible: count > 1 });
          const version = await last.getAttribute('data-version');
          // Start a fresh navigation, without relying on a previously open disclosure.
          await page.goto(prefix + '/marketplace');
          if (javaScriptEnabled) {
            await page.fill('#query', 'v' + version);
            await expect(page.locator('a.entry[href="' + path + '"]')).toBeVisible();
          }
          await page.goto(path + '#v' + version);
          await expect(last.locator('h3')).toBeInViewport();
          await expect(last.locator('a[href="#v' + version + '"]')).toBeVisible();
          await expect(page.locator('#changelog a[href^="aides:"]')).toHaveCount(0);
          for (const width of [320, 390, 768, 1440]) {
            await page.setViewportSize({ width, height: 768 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
              width,
            );
          }
          if (javaScriptEnabled) {
            await page.locator('.mast .language').click();
            await expect(page).toHaveURL(new RegExp('#v' + version + '$'));
            await expect(last.locator('h3')).toBeInViewport();
          }
        } finally {
          await page.close();
        }
      },
    );
  }
}
