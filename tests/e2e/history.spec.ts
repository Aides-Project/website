import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Note } from '../../src/lib/delivery';
const source: { notes: Note[]; latest: string | null } = JSON.parse(
  readFileSync('src/data/releases.json', 'utf8'),
);
const notes = [...source.notes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
const github = 'https://github.com/Aides-Project/aides-app/releases/latest';

for (const prefix of ['', '/zh']) {
  test('GitHub release history and bilingual notes ' + (prefix || 'en'), async ({ page }) => {
    const history = notes.filter((n) => n.version !== source.latest);
    await page.setViewportSize({ width: 320, height: 780 });
    await page.emulateMedia({ colorScheme: prefix ? 'dark' : 'light' });
    await page.goto(prefix + '/download');
    const links = page.locator('article .list-row[data-version]');
    await expect(links).toHaveCount(history.length);
    if (history.length) {
      const first = history[0];
      await expect(links.first()).toHaveAttribute('href', prefix + '/changelog/' + first.version);
      await links.first().focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('article h1')).toHaveText('Aides ' + first.version);
      await expect(page.locator('article a[data-download]')).toHaveAttribute('href', github);
      await page.locator('article .crumb').click();
    } else {
      await page.goto(prefix + '/changelog');
    }
    await expect(page.locator('article section[data-version]')).toHaveCount(notes.length);
    await expect(page.locator('article section[data-version] h2')).toHaveText(
      notes.map((note) => 'Aides ' + note.version),
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

import { upcoming } from '../../src/lib/upcoming';

const draft = upcoming(notes);
if (draft) {
  for (const prefix of ['', '/zh']) {
    test('candidate is separate from published releases ' + (prefix || 'en'), async ({ page }) => {
      const path = prefix + '/changelog/' + draft.version;
      for (const width of [320, 1440]) {
        await page.setViewportSize({ width, height: 850 });
        await page.emulateMedia({ colorScheme: width === 320 ? 'dark' : 'light' });
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        expect(response?.request().redirectedFrom()).toBeNull();
        expect(response?.headers()['content-type']).toContain('text/html');
        await expect(page.locator('html')).toHaveAttribute('lang', prefix ? 'zh-Hans' : 'en');
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          'href',
          'https://aides.dev' + path,
        );
        await expect(page.locator('h1')).toContainText(prefix ? '更新预告' : 'preview');
        await expect(page.locator('article [data-upcoming]')).toBeVisible();
        await expect(page.locator('article [data-download], article time')).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.locator('article .crumb').focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(prefix + '/changelog');
        await expect(page.locator('article a[href="' + path + '"]')).toHaveCount(0);
      }
    });
  }
}
