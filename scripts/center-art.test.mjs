import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { buildCenterArt, renderCenterArt } from './center-art.mjs';
import lock from './center-art-lock.json' with { type: 'json' };
import { ownerID, idPattern } from './upstream/registry.mts';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const icon = (body) =>
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">' + body + '</svg>',
  );
const raster = (width, height, channels) =>
  sharp({ create: { width, height, channels, background: { r: 70, g: 120, b: 211, alpha: 0.5 } } })
    .png()
    .toBuffer();
const names = {
  color: 'icon-color.svg',
  mono: 'icon-mono.svg',
  illustration: 'illustration.png',
  banner: 'banner.png',
};
const entry = {
  id: 'art-test',
  repositoryID: 1,
  repository: 'Aides-Project/comp-art-test',
  ownerID,
  commit: '0'.repeat(40),
};
const repo = {
  id: entry.repositoryID,
  name: 'comp-art-test',
  full_name: entry.repository,
  owner: { id: ownerID, login: 'Aides-Project' },
  private: false,
};

// Use synthetic bytes and a process-local pin. No network, real source files,
// mutable release tags or sibling checkouts are needed by these tests.
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'center-art-'));
  const out = join(root, 'public');
  const files = {
    color: icon('<circle cx="48" cy="48" r="27" fill="#fefefe"/>'),
    mono: icon('<path d="M5 5L55 55" stroke="#000000" stroke-width="3"/>'),
    illustration: await raster(1024, 1024, 4),
    banner: await raster(1792, 512, 3),
  };
  const pin = {
    id: entry.id,
    repositoryID: entry.repositoryID,
    commit: 'a'.repeat(64),
    sha256: Object.fromEntries(Object.entries(files).map(([kind, file]) => [kind, sha(file)])),
  };
  lock.components.push(pin);
  t.after(async () => {
    assert.equal(lock.components.pop(), pin);
    await rm(root, { recursive: true, force: true });
  });
  const requests = [],
    warnings = [];
  const cacheDir = join(root, 'cache');
  const options = {
    repositories: [repo],
    cacheDir,
    onWarning: (s) => warnings.push(s),
    fetch: async (url, init) => {
      requests.push({ url, init });
      const kind = Object.keys(names).find((key) => url.endsWith('/' + names[key]));
      return new Response(files[kind], {
        headers: { 'content-type': url.endsWith('.svg') ? 'image/svg+xml; charset=utf-8' : 'image/png' },
      });
    },
  };
  return { files, pin, out, requests, warnings, options };
}

