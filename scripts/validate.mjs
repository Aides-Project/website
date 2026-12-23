import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import sharp from 'sharp';
import { gunzipSync } from 'node:zlib';

import { atLeast, supportsCatalog } from '../src/lib/compatibility.ts';

const github = 'https://github.com/Aides-Project/aides-app/releases/latest';
const origin = 'https://aides.dev';
const input = (file) => readFileSync(file, 'utf8');
const get = (file) => input('dist/' + file);
const pages = new Map();
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => f.parentPath.replace(/^dist\/?/, '') + (f.parentPath === 'dist' ? '' : '/') + f.name);
const prohibited =
  /\/Users\/[^/]+\/|(?:^|\/)aides-docs\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{30,}/i;
for (const file of files) {
  assert(!/(^|\/)(\.git|tests|node_modules|\.env|\.DS_Store)(\/|$)|\.map$/i.test(file), file);
  if (/\.(json|html|md|txt|js|xml|css)$/i.test(file)) assert(!prohibited.test(get(file)), file);
  if (file.endsWith('.webp') || file.endsWith('.png')) {
    const { exif, xmp, iptc } = await sharp('dist/' + file).metadata();
    assert(!exif && !xmp && !iptc, 'Unexpected image metadata in ' + file);
  }
  if (file.endsWith('.html')) {
    const { document } = parseHTML(get(file));
    const path =
      '/' +
      file
        .replace(/(?:^|\/)index\.html$/, (part) => (part.startsWith('/') ? '/' : ''))
        .replace(/\.html$/, '');
    assert.equal(document.querySelectorAll('h1').length, 1, path + ' must have one main heading');
    assert.equal(document.documentElement.lang, path.startsWith('/zh/') ? 'zh-Hans' : 'en', path);
    assert(
      document.title && document.querySelector('meta[name="description"]')?.getAttribute('content'),
      path,
    );
    assert(document.querySelector('meta[property="og:image"]'), path);
    pages.set(path, document);
  }
}
function local(path) {
  return pages.has(path) || files.includes(path.slice(1));
}
const { catalog, installEnabled } = JSON.parse(input('src/data/registry.json'));
const { latest, releases, notes } = JSON.parse(input('src/data/releases.json'));
assert.equal(Boolean(latest), Boolean(releases.find((r) => r.version === latest)));
assert.equal(installEnabled, !!catalog && supportsCatalog(catalog.schemaVersion, latest));
if (catalog) assert(Date.parse(catalog.expiresAt) > Date.now(), 'The catalog needs renewal');
const sitemap = get('sitemap-0.xml');
const routeTitles = new Set();
const skipPage = (path) => path.endsWith('/404');
for (const [path, doc] of pages) {
  if (!skipPage(path)) {
    const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
    assert.equal(canonical, origin + path);
    const title = doc.title + ' ' + doc.documentElement.lang;
    assert(!routeTitles.has(title), 'Repeated title ' + title);
    routeTitles.add(title);
    assert(sitemap.includes('<loc>' + canonical + '</loc>'), 'Missing sitemap entry for ' + path);
    assert(doc.querySelector('[data-pagefind-body]'), path);
    const other = path.startsWith('/zh/') ? path.slice(3) : '/zh' + path;
    assert(
      pages.has(other) && doc.querySelector('link[rel="alternate"][href="' + origin + other + '"]'),
      'Translation missing for ' + path,
    );
  } else assert(!sitemap.includes('<loc>' + origin + path + '</loc>'));
  for (const link of doc.querySelectorAll('a[data-download]'))
    assert.equal(link.getAttribute('href'), github, path);
  for (const copy of doc.querySelectorAll('[data-copy^="https:"]')) {
    const target = copy.getAttribute('data-copy');
    assert(
      target === github ||
        releases.some(
          (r) => r.version !== latest && path.endsWith('/changelog/' + r.version) && target === r.downloadURL,
        ),
      path,
    );
  }
  for (const el of doc.querySelectorAll('a[href],script[src],img[src],link[href]')) {
    const value = el.getAttribute('href') || el.getAttribute('src');
    const url = new URL(value, origin + path);
    if (url.protocol === 'aides:') {
      assert(
        installEnabled &&
          catalog?.entries.some(
            (x) =>
              'aides://install/' + x.id === value &&
              path.endsWith('/marketplace/' + x.id) &&
              atLeast(latest, x.minAidesVersion),
          ),
        value,
      );
      continue;
    }
    assert.equal(url.protocol, 'https:', value);
    if (url.hostname === 'download.aides.dev')
      assert(
        releases.some((x) => [x.downloadURL, x.checksumsURL].includes(value)),
        value,
      );
    if (url.hostname === 'registry.aides.dev')
      assert(
        catalog?.entries.some(
          (x) => 'https://registry.aides.dev/packages/' + x.id + '/' + x.version + '/' + x.filename === value,
        ),
        value,
      );
    if (url.origin !== origin) continue;
    assert(local(url.pathname), path + ' links to missing ' + url.pathname);
    if (url.hash && pages.has(url.pathname))
      assert(
        pages.get(url.pathname).getElementById(decodeURIComponent(url.hash.slice(1))),
        path + ' links to missing ' + value,
      );
    if (el.localName === 'img') {
      assert(
        el.hasAttribute('width') && el.hasAttribute('height') && el.hasAttribute('alt'),
        path + ' missing image attributes',
      );
      for (const src of el.getAttribute('srcset')?.split(',') || [])
        assert(local(src.trim().split(' ')[0]), src);
    }
  }
  if (/^\/(zh\/)?(developers|docs)(\/|$)/.test(path)) {
    const edit = doc.querySelector('a[href*="/website/edit/main/"]');
    assert(edit && existsSync(edit.href.split('/website/edit/main/')[1]), 'Invalid edit link ' + path);
  }
}
for (const prefix of ['', '/zh']) {
  const market = pages.get(prefix + '/marketplace');
  assert.equal(market.querySelectorAll('a.entry').length, catalog?.entries.length || 0);
  for (const entry of catalog?.entries || []) {
    const detail = pages.get(prefix + '/marketplace/' + entry.id);
    assert(detail?.body.textContent.includes(entry.digest), entry.id);
    assert.equal(
      Boolean(detail.querySelector('a[href^="aides:"]')),
      installEnabled && atLeast(latest, entry.minAidesVersion),
    );
  }
  for (const note of notes)
    assert(pages.get(prefix + '/changelog/' + note.version)?.body.textContent.includes(note.version));
  const home = pages.get(prefix + '/');
  assert.equal(home.querySelectorAll('main a[data-download]').length, 2);
  const lang = prefix ? '-zh' : '';
  assert.equal(home.querySelector('.hero img').getAttribute('src'), '/screenshots/chat' + lang + '.webp');
  const photos = [...home.querySelectorAll('a.shot img')];
  assert.equal(photos.length, 9);
  for (const image of photos) {
    const path = image.getAttribute('src');
    assert(path.endsWith(lang + '.webp') && local(path), path);
    for (const width of [640, 1160]) assert(local(path.replace('.webp', '-' + width + '.webp')), path);
  }
  const help = pages.get(prefix + '/download');
  assert.equal(help.querySelector('article a[data-download]').getAttribute('href'), github);
  assert.equal(help.querySelector('article button[data-copy]').getAttribute('data-copy'), github);
}
assert(get('llms.txt').includes(github));
for (const [, path] of get('llms.txt').matchAll(/\(https:\/\/aides\.dev(\/[^)]+)\)/g))
  assert(local(path), path);
