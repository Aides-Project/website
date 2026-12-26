import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { assetHeaders, immutable, revalidate } from './asset-headers.mjs';
import { checkAsset404 } from './check-asset-404.mjs';
import rule from './asset-404-rule.json' with { type: 'json' };

const paths = [
  '/component-center/v1/assets/',
  '/component-center/v1/details/',
  '/component-artwork/v1/assets/',
  '/icon-previews/',
];

test('zone proposal is disabled and limited to 404s on four public path prefixes', () => {
  const match = paths.map((prefix) => 'starts_with(http.request.uri.path, "' + prefix + '")').join(' or ');
  assert.deepEqual(rule, {
    description: 'Revalidate missing Aides marketplace assets',
    enabled: false,
    action: 'rewrite',
    expression: '(http.host eq "aides.dev" and http.response.code eq 404 and (' + match + '))',
    action_parameters: { headers: { 'cache-control': { operation: 'set', value: revalidate } } },
  });
});

test('raw static misses fail the probe. Model the proposed response override separately', async (t) => {
  const root = mkdtempSync(resolve(tmpdir(), 'asset-404-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(resolve(root, 'dist'));
  execFileSync(process.execPath, [resolve('scripts/headers.mjs')], { cwd: root });
  const raw = assetHeaders(readFileSync(resolve(root, 'dist/_headers'), 'utf8'));
  const model =
    (enabled, status = 404) =>
    async (url, options) => {
      const { origin, pathname } = new URL(url);
      assert.equal(origin, 'https://aides.dev');
      assert.equal(options.redirect, 'error');
      assert.equal(options.credentials, 'omit');
      const headers = raw(pathname);
      assert.equal(headers.get('cache-control'), immutable);
      if (enabled && status === 404 && paths.some((prefix) => pathname.startsWith(prefix))) {
        headers.set('cache-control', rule.action_parameters.headers['cache-control'].value);
      }
      return new Response(null, { status, headers });
    };
  const rows = [];
  await assert.rejects(
    checkAsset404(model(false), (row) => rows.push(row)),
    /Unexpected Cache-Control/,
  );
  assert.equal(rows.length, 4);
  for (const [index, ext] of ['png', 'json', 'webp', 'webp'].entries()) {
    const path = paths[index] + '0'.repeat(64) + '.' + ext;
    assert.deepEqual(rows[index], { path, status: 404, cache: immutable });
  }
  await checkAsset404(model(true));
  for (const status of [200, 206, 304]) {
    const path = rows[0].path;
    const response = await model(true, status)('https://aides.dev' + path, {
      redirect: 'error',
      credentials: 'omit',
    });
    assert.deepEqual([...response.headers], [...raw(path)]);
  }
  for (const row of rows) {
    const before = raw(row.path);
    const response = await model(true)('https://aides.dev' + row.path, {
      redirect: 'error',
      credentials: 'omit',
    });
    before.set('cache-control', revalidate);
    assert.deepEqual([...response.headers], [...before]);
  }
});

test('reject soft misses, redirects, errors, absent and conflicting cache directives', async () => {
  for (const status of [200, 301, 304, 500]) {
    await assert.rejects(
      checkAsset404(async () => new Response(null, { status })),
      /Expected HTTP 404/,
    );
  }
  for (const cache of ['', immutable, revalidate + ', immutable', revalidate + ', max-age=45']) {
    const headers = cache ? { 'cache-control': cache } : {};
    await assert.rejects(
      checkAsset404(async () => new Response(null, { status: 404, headers })),
      /Unexpected Cache-Control/,
    );
  }
});
