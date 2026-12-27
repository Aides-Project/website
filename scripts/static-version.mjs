import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkPublication } from './check-publication.mjs';

const root = '.cloudflare/output/v1/workers/default/';
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const marker = (record) => 'aides.dev publication ' + record.digest;
const service = 'scripts/aides-website/';
const restored = '6decab57-1309-4da4-a043-8017879e8ae7';
const maintenance = '0ea8e2ce-e0c9-42fd-b5ab-fe7071dee07b';

// The last uploaded version may differ from the active version after a rollback.
// Accept only the exact verified restoration or our own prior static publication.
export function checkHistory({ live, latest, bindings }, previous, event) {
  assert.equal(bindings.length, 0);
  assert.equal(live.versions.length, 1);
  assert.equal(live.versions[0].percentage, 100);
  if (live.id === restored) {
    assert.equal(event, 'workflow_dispatch');
    assert.equal(previous.digest, '886db6d648a9eecfd8e3a4af1d87844c0c192d114adada3a4d6340aac9170f34');
    assert.equal(live.versions[0].version_id, '3a377bea-cd79-4a36-96ab-d5edcb45a9f1');
    assert.equal(latest.id, maintenance);
  } else {
    assert.equal(latest.id, live.versions[0].version_id);
    assert.equal(latest.annotations?.['workers/message'], marker(previous));
    assert.equal(live.annotations?.['workers/message'], marker(previous));
  }
}

const mime = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  json: 'application/json',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  png: 'image/png',
  ico: 'image/x-icon',
  xml: 'application/xml',
  pagefind: 'application/octet-stream',
  pf_meta: 'application/octet-stream',
  pf_index: 'application/octet-stream',
  pf_fragment: 'application/octet-stream',
};

export function assetType(name) {
  const extension = extname(name).slice(1);
  assert(!name.startsWith('.') && Object.hasOwn(mime, extension), name);
  return mime[extension];
}

export function bundle(folder) {
  const manifest = {},
    files = new Map();
  for (const name of readdirSync(folder, { recursive: true })) {
    const file = folder + '/' + name;
    const stat = lstatSync(file);
    if (stat.isDirectory() || name === '_headers') continue;
    assert(stat.isFile(), name);
    const type = assetType(name);
    const data = readFileSync(file);
    const hash = sha(Buffer.concat([Buffer.from(type + '\n'), data])).slice(0, 32);
    files.set(hash, { data, type });
    manifest['/' + name] = { hash, size: data.length };
  }
  assert(manifest['/publication.json'] && manifest['/zh/index.html'] && manifest['/index.html']);
  return { manifest, files };
}

// Stage an immutable asset version. This never PUTs a script, rewrites
// account settings, creates routes, or alters a binding.
export async function publishStatic(account, token, expectedDigest) {
  const env = process.env;
  assert.equal(env.GITHUB_REPOSITORY_ID, '1500348409');
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.GITHUB_REF_PROTECTED, 'true');
  const cfg = json(root + 'worker.config.json');
  assert.deepEqual(cfg, {
    name: 'aides-website',
    compatibilityDate: '2026-12-01',
    assets: { htmlHandling: 'auto-trailing-slash', notFoundHandling: '404-page' },
    workersDev: false,
    previewUrls: false,
  });
  const previous = json('.previous.json'),
    next = checkPublication(root + 'assets');
  assert.equal(next.digest, expectedDigest, 'Staged publication differs');
  const { digest, ...content } = previous;
  assert.equal(digest, sha(JSON.stringify(content)));
  if (next.digest === digest) {
    console.log('Publication is unchanged');
    return;
  }
  async function request(path, body, auth = token) {
    const headers = { Authorization: 'Bearer ' + auth };
    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + '/workers/' + path, {
      method: body ? 'POST' : 'GET',
      body,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
    });
    const response = await r.json();
    if (!r.ok || !response.success)
      throw Error(path + ' failed: ' + r.status + ' ' + response.errors?.map((e) => e.code));
    return response.result;
  }
  async function state() {
    const [history, versions, settings] = await Promise.all(
      ['deployments', 'versions', 'settings'].map((k) => request(service + k)),
    );
    return { live: history.deployments[0], latest: versions.items[0], bindings: settings.bindings };
  }
  const before = await state();
  checkHistory(before, previous, env.GITHUB_EVENT_NAME);
  const { manifest, files } = bundle(root + 'assets');
  const session = await request(service + 'assets-upload-session', { manifest });
  assert(session.jwt);
  let completion = session.buckets.length ? null : session.jwt;
  for (const bucket of session.buckets) {
    const body = new FormData();
    for (const hash of bucket) {
      const { data, type } = files.get(hash);
      body.append(hash, new Blob([data.toString('base64')], { type }), hash);
    }
    const receipt = await request('assets/upload?base64=true', body, session.jwt);
    if (receipt?.jwt) completion = receipt.jwt;
  }
  assert(completion);
  const beforeStage = await state();
  checkHistory(beforeStage, previous, env.GITHUB_EVENT_NAME);
  assert.equal(beforeStage.live.id, before.live.id);
  const annotations = { 'workers/message': marker(next) };
  const form = new FormData();
  form.set(
    'metadata',
    JSON.stringify({
      annotations,
      compatibility_date: cfg.compatibilityDate,
      assets: {
        jwt: completion,
        config: {
          html_handling: cfg.assets.htmlHandling,
          not_found_handling: cfg.assets.notFoundHandling,
          _headers: readFileSync(root + 'assets/_headers', 'utf8'),
        },
      },
    }),
  );
  const version = await request(service + 'versions', form);
  assert.match(version.id, /^[a-f0-9-]{36}$/);
  console.log('Staged', version.id);
  const main = execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { encoding: 'utf8' }).split(
    '\t',
  )[0];
  assert.equal(main, env.GITHUB_SHA);
  const current = await state();
  assert.equal(current.live.id, before.live.id);
  assert.equal(current.bindings.length, 0);
  assert.equal(current.latest.id, version.id);
  assert.equal(current.latest.annotations?.['workers/message'], marker(next));
  const deployed = await request(service + 'deployments', {
    strategy: 'percentage',
    versions: [{ version_id: version.id, percentage: 100 }],
    annotations,
  });
  console.log('Deployment', deployed.id);
}