const schemas = new Map();
for (const name of ['component', 'connector', 'shape', 'ui', 'locale']) {
  const schema = JSON.parse(get('schemas/v1/' + name + '.json'));
  assert(schema.$id.endsWith('/schemas/v1/' + name + '.json'));
  schemas.set(schema.$id, schema);
}
function checkRefs(value, id) {
  if (!value || typeof value !== 'object') return;
  if (value.$ref) {
    const [root, pointer] = new URL(value.$ref, id).href.split('#');
    let target = schemas.get(root);
    for (const part of pointer?.split('/').slice(1) || [])
      target = target?.[part.replaceAll('~1', '/').replaceAll('~0', '~')];
    assert(target, 'Unresolved schema reference ' + value.$ref);
  }
  for (const item of Object.values(value)) checkRefs(item, id);
}
for (const [id, schema] of schemas) checkRefs(schema, id);
const langs = JSON.parse(get('pagefind/pagefind-entry.json')).languages;
assert(langs.en && langs['zh-hans']);
assert(get('_headers').includes("frame-ancestors 'none'"));
assert(get('_headers').includes('must-revalidate, no-transform'), 'Preserve the original HTML at the edge');
console.log(
  pages.size +
    ' pages in two languages, ' +
    files.length +
    ' public files, ' +
    schemas.size +
    ' referenced schemas verified',
);

const indexed = new Set();
for (const file of files.filter((file) => file.endsWith('.pf_fragment'))) {
  const content = gunzipSync(readFileSync('dist/' + file), { maxOutputLength: 1024 * 1024 }).toString('utf8');
  assert(!prohibited.test(content), 'Unexpected private content in ' + file);
  const fragment = JSON.parse(content.slice(content.indexOf('{')));
  const path = fragment.url.replace(/\.html$/, '').replace(/^\/zh$/, '/zh/');
  assert(pages.has(path) && !skipPage(path), 'Unexpected indexed page ' + fragment.url);
  assert(fragment.content && fragment.meta.title, 'Incomplete search record ' + path);
  indexed.add(path);
}
assert.deepEqual(indexed, new Set([...pages.keys()].filter((path) => !skipPage(path))));
console.log(indexed.size + ' public search records inspected');
