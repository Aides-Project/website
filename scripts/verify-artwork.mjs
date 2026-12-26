import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { immutable, revalidate } from './asset-headers.mjs';
import { checkPublication } from './check-publication.mjs';
import { get } from './sync-content.mjs';

export function checkResponse(response, path, type, cache) {
  assert.equal(response.status, 200, path);
  assert.equal(response.headers.get('content-type')?.split(';')[0].trim().toLowerCase(), type, path);
  const directives = (value) =>
    value
      ?.toLowerCase()
      .split(/\s*,\s*/)
      .sort();
  assert.deepEqual(
    directives(response.headers.get('cache-control')),
    directives(cache),
    'Cache-Control ' + path,
  );
  return response;
}

// Called after checkPublication. Construct every request from fixed names and
// verified local hashes only. Never follow links or redirects from a live page.
export async function verifyArtwork(folder, request, { full = true } = {}) {
  const origin = 'https://aides.dev';
  const local = (path) => readFileSync(folder + path);
  const record = JSON.parse(local('/publication.json'));
  async function missing(path) {
    const response = await request(origin + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      credentials: 'omit',
    });
    await response.body?.cancel();
    assert.equal(response.status, 404, 'Expected 404 for ' + path);
  }
  async function compare(path, type, cache) {
    const bytes = await get(origin + path, 3 * 1024 * 1024, async (url, init) => {
      const response = await request(url, { ...init, signal: AbortSignal.timeout(20000) });
      return checkResponse(response, path, type, cache);
    });
    assert(bytes.equals(local(path)), 'Live bytes differ for ' + path);
  }

  const center = '/component-center/v1/';
  const artwork = '/component-artwork/v1/';
  for (const prefix of ['', '/zh']) await missing(prefix + '/marketplace/__missing__');
  await missing(artwork + 'assets/' + '0'.repeat(64) + '.webp');
  if (record.artwork) await compare(artwork + 'index.json', 'application/json', revalidate);
  else await missing(artwork + 'index.json');
  if (!record.center) return 0;
  for (const locale of ['en', 'zh'])
    await compare(center + locale + '/index.json', 'application/json', revalidate);

  // All delivered images on a new deployment. Keep unchanged scheduled
  // checks lightweight by sampling one file of each format.
  let count = 0;
  for (const [root, format] of [
    [center, 'png'],
    [artwork, 'webp'],
  ]) {
    if (root === artwork && !record.artwork) continue;
    const prefix = root + 'assets/';
    const names = existsSync(folder + prefix) ? readdirSync(folder + prefix) : [];
    const paths = full ? names : names.slice(0, 1);
    for (let i = 0; i < paths.length; i += 6) {
      await Promise.all(
        paths.slice(i, i + 6).map((name) => {
          assert(/^[a-f0-9]{64}\.(?:png|webp)$/.test(name) && name.endsWith('.' + format));
          return compare(prefix + name, 'image/' + format, immutable);
        }),
      );
    }
    count += paths.length;
  }
  return count;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  checkPublication('public');
  const count = await verifyArtwork('public', fetch, { full: process.env.PUBLICATION_CHANGED !== 'false' });
  console.log('Verified published image indexes, missing routes and', count, 'images');
}
