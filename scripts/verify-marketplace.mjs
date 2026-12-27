import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { atLeast, supportsCatalog } from '../src/lib/compatibility.ts';
import { checkResponse } from './verify-artwork.mjs';
import { readPublicFile } from './public-files.mjs';
import { revalidate } from './asset-headers.mjs';
import { get } from './sync-content.mjs';
import { clientVersion } from './github-client.mjs';
import { renderMarkdown } from './published-markdown.mjs';
import { sha } from './upstream/mac.mjs';

const normalized = (text) => text.replace(/\s+/g, ' ').trim();

function verifyMarkdown(element, markdown, context, url) {
  const html = renderMarkdown(markdown || '', context);
  const expected = parseHTML('<div>' + html + '</div>').document.querySelector('div');
  const actual = element.querySelector('.published-markdown');
  assert.equal(normalized(actual?.textContent ?? ''), normalized(expected.textContent), url);
  const links = (root) => [...(root?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
  assert.deepEqual(links(actual), links(expected), url);
}

// Compare the rendered languages, anchors and pinned source links with the
// deployment inputs. Older publication records have no presentation field.
function verifyCopy(source, entry, row, body, zh, url) {
  const { repository, commit } = entry;
  const repo = 'https://github.com/' + repository;
  const blob = repo + '/blob/' + commit + '/';
  const candidate = Object.hasOwn(source.presentation, entry.id) ? source.presentation[entry.id] : undefined;
  const copy = candidate?.history.some(
    (item) =>
      ['version', 'commit', 'digest', 'minAidesVersion'].every((key) => entry[key] === item[key]) &&
      !item.withdrawn &&
      !item.paused,
  )
    ? candidate
    : undefined;
  const description =
    (zh && source.chinese?.[entry.digest]?.description) || copy?.description?.trim() || entry.description;
  assert.equal(normalized(row.querySelector('p')?.textContent ?? ''), normalized(description), url);
  assert.equal(
    normalized(body.querySelector('.sub')?.textContent ?? ''),
    normalized(description || body.querySelector('h1').textContent),
    url,
  );
  assert.equal(Boolean(body.querySelector('[data-conflict]')), Boolean(candidate && !copy), url);
  assert(body.querySelector('#readme a[href="' + blob + 'README.md"]'), url);
  if (entry.license) assert(body.querySelector('#source a[href="' + blob + 'LICENSE"]'), url);
  const sections = copy?.readme?.en?.sections ?? [];
  assert.equal(body.querySelectorAll('#readme h3').length, sections.length, url);
  for (const section of sections) {
    const translated = zh && copy.readme.zh?.sections.find((item) => item.id === section.id);
    const chapter = body.querySelector('#readme-' + section.id);
    assert.equal(chapter?.parentElement.lang, translated ? 'zh-Hans' : 'en', url);
    assert(normalized(chapter.textContent).startsWith(normalized((translated || section).title)), url);
    verifyMarkdown(
      chapter.parentElement,
      (translated || section).markdown,
      { repository, commit, file: translated ? 'README.zh-Hans.md' : 'README.md' },
      url,
    );
  }
  const versions = copy?.history ?? [entry];
  const details = [...body.querySelectorAll('#changelog details')];
  assert(body.querySelector('a[href="#changelog"]'), url);
  assert.deepEqual(
    details.map((el) => el.getAttribute('data-version')),
    versions.map((v) => v.version),
    url,
  );
  for (const [index, version] of versions.entries()) {
    const detail = details[index];
    const id = 'v' + version.version;
    assert.equal(detail.hasAttribute('open'), index === 0, url);
    assert.equal(detail.querySelector('summary strong')?.textContent, id, url);
    assert.equal(detail.querySelector('h3')?.id, id, url);
    assert(detail.querySelector('h3').textContent.includes('Aides ' + version.minAidesVersion + '+'), url);
    assert(detail.querySelector('a[href="#' + id + '"]'), url);
    assert.equal(Boolean(detail.querySelector('[data-withdrawn]')), !!version.withdrawn, url);
    assert.equal(Boolean(detail.querySelector('[data-paused]')), !!version.paused, url);
    assert.equal(detail.querySelector('time')?.getAttribute('datetime'), version.publishedAt, url);
    const expectedURL = repo + '/releases/tag/' + id;
    assert.equal(
      detail.querySelector('[data-release]')?.getAttribute('href'),
      version.url === expectedURL && !version.paused ? expectedURL : undefined,
      url,
    );
    const translated = zh && version.zh?.trim();
    verifyMarkdown(
      detail,
      version.paused ? '' : translated || version.en?.trim(),
      { repository, commit: version.commit, file: translated ? 'CHANGELOG.zh-Hans.md' : 'CHANGELOG.md' },
      url,
    );
  }
}

// A text fallback is legitimate for an unillustrated component. Once an
// image has been projected, both pages must expose its exact PNG candidates.
export function verifyPictures(row, detail, assets, url) {
  for (const [root, selector, kind] of [
    [row, '.component-glyph', 'color'],
    [detail, '.component-glyph', 'color'],
    [detail, '.scene-art', 'banner'],
    [detail, '.guide-art', 'illustration'],
  ]) {
    const refs = assets?.[kind] ?? [];
    if (!refs.length) continue;
    const image = root.querySelector(selector + ' picture[data-image] img');
    const paths = image
      ?.getAttribute('srcset')
      ?.split(',')
      .map((x) => x.trim().split(/\s+/)[0]);
    assert.deepEqual(
      paths,
      refs.map((ref) => ref.path),
      url + ' ' + kind,
    );
  }
}

// Check the same routes before staging and after traffic changes. Every
// requested path is derived locally from verified IDs, never from remote HTML.
export async function verifyMarketplace(readPage, source, software, publication) {
  const latest = clientVersion(source, software, publication);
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
    const pictures = new Map();
    if (publication?.center) {
      const locale = prefix ? 'zh' : 'en';
      const bytes = readPublicFile(
        'public',
        'component-center/v1/' + locale + '/index.json',
        2 * 1024 * 1024,
      );
      assert.equal(sha(bytes), publication.center[locale]);
      for (const entry of JSON.parse(bytes).entries) pictures.set(entry.id, entry.assets);
    }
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
          verifyPictures(row, body, pictures.get(entry.id), url);
          if (source.presentation) verifyCopy(source, entry, row, body, !!prefix, url);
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
    const bytes = await get('https://aides.dev' + path, 8 * 1024 * 1024, async (url, init) =>
      checkResponse(await fetch(url, init), path, 'text/html', revalidate),
    );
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
