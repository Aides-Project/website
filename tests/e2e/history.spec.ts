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
