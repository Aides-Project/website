import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { reviewedClient } from './github-client.mjs';
import { checkPublication } from './check-publication.mjs';
import { publishStatic } from './static-version.mjs';

const commit = 'a'.repeat(40);
const sha = (value) => createHash('sha256').update(value).digest('hex');
const snapshot = { notes: [{ version: '1.0.0' }], presentation: { example: { history: [] } }, entries: [] };
const bytes = JSON.stringify(snapshot) + '\n';

function save(folder, patch = {}) {
  const fields = {
    commit,
    notes: sha(JSON.stringify(snapshot.notes)),
    presentation: sha(JSON.stringify(snapshot.presentation)),
    content: sha(bytes),
    ...patch,
  };
  const record = { ...fields, digest: sha(JSON.stringify(fields)) };
  writeFileSync(join(folder, 'publication.json'), JSON.stringify(record));
  writeFileSync(join(folder, 'publication-content.json'), bytes);
  return record;
}

test('public history snapshot, normalized presentation and source commit must match the publication', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'aides-publication-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const original = save(folder);
  assert.deepEqual(checkPublication(folder, commit), original);
  assert.throws(() => checkPublication(folder, 'b'.repeat(40)), /commit/);
  writeFileSync(join(folder, 'publication-content.json'), bytes.trim());
  assert.throws(() => checkPublication(folder, commit), /snapshot/);
  for (const field of ['notes', 'presentation', 'content']) {
    save(folder, { [field]: sha('changed') });
    assert.throws(() => checkPublication(folder, commit), /differs/);
  }
  writeFileSync(join(folder, 'publication.json'), JSON.stringify({ ...original, notes: sha('changed') }));
  assert.throws(() => checkPublication(folder, commit), /digest/);
});

test('GitHub client evidence is exclusive to the reviewed build on v2', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'aides-client-proof-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const fields = { registryV2: { schemaVersion: 2 }, githubClient: reviewedClient };
  const original = save(folder, fields);
  assert.deepEqual(checkPublication(folder, commit), original);
  for (const patch of [
    { software: {} },
    { registryV2: undefined },
    { githubClient: { ...reviewedClient, build: 18 } },
  ]) {
    save(folder, { ...fields, ...patch });
    assert.throws(() => checkPublication(folder, commit), /GitHub client/);
  }
});

test('unchanged or substituted staged publication never reaches the deployment API', async (t) => {
  const cwd = process.cwd(),
    env = process.env;
  const folder = mkdtempSync(join(tmpdir(), 'aides-stage-'));
  process.chdir(folder);
  process.env = {
    ...env,
    GITHUB_REPOSITORY_ID: '1500348409',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_REF_PROTECTED: 'true',
    GITHUB_SHA: commit,
  };
  t.after(() => {
    process.env = env;
    process.chdir(cwd);
    rmSync(folder, { recursive: true, force: true });
  });
  const contact = t.mock.method(globalThis, 'fetch', () => {
    throw Error('Unexpected API request');
  });
  const root = '.cloudflare/output/v1/workers/default';
  mkdirSync(root + '/assets', { recursive: true });
  writeFileSync(
    root + '/worker.config.json',
    JSON.stringify({
      name: 'aides-website',
      compatibilityDate: '2026-12-01',
      assets: { htmlHandling: 'auto-trailing-slash', notFoundHandling: '404-page' },
      workersDev: false,
      previewUrls: false,
    }),
  );
  const record = save(root + '/assets');
  writeFileSync('.previous.json', JSON.stringify(record));
  const run = () => publishStatic('fixture', 'fixture', record.digest);
  await run();
  save(root + '/assets', { specifications: 'b'.repeat(40) });
  await assert.rejects(run(), /Staged publication differs/);
  assert.equal(contact.mock.callCount(), 0);
});
