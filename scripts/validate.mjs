import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import sharp from 'sharp';
import { gunzipSync } from 'node:zlib';

import { checkImages } from './check-images.mjs';
import { checkAssetHeaders } from './asset-headers.mjs';
import { verifySchemas } from './specification-schemas.mjs';
import { verifyMarketplace } from './verify-marketplace.mjs';
import { noteSections, noteTitle } from '../src/lib/release-notes.ts';
import { upcoming } from '../src/lib/upcoming.ts';
import { atLeast } from '../src/lib/compatibility.ts';
import { clientVersion } from './github-client.mjs';

const github = 'https://github.com/Aides-Project/aides-app/releases/latest';
const origin = 'https://aides.dev';
const input = (file) => readFileSync(file, 'utf8');
const get = (file) => input('dist/' + file);
const pages = new Map();
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => f.parentPath.replace(/^dist\/?/, '') + (f.parentPath === 'dist' ? '' : '/') + f.name);
const paths = new Set(files);
const prohibited =
  /\/Users\/[^/]+\/|(?:^|\/)aides-docs\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{30,}/i;
// Production and downloadable branch previews must pass the same publication checks.
const unpublished =
  /\b(?:privacy(?: notice)?|terms)\s*\(draft\)|\bdraft (?:terms|privacy notice)\b|privacy notice for review|隐私说明（?审阅稿|条款草案|[\w.+-]+@aides\.dev\b/i;
for (const file of files) {
  assert(!/^(?:zh\/)?terms(?:\.html|\/|$)/i.test(file), 'Unpublished route ' + file);
  assert(!/(^|\/)(\.git|tests|node_modules|\.env|\.DS_Store)(\/|$)|\.map$/i.test(file), file);
  if (/\.(json|html|md|txt|js|xml|css)$/i.test(file)) {
    const content = get(file);
    assert(!prohibited.test(content), file);
    assert(!unpublished.test(content), 'Unpublished policy or contact in ' + file);
  }
  if (file.startsWith('icon-previews/')) {
    const bytes = readFileSync('dist/' + file);
    const digest = createHash('sha256').update(bytes).digest('hex');
    assert.equal(file, 'icon-previews/' + digest + '.webp');
    assert(bytes.length <= 32 * 1024, 'Icon preview sheet exceeded its budget');
  }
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
    assert.equal(document.querySelectorAll('.mast .language + button#theme').length, 1, path);
    assert(!document.querySelector('.footer #theme, select#theme'), path);
    assert.equal(document.querySelectorAll('.brand img[src="/brand/mark.svg"]').length, 2, path);
    assert.equal(
      document.querySelector('head > link[rel~="icon"]')?.getAttribute('href'),
      '/brand/favicon-light-v2.png',
      path,
    );
    pages.set(path, document);
  }
}
function local(path) {
  return pages.has(path) || files.includes(path.slice(1));
}
const mark = await sharp('dist/brand/mark.png').metadata();
assert.deepEqual([mark.format, mark.width, mark.height], ['png', 512, 512], 'Registration logo');
const lightIcon = readFileSync('dist/brand/favicon-light-v2.png');
const darkIcon = readFileSync('dist/brand/favicon-dark-v2.png');
for (const [icon, paper] of [
  [lightIcon, 255],
  [darkIcon, 0],
]) {
  const { data, info } = await sharp(icon).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [64, 64, 4]);
  const pixel = (x, y) => Array.from(data.subarray(4 * (y * 64 + x), 4 * (y * 64 + x + 1)));
  assert.equal(pixel(0, 0)[3], 0, 'Rounded tab icon');
  assert.deepEqual(pixel(32, 32), [paper, paper, paper, 255], 'Tab icon background');
  const ink = 255 - paper;
  assert.deepEqual(pixel(21, 22), [ink, ink, ink, 255], 'Tab icon left eye');
  assert.deepEqual(pixel(42, 15), [ink, ink, ink, 255], 'Tab icon right eye');
}
assert.deepEqual(readFileSync('dist/favicon.ico').subarray(22), lightIcon, 'Default favicon');
const source = JSON.parse(input('src/data/registry.json'));
const { catalog, installEnabled } = source;
const { latest, releases, notes } = JSON.parse(input('src/data/releases.json'));
assert.equal(Boolean(latest), Boolean(releases.find((r) => r.version === latest)));
const publication = existsSync('public/publication.json') ? JSON.parse(get('publication.json')) : undefined;
if (publication) assert.equal(get('publication.json'), input('public/publication.json'));
await verifyMarketplace((path) => pages.get(path), source, latest, publication);
const client = clientVersion(source, latest, publication);
if (catalog) assert(Date.parse(catalog.expiresAt) > Date.now(), 'The catalog needs renewal');
const sitemap = get('sitemap-0.xml');
const routeTitles = new Set();
const draft = upcoming(notes);
const isPreview = (path) =>
  draft && ['/changelog/' + draft.version, '/zh/changelog/' + draft.version].includes(path);
