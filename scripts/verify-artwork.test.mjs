import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { immutable, revalidate } from './asset-headers.mjs';
import { checkWorker } from './check-worker.mjs';
import { bundle } from './static-version.mjs';
import { verifyArtwork } from './verify-artwork.mjs';

const vectors = JSON.parse(readFileSync('tests/artwork-vectors.json'));
const center = '/component-center/v1/';
const artwork = '/component-artwork/v1/';
const manifest = artwork + 'index.json';

function fixture(t, pngOnly = false) {
  const root = mkdtempSync(join(tmpdir(), 'artwork-readback-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, 'dist');
  const files = new Map();
  const save = (path, bytes) => {
    files.set(path, bytes);
    mkdirSync(dirname(folder + path), { recursive: true });
    writeFileSync(folder + path, bytes);
  };
  const { entries, center: hashes } = JSON.parse(vectors.valid);
  for (const locale of ['en', 'zh']) save(center + locale + '/index.json', vectors.center[locale]);
  for (const { png, sha256 } of entries) {
    save(center + 'assets/' + png + '.png', Buffer.from(vectors.files[png], 'base64'));
    if (!pngOnly) save(artwork + 'assets/' + sha256 + '.webp', Buffer.from(vectors.files[sha256], 'base64'));
  }
  if (!pngOnly) save(manifest, vectors.valid);
  save('/publication.json', JSON.stringify({ center: hashes, artwork: !pngOnly || undefined }));
  const request = async (url, init) => {
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    const { origin, pathname } = new URL(url);
    assert.equal(origin, 'https://aides.dev');
    if (!files.has(pathname)) return new Response('', { status: 404 });
    const json = pathname.endsWith('.json');
    return new Response(files.get(pathname), {
      headers: {
        'Content-Type': json ? 'application/json; charset=utf-8' : 'image/' + pathname.split('.').pop(),
        'Cache-Control': json ? revalidate : immutable,
      },
    });
  };
  return { root, folder, files, request };
}

test('published indexes and all PNGs are verified even after rolling back WebP', async (t) => {
  const modern = fixture(t);
  const legacy = fixture(t, true);
  assert.equal(await verifyArtwork(modern.folder, modern.request), 4);
  assert.equal(await verifyArtwork(modern.folder, modern.request, { full: false }), 2);
  assert.equal(await verifyArtwork(legacy.folder, legacy.request), 2);
  await assert.rejects(verifyArtwork(legacy.folder, modern.request), /Expected 404/);
  await assert.rejects(verifyArtwork(modern.folder, legacy.request), /index.json/);
});

test('reject HTML fallbacks, transformed bytes, incorrect cache headers and missing assets', async (t) => {
  const { folder, request, files } = fixture(t);
  for (const [suffix, key, value] of [
    ['/marketplace/__missing__'],
    [manifest, 'cache-control', immutable],
    ['.webp', 'content-type', 'text/html'],
    ['.png', 'cache-control', immutable + ', max-age=0'],
    ['/en/index.json', 'cache-control', 'no-store'],
  ]) {
    await assert.rejects(
      verifyArtwork(folder, async (...args) => {
        const response = await request(...args);
        if (args[0].endsWith(suffix)) {
          if (!key) return new Response('soft 404');
          response.headers.set(key, value);
        }
        return response;
      }),
    );
  }
  const path = [...files.keys()].find((key) => key.endsWith('.webp'));
  files.set(path, 'other bytes');
  await assert.rejects(verifyArtwork(folder, request), /Live bytes differ/);
  files.delete(path);
  await assert.rejects(verifyArtwork(folder, request), /webp/);
});

test('dry-run output must retain validated bytes and cache rules before activation', (t) => {
  const { folder, root, files } = fixture(t);
  execFileSync(process.execPath, [resolve('scripts/headers.mjs')], { cwd: root });
  const assets = join(root, 'assets');
  cpSync(folder, assets, { recursive: true });
  checkWorker(folder, assets, true);
  const path = [...files.keys()].find((key) => key.endsWith('.webp'));
  writeFileSync(assets + path, 'substituted');
  assert.throws(() => checkWorker(folder, assets, true), /Worker changed/);
  rmSync(assets + path);
  assert.throws(() => checkWorker(folder, assets, true), /file list differs/);
  writeFileSync(assets + path, files.get(path));
  writeFileSync(assets + '/_headers', '/*\n  Cache-Control: no-store\n');
  assert.throws(() => checkWorker(folder, assets, true), /marketplace/);
});

test('Worker preview and production agree on tab icons and reject unknown file types', (t) => {
  const { folder, root } = fixture(t);
  execFileSync(process.execPath, [resolve('scripts/headers.mjs')], { cwd: root });
  mkdirSync(folder + '/zh');
  mkdirSync(folder + '/brand');
  writeFileSync(folder + '/index.html', 'Home');
  writeFileSync(folder + '/zh/index.html', '首页');
  writeFileSync(folder + '/favicon.ico', 'ICO bytes');
  writeFileSync(folder + '/brand/favicon-dark-v2.png', 'PNG bytes');
  const assets = join(root, 'assets');
  cpSync(folder, assets, { recursive: true });
  checkWorker(folder, assets, true);
  const { manifest, files } = bundle(assets);
  assert.equal(files.get(manifest['/favicon.ico'].hash).type, 'image/x-icon');
  assert.equal(files.get(manifest['/brand/favicon-dark-v2.png'].hash).type, 'image/png');
  for (const dir of [folder, assets]) writeFileSync(dir + '/asset.unknown', 'unexpected');
  assert.throws(() => checkWorker(folder, assets, true), /asset\.unknown/);
  assert.throws(() => bundle(assets), /asset\.unknown/);
});