test('reviewed artwork pins are unique, immutable and independent of signed membership', async () => {
  assert.equal(lock.ownerID, ownerID);
  const ids = new Set(),
    repos = new Set();
  for (const p of lock.components) {
    assert.deepEqual(Object.keys(p).sort(), ['commit', 'id', 'repositoryID', 'sha256']);
    assert.match(p.id, idPattern);
    assert(!ids.has(p.id) && !repos.has(p.repositoryID));
    ids.add(p.id);
    repos.add(p.repositoryID);
    assert(Number.isSafeInteger(p.repositoryID) && p.repositoryID > 0);
    assert.match(p.commit, /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
    assert.deepEqual(Object.keys(p.sha256).sort(), Object.keys(names).sort());
    for (const hash of Object.values(p.sha256)) assert.match(hash, /^[a-f0-9]{64}$/);
  }
  assert.equal((await buildCenterArt([], null)).size, 0);
});

test('only matching signed entries read fixed paths and generate addressable PNGs', async (t) => {
  const { out, requests, warnings, options, pin } = await fixture(t);
  const result = await buildCenterArt([entry], out, options);
  assert.deepEqual(warnings, []);
  assert.deepEqual([...result.keys()], [entry.id]);
  assert.deepEqual(
    requests.map(({ url }) => url).sort(),
    Object.values(names)
      .map(
        (file) =>
          'https://raw.githubusercontent.com/' + entry.repository + '/' + pin.commit + '/artwork/' + file,
      )
      .sort(),
  );
  for (const { init } of requests) {
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert(!init.headers);
    assert(init.signal instanceof AbortSignal);
  }
  const dimensions = { color: [72, 72], mono: [24, 24], illustration: [128, 128], banner: [896, 256] };
  for (const [kind, variants] of Object.entries(result.get(entry.id))) {
    assert.deepEqual(
      variants.map((v) => v.scale),
      [1, 2],
    );
    for (const v of variants) {
      const bytes = await readFile(join(out, v.path));
      const image = sharp(bytes);
      const meta = await image.metadata();
      assert.equal(meta.format, 'png');
      assert.equal(meta.hasAlpha, kind !== 'banner');
      assert.deepEqual(
        [v.width, v.height],
        dimensions[kind].map((value) => value * v.scale),
      );
      assert.deepEqual([meta.width, meta.height], [v.width, v.height]);
      assert.equal(v.bytes, bytes.length);
      assert.equal(v.sha256, sha(bytes));
      assert.equal(v.path, '/component-center/v1/assets/' + sha(bytes) + '.png');
      if (kind === 'mono') {
        const { channels } = await image.stats();
        assert(channels.slice(0, 3).every((channel) => channel.max === 0));
        assert(channels[3].min === 0 && channels[3].max > 0);
      }
    }
  }
  assert.equal((await readdir(join(out, 'component-center/v1/assets'))).length, 8);
  const cached = await buildCenterArt([{ ...entry, commit: 'b'.repeat(40) }], out, {
    ...options,
    repositories: undefined,
  });
  assert.deepEqual(cached, result);
  assert.equal(requests.length, 4);
  await writeFile(join(options.cacheDir, pin.sha256.color), 'tampered');
  assert.deepEqual(await buildCenterArt([entry], out, options), result);
  assert.equal(requests.length, 5);
  assert(requests.at(-1).url.endsWith(names.color));
});

test('neither an identity mismatch nor a moved or missing repository can reuse a valid pin', async (t) => {
  const { out, options, requests, pin, files } = await fixture(t);
  for (const patch of [
    { id: 'different' },
    { repositoryID: 2 },
    { ownerID: 1 },
    { repository: 'Other/comp-art-test' },
  ]) {
    assert.equal((await buildCenterArt([{ ...entry, ...patch }], out, options)).size, 0);
  }
  await mkdir(options.cacheDir);
  await writeFile(join(options.cacheDir, pin.sha256.color), files.color);
  for (const repositories of [
    [],
    [repo, repo],
    ...[
      { id: 2 },
      { owner: { id: 1 } },
      { name: 'moved' },
      { private: true },
      { fork: true },
      { archived: true },
      { disabled: true },
    ].map((p) => [{ ...repo, ...p }]),
  ]) {
    assert.equal((await buildCenterArt([entry], out, { ...options, repositories })).size, 0);
  }
  pin.commit = 'main';
  assert.equal((await buildCenterArt([entry], out, options)).size, 0);
  assert.equal(requests.length, 0);
});

test('a changed artwork input affects only its derivatives, while transport errors fail per file', async (t) => {
  const { out, options, files, requests, warnings, pin } = await fixture(t);
  const original = (await buildCenterArt([entry], out, options)).get(entry.id);
  pin.commit = 'c'.repeat(40);
  files.mono = icon('<circle cx="48" cy="48" r="27" fill="#000000"/>');
  pin.sha256.mono = sha(files.mono);
  const next = (await buildCenterArt([entry], out, options)).get(entry.id);
  assert.notDeepEqual(next.mono, original.mono);
  assert.deepEqual({ ...next, mono: original.mono }, original);
  assert.equal(requests.length, 5);
  assert(!warnings.length);
  await rm(join(options.cacheDir, pin.sha256.mono));
  for (const response of [
    new Response(files.mono, { headers: { 'content-type': 'text/html' } }),
    new Response(null, { status: 302, headers: { location: 'https://example.org' } }),
    new Response(files.mono, { headers: { 'content-type': 'image/svg+xml', 'content-length': '999999' } }),
    new Response(Buffer.alloc(16385), { headers: { 'content-type': 'image/svg+xml' } }),
    new Response(files.color, { headers: { 'content-type': 'image/svg+xml' } }),
  ]) {
    const result = await buildCenterArt([entry], out, { ...options, fetch: async () => response });
    assert.deepEqual(result.get(entry.id), { ...next, mono: [] });
    assert.equal(warnings.length, 1);
    assert.match(warnings.pop(), /^art-test: unavailable mono artwork \(source: /);
  }
});

test('rejects active content, CSS, external references, invalid geometry and oversized SVG', async () => {
  for (const content of [
    '<style/>',
    '<script>alert(1)</script>',
    '<image href="file:///tmp/a"/>',
    '<g onclick="launch()"/>',
    '<path style="color: red"/>',
    '<path fill="url(https://example.org)"/>',
    '<path fill="&#x61;"/>',
    '<g><svg/></g>',
    '<circle r="4000"/>',
    '<rect width="1" width="1"/>',
    '<path stroke="#FF3300"/>',
    ' '.repeat(16385),
  ]) {
    await assert.rejects(renderCenterArt('mono', icon(content)));
  }
  await assert.rejects(renderCenterArt('color', Buffer.from('<!DOCTYPE svg>' + icon('<path/>'))));
});

test('rejects oversized pixels, wrong channels, incomplete, animated or trailing raster data', async () => {
  const png = await raster(1024, 1024, 4);
  const animated = Buffer.from(png);
  animated.write('acTL', 37);
  for (const bytes of [
    await raster(1025, 1024, 4),
    await raster(1024, 1024, 3),
    icon('<path/>'),
    animated,
    png.subarray(0, png.length - 12),
    Buffer.concat([png, Buffer.from('<html/>')]),
    Buffer.alloc(2097153),
  ]) {
    await assert.rejects(renderCenterArt('illustration', bytes));
  }
});

test('transient source failures recover within the budget and permanent failures stay isolated', async (t) => {
  const { out, options, warnings } = await fixture(t);
  const calls = { color: 0, mono: 0, banner: 0, illustration: 0 };
  const result = await buildCenterArt([entry], out, {
    ...options,
    fetch: async (url, init) => {
      const kind = Object.keys(names).find((k) => url.endsWith('/' + names[k]));
      const n = ++calls[kind];
      if (kind === 'mono') return new Response(null, { status: 404 });
      if (kind === 'banner') return new Response(null, { status: 503 });
      if (kind === 'color' && n === 1) throw Error('sensitive details');
      if (kind === 'illustration' && n === 1)
        return new Response(null, { status: 429, headers: { 'retry-after': '0' } });
      return options.fetch(url, init);
    },
  });
  assert.deepEqual(calls, { color: 2, mono: 1, banner: 3, illustration: 2 });
  assert.deepEqual(warnings.sort(), [
    'art-test: unavailable banner artwork (source: HTTP 503 after 3 attempts)',
    'art-test: unavailable mono artwork (source: HTTP 404)',
  ]);
  assert.equal(result.get(entry.id).color.length, 2);
  assert.equal(result.get(entry.id).illustration.length, 2);
});
