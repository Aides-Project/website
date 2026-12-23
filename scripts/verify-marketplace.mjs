import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { atLeast, supportsCatalog } from '../src/lib/compatibility.ts';
import { get } from './sync-content.mjs';
import { sha } from './upstream/mac.mjs';

// Check the same routes before staging and after traffic changes. Every
// requested path is derived locally from verified IDs, never from remote HTML.
export async function verifyMarketplace(readPage, source, latest, publication) {
  const { catalog, installEnabled, chinese } = source;
  const entries = catalog?.entries ?? [];
  assert.equal(installEnabled, !!catalog && supportsCatalog(catalog.schemaVersion, latest));
  if (publication) {
    const { digest, ...fields } = publication;
    assert.equal(digest, sha(JSON.stringify(fields)), 'Publication digest differs');
    const active = publication.registryV2 ?? publication.registry;
    if (publication.registryExpired) {
      assert(!publication.registryV2 && publication.registry && !catalog);
    } else {
      assert.equal(Boolean(active), Boolean(catalog), 'Publication and catalog disagree');
      if (catalog) {
        assert.equal(catalog.schemaVersion, publication.registryV2 ? 2 : 1);
        assert.equal(active.schemaVersion ?? 1, catalog.schemaVersion);
        assert.equal(active.revision, catalog.revision);
        assert.equal(active.digest, sha(JSON.stringify(catalog)), 'Catalog differs from signed revision');
      }
    }
  } else assert(!catalog, 'Missing publication for current catalog');

  for (const prefix of ['', '/zh']) {
    const path = prefix + '/marketplace';
    const lang = prefix ? 'zh-Hans' : 'en';
    const listing = await readPage(path);
    assert.equal(listing.documentElement.lang, lang, path);
    const rows = [...listing.querySelectorAll('a.entry')];
    assert.deepEqual(
      rows.map((row) => row.getAttribute('href')),
      entries.map((item) => path + '/' + item.id),
      path,
    );
    if (!entries.length) continue;
    const meta = listing.querySelector('[data-channel]');
    assert.equal(meta?.getAttribute('data-channel'), String(catalog.schemaVersion), path);
    assert.equal(meta.getAttribute('data-revision'), String(catalog.revision), path);
    assert.equal(meta.querySelector('#matched')?.textContent, String(entries.length), path);
    for (let start = 0; start < entries.length; start += 4) {
      await Promise.all(
        entries.slice(start, start + 4).map(async (entry, index) => {
          const url = path + '/' + entry.id;
          const row = rows[start + index];
          const detail = await readPage(url);
          const repo = 'https://github.com/' + entry.repository;
          assert.equal(detail.documentElement.lang, lang, url);
          const name = prefix && chinese?.[entry.digest]?.name;
          const title = name && name !== entry.name ? name + ' · ' + entry.name : entry.name;
          assert.equal(row.querySelector('h2')?.textContent.trim(), title, url);
          assert.equal(detail.querySelector('h1')?.textContent.trim(), title, url);
          assert.equal(row.getAttribute('data-category'), entry.category, url);
          assert(
            row
              .querySelector('.version')
              ?.textContent.trim()
              .endsWith('· ' + entry.version),
            url,
          );
          const body = detail.querySelector('article');
          assert(body?.textContent.includes(entry.digest), url);
          assert(body.textContent.includes('Aides ' + entry.minAidesVersion + '+'), url);
          assert.equal(
            body.querySelector('a[href="' + repo + '/tree/' + entry.commit + '"]')?.textContent,
            entry.version,
            url,
          );
          assert.equal(
            body.querySelector('a[data-download]')?.getAttribute('href'),
            'https://github.com/Aides-Project/aides-app/releases/latest',
            url,
          );
          const enabled = installEnabled && atLeast(latest, entry.minAidesVersion);
          assert.deepEqual(
            [...detail.querySelectorAll('a[href^="aides:"]')].map((link) => link.getAttribute('href')),
            enabled ? ['aides://install/' + entry.id] : [],
            url,
          );
        }),
      );
    }
  }
  return entries.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const load = async (path) => {
    const bytes = await get('https://aides.dev' + path, 8 * 1024 * 1024);
    return parseHTML(bytes.toString('utf8')).document;
  };
  const count = await verifyMarketplace(
    load,
    read('src/data/registry.json'),
    read('src/data/releases.json').latest,
    read('public/publication.json'),
  );
  console.log('Verified both Marketplace listings and ' + count * 2 + ' component detail pages');
}