const skipPage = (path) => path.endsWith('/404') || isPreview(path);
for (const [path, doc] of pages) {
  if (!path.endsWith('/404')) {
    const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
    assert.equal(canonical, origin + path);
    const title = doc.title + ' ' + doc.documentElement.lang;
    assert(!routeTitles.has(title), 'Repeated title ' + title);
    routeTitles.add(title);
    assert.equal(sitemap.includes('<loc>' + canonical + '</loc>'), !isPreview(path), path);
    assert.equal(Boolean(doc.querySelector('[data-pagefind-body]')), !isPreview(path), path);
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
  checkImages(doc, path, paths);
  for (const el of doc.querySelectorAll('a[href],script[src],link[href]')) {
    const value = el.getAttribute('href') || el.getAttribute('src');
    const url = new URL(value, origin + path);
    if (url.protocol === 'aides:') {
      assert(
        installEnabled &&
          catalog?.entries.some(
            (x) =>
              'aides://install/' + x.id === value &&
              path.endsWith('/marketplace/' + x.id) &&
              atLeast(client, x.minAidesVersion),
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
  }
  if (/^\/(zh\/)?(developers|docs)(\/|$)/.test(path)) {
    const edit = doc.querySelector('a[href*="/website/edit/main/"]');
    assert(edit && existsSync(edit.href.split('/website/edit/main/')[1]), 'Invalid edit link ' + path);
  }
}
// Pin the text served to visitors. Update both values only after bilingual policy review.
const privacyText = {
  en: '0dc0607aa66e8d9e48f2837dbd72a0db476a89caaddf2cc833edd013327bbca9',
  zh: '36692f4bb91e2df7f4a278622a7c465493db4159007639b5f9f6885deb79c8ed',
};
for (const prefix of ['', '/zh']) {
  const privacy = pages.get(prefix + '/privacy');
  assert.equal(privacy.querySelector('main h1')?.textContent.trim(), prefix ? '隐私' : 'Privacy');
  const text = privacy.querySelector('main').textContent.replace(/\s+/g, ' ').trim();
  assert.equal(
    createHash('sha256').update(text).digest('hex'),
    privacyText[prefix ? 'zh' : 'en'],
    'Unexpected privacy text at ' + prefix + '/privacy',
  );
  for (const path of ['/privacy', '/support', '/security', '/data-deletion']) {
    assert(pages.get(prefix + '/').querySelector('footer a[href="' + prefix + path + '"]'), path);
    assert(pages.has(prefix + path), path);
  }
  const timeline = pages.get(prefix + '/changelog');
  const chronological = [...notes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const groups = Map.groupBy(chronological, (note) => note.version.split('.').slice(0, 2).join('.'));
  assert.deepEqual(
    [...timeline.querySelectorAll('article [data-series]')].map((group) => group.getAttribute('data-series')),
    [...groups.keys()],
  );
  assert(!timeline.querySelector('article [data-preview], article [data-upcoming]'));
  const sections = [...timeline.querySelectorAll('article section[data-version]')];
  const grouped = [...groups.values()].flat();
  assert.deepEqual(
    sections.map((row) => row.getAttribute('data-version')),
    grouped.map((note) => note.version),
  );
  for (const [index, note] of grouped.entries()) {
    const path = prefix + '/changelog/' + note.version;
    const section = sections[index];
    const series = section.closest('[data-series]')?.getAttribute('data-series');
    assert.equal(series, note.version.split('.').slice(0, 2).join('.'), path);
    assert.equal(section.id, 'v' + note.version);
    assert.equal(section.querySelector('h2 a')?.getAttribute('href'), path);
    const detail = pages.get(path);
    const locale = prefix ? 'zh' : 'en';
    const title = noteTitle(note, locale);
    assert.equal(section.querySelector('h2 a')?.textContent.trim(), title, path);
    assert.equal(detail?.querySelector('article h1')?.textContent.trim(), title, path);
    assert(detail.querySelector('article a[href="' + prefix + '/download#history"]'), path);
    const tag = 'https://github.com/Aides-Project/aides-app/releases/tag/' + note.tag;
    const release = releases.find((r) => r.version === note.version);
    if (note.url !== undefined) assert.equal(note.url, tag, path);
    if (release && release.version !== latest)
      assert(detail.querySelector('article a[href="' + release.downloadURL + '"]'), path);
    for (const scope of [section, detail.querySelector('article')]) {
      assert.equal(scope.querySelector('time')?.getAttribute('datetime'), note.publishedAt, path);
      assert.deepEqual(
        [...scope.querySelectorAll('a[href*="/releases/tag/"]')].map((a) => a.getAttribute('href')),
        note.url || !release ? [tag] : [],
        path,
      );
      assert.equal(scope.querySelector('.original')?.textContent.trim(), note.original || undefined, path);
      if (!note.original) {
        const groups = [...scope.querySelectorAll('.changes')].map((group) => ({
          title: group.querySelector('h3')?.textContent.trim(),
          lines: [...group.querySelectorAll('li')].map((line) => line.textContent.trim()),
        }));
        assert.deepEqual(groups, noteSections(note, locale), path);
        assert(
          !groups.some(({ title }) =>
            /^(?:upgrade|update|before you update|升级须知|升级说明)$/i.test(title),
          ),
          path,
        );
      }
    }
  }
  if (draft) {
    const path = prefix + '/changelog/' + draft.version;
    const page = pages.get(path);
    assert(page?.title.includes(draft.version), path);
    assert(page.querySelector('meta[name="robots"][content="noindex"]'), path);
    assert(page.querySelector('main[data-pagefind-ignore="all"] [data-upcoming]'), path);
    assert(!page.querySelector('article time, article [data-download], article a[href*="/releases/"]'), path);
    assert(!timeline.querySelector('a[href="' + path + '"]'), path);
    const sections = noteSections(draft, prefix ? 'zh' : 'en');
    assert.deepEqual(
      [...page.querySelectorAll('.changes li')].map((el) => el.textContent.trim()),
      sections.flatMap((group) => group.lines),
      path,
    );
  }
  const home = pages.get(prefix + '/');
  assert.equal(home.querySelectorAll('main a[data-download]').length, 2);
  const lang = prefix ? '-zh' : '';
  assert.equal(home.querySelector('.hero img').getAttribute('src'), '/screenshots/chat' + lang + '.webp');
  const photos = [...home.querySelectorAll('a.shot img')];
  assert.deepEqual(
    photos.map((image) => image.getAttribute('src')),
    ['chat', 'library', 'finance', 'calendar', 'github', 'workspace', 'models', 'permissions'].map(
      (name) => '/screenshots/' + name + lang + '.webp',
    ),
  );
  assert(!pages.has(prefix + '/marketplace/terminal'));
  assert(!home.querySelector('a[href$="/comp-terminal"], a[href$="/marketplace/terminal"]'));
  for (const image of photos) {
    const path = image.getAttribute('src');
    assert(path.endsWith(lang + '.webp') && local(path), path);
    for (const width of [640, 1160]) assert(local(path.replace('.webp', '-' + width + '.webp')), path);
  }
  const help = pages.get(prefix + '/download');
  const history = [...help.querySelectorAll('article .list-row[data-version]')];
  assert.deepEqual(
    history.map((a) => a.getAttribute('href')),
    chronological.filter((n) => n.version !== latest).map((n) => prefix + '/changelog/' + n.version),
  );
  assert.equal(help.querySelector('article a[data-download]').getAttribute('href'), github);
  assert.equal(help.querySelector('article button[data-copy]').getAttribute('data-copy'), github);
}
assert(get('llms.txt').includes(github));
for (const [, path] of get('llms.txt').matchAll(/\(https:\/\/aides\.dev(\/[^)]+)\)/g))
  assert(local(path), path);
const schemaCount = verifySchemas(readdirSync('dist/schemas/v1'), (name) => get('schemas/v1/' + name));
const { commit } = JSON.parse(input('src/data/specifications.json'));
assert.match(commit, /^[a-f0-9]{40}$/);
const upstream = 'https://github.com/Aides-Project/components/blob/' + commit + '/';
for (const name of ['manifest', 'permissions']) {
  const doc = get('developers/components/' + name + '.md');
  assert(doc.includes(upstream + 'specifications/v1/README.md'), 'Wrong specification revision in ' + name);
  assert.equal(doc.includes(upstream + 'schemas/v1/host.json'), local('/schemas/v1/host.json'));
}
if (local('/schemas/v1/host.json')) {
  assert(get('llms.txt').includes(origin + '/schemas/v1/host.json'));
  for (const prefix of ['', '/zh']) {
    const path = prefix + '/developers/reference';
    assert(pages.get(path)?.querySelector('main a[href="/schemas/v1/host.json"]'), path);
  }
}
const langs = JSON.parse(get('pagefind/pagefind-entry.json')).languages;
assert(langs.en && langs['zh-hans']);
assert(get('_headers').includes("frame-ancestors 'none'"));
checkAssetHeaders(get('_headers'));
console.log(
  pages.size +
    ' pages in two languages, ' +
    files.length +
    ' public files, ' +
    schemaCount +
    ' referenced schemas verified',
);

const retired = /(?:marketplace\/terminal|comp-terminal|aides:\/\/install\/terminal)\b/i;
assert(!files.some((file) => /^screenshots\/terminal(?:-|\.)/.test(file)));
for (const [path, doc] of pages) {
  for (const link of doc.querySelectorAll('a[href]')) {
    assert(!retired.test(link.getAttribute('href')), 'Retired component link on ' + path);
  }
}
const indexed = new Set();
for (const file of files.filter((file) => file.endsWith('.pf_fragment'))) {
  const content = gunzipSync(readFileSync('dist/' + file), { maxOutputLength: 1024 * 1024 }).toString('utf8');
  assert(!prohibited.test(content) && !unpublished.test(content), 'Unexpected private content in ' + file);
  assert(!retired.test(content), 'Retired component in ' + file);
  const fragment = JSON.parse(content.slice(content.indexOf('{')));
  const path = fragment.url.replace(/\.html$/, '').replace(/^\/zh$/, '/zh/');
  assert(pages.has(path) && !skipPage(path), 'Unexpected indexed page ' + fragment.url);
  assert(fragment.content && fragment.meta.title, 'Incomplete search record ' + path);
  if (/^\/(?:zh\/)?marketplace\/[^/]+$/.test(path)) {
    const headings = [...pages.get(path).querySelectorAll('#readme h3, #changelog h3')];
    assert.deepEqual(
      fragment.anchors.filter((anchor) => anchor.element === 'h3').map((anchor) => anchor.id),
      headings.map((heading) => heading.id),
      'Marketplace search anchors differ for ' + path,
    );
  }
  indexed.add(path);
}
assert.deepEqual(indexed, new Set([...pages.keys()].filter((path) => !skipPage(path))));
console.log(indexed.size + ' public search records inspected');
