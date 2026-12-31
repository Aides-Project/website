import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { noteTitle, noteSections } from '../../src/lib/release-notes';
import type { Note } from '../../src/lib/delivery';
const source: { notes: Note[]; latest: string | null } = JSON.parse(
  readFileSync('src/data/releases.json', 'utf8'),
);
const notes = [...source.notes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
const groups = Map.groupBy(notes, ({ version }) => version.split('.').slice(0, 2).join('.'));
const bySeries = [...groups.values()].flat();
const github = 'https://github.com/Aides-Project/aides-app/releases/latest';

for (const prefix of ['', '/zh']) {
  test('GitHub release history and bilingual notes ' + (prefix || 'en'), async ({ page }) => {
    const lang = prefix ? 'zh' : 'en';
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
      await expect(page.locator('article h1')).toHaveText(noteTitle(first, lang));
      await expect(page.locator('article a[data-download]')).toHaveAttribute('href', github);
      await page.locator('article .crumb').click();
    } else {
      await page.goto(prefix + '/changelog');
    }
    await expect(page.locator('article section[data-version]')).toHaveCount(notes.length);
    await expect(page.locator('article section[data-version] h2')).toHaveText(
      bySeries.map((note) => noteTitle(note, lang)),
    );
    for (const note of bySeries) {
      if (note.original !== undefined) continue;
      const groups = page.locator('article section[data-version="' + note.version + '"] .changes');
      const expected = noteSections(note, lang);
      await expect(groups.locator('h3')).toHaveText(expected.map((group) => group.title));
      await expect(groups.locator('li')).toHaveText(expected.flatMap((group) => group.lines));
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

if (notes.length) {
  for (const prefix of ['', '/zh']) {
    const locale = prefix || 'en';
    const patch = bySeries.findLast(({ version }) => !version.endsWith('.0')) ?? bySeries.at(-1)!;
    const path = prefix + '/changelog/' + patch.version;
    test('find an older version and switch languages ' + locale, async ({ page }) => {
      await page.goto(prefix + '/changelog');
      await page.emulateMedia({ colorScheme: prefix ? 'dark' : 'light' });
      await page.keyboard.press('Control+k');
      await page.locator('#search input').fill('Aides ' + patch.version);
      const match = page.locator('#results a[href="' + path + '"]');
      await expect(match).toBeVisible();
      await match.focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(path);
      await expect(page.locator('article h1')).toHaveText(noteTitle(patch, prefix ? 'zh' : 'en'));
      await page.locator('.mast .language').click();
      await expect(page).toHaveURL((prefix ? '' : '/zh') + '/changelog/' + patch.version);
      await expect(page.locator('article time')).toHaveAttribute('datetime', patch.publishedAt);
    });

    test.describe('without scripts ' + locale, () => {
      test.use({ javaScriptEnabled: false });
      test('browse each series and open the oldest version with the keyboard', async ({ page }) => {
        await page.goto(prefix + '/changelog');
        const rows = page.locator('article [data-version]');
        await expect(rows.first().locator('details')).toHaveJSProperty('open', true);
        if (groups.size > 1) {
          const target = page.locator('.series-nav a').last();
          await target.focus();
          await page.keyboard.press('Enter');
          await expect.poll(() => new URL(page.url()).hash).toBe('#series-' + [...groups.keys()].at(-1));
          await expect(rows.last().locator('details')).toHaveJSProperty('open', false);
          await rows.last().locator('summary').focus();
          await page.keyboard.press('Enter');
          await expect(rows.last().locator('details')).toHaveJSProperty('open', true);
        }
        for (const width of [320, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 850 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        }
        const last = bySeries.at(-1)!;
        await rows.last().locator('h2 a').focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(prefix + '/changelog/' + last.version);
        if (last.url) await expect(page.locator('article a[href="' + last.url + '"]')).toBeVisible();
        await page.locator('article a[href$="/download#history"]').click();
        await expect(page).toHaveURL(prefix + '/download#history');
      });
    });
  }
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
