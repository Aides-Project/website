import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha } from './upstream/mac.mjs';
import { prepareServiceCopy } from './prepare-service-copy.mjs';
import { buildCenter } from './component-center.mjs';
import { example } from './center-copy.mjs';
import copy from './service-copy.json' with { type: 'json' };
import bindings from './service-copy-keys.json' with { type: 'json' };

// Exercise the production verifier with short-lived keys confined to this process.
function fixture() {
  const entries = Object.keys(copy)
    .sort()
    .map((key, i) => {
      const [id, version] = key.split('@');
      return {
        id,
        version,
        minAidesVersion: copy[key].minAidesVersion,
        ownerID: 368857922,
        repositoryID: i + 1,
        commit: sha(key),
        digest: sha('zip' + key),
      };
    });
  const timestamp = (offset) => new Date(Date.now() + offset).toISOString().slice(0, 19) + 'Z';
  const catalog = {
    schemaVersion: 2,
    revision: 7,
    issuedAt: timestamp(-60_000),
    expiresAt: timestamp(600_000),
    entries: entries.map((item) => ({
      ...item,
      repository: 'Aides-Project/comp-' + item.id,
      filename: item.id + '-' + item.version + '.zip',
      size: 1,
      category: 'fixture',
      name: item.id,
      description: 'Signed summary',
      entries: [{ kind: 'skill', id: 'example' }],
      capabilities: [],
    })),
  };
  const bytes = Buffer.from(JSON.stringify(catalog));
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const keys = { test: publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64') };
  const doc = Buffer.from(
    JSON.stringify({
      keyId: 'test',
      payload: bytes.toString('base64'),
      signature: sign(null, bytes, privateKey).toString('base64'),
    }),
  );
  const review = { registryV2: { schemaVersion: 2, revision: 7, digest: sha(bytes) }, entries };
  return { doc, keys, review, catalog };
}

test('binding requires an exact signed snapshot, watermark and independently reviewed identities', () => {
  const { doc, keys, review } = fixture();
  const prepare = (changes = {}) => prepareServiceCopy(doc, doc, { ...review, ...changes }, keys);
  assert.throws(() => prepareServiceCopy(doc, doc, review), /unknown key/);
  assert.throws(() => prepareServiceCopy(doc, Buffer.from('stale'), review, keys));
  assert.throws(() => prepare({ registryV2: { ...review.registryV2, revision: 8 } }));
  assert.throws(() => prepare({ registryV2: { ...review.registryV2, digest: '0'.repeat(64) } }));
  const first = review.entries[0];
  for (const entries of [
    [],
    [first, first],
    [{ ...first, id: 'missing' }],
    [{ ...first, digest: '0'.repeat(64) }],
  ]) {
    assert.throws(() => prepare({ entries }));
  }
});

test('bilingual copy is inert until bound and cannot migrate, add listings or survive a changed text', async (t) => {
  const { doc, keys, review, catalog } = fixture();
  const root = mkdtempSync(join(tmpdir(), 'copy-'));
  const original = { ...bindings };
  const clear = () => {
    for (const key of Object.keys(bindings)) delete bindings[key];
  };
  t.after(() => {
    clear();
    Object.assign(bindings, original);
    rmSync(root, { recursive: true, force: true });
  });
  clear();
  for (const item of catalog.entries) assert.equal(example(item, 'en'), undefined);
  Object.assign(bindings, prepareServiceCopy(doc, doc, review, keys));
  const run = (entries) =>
    buildCenter({ catalog: { ...catalog, entries } }, root, { buildArt: async () => new Map() });
  const load = (path) => JSON.parse(readFileSync(join(root, path)));
  const index = (locale) => load('component-center/v1/' + locale + '/index.json').entries;
  await run([]);
  assert.deepEqual(index('en'), []);
  await run(catalog.entries);
  for (const locale of ['en', 'zh']) {
    const rows = index(locale);
    assert.equal(rows.length, catalog.entries.length);
    for (const row of rows) {
      const expected = copy[row.id + '@' + row.version][locale];
      const detail = load(row.detail.path);
      assert.equal(row.summary, expected.summary);
      for (const key of ['usage', 'question', 'result']) assert.equal(detail[key], expected[key]);
      for (const value of Object.values(expected))
        assert.match(value, locale === 'zh' ? /[\u3400-\u9fff]/ : /[a-z]/);
    }
  }
  const item = catalog.entries[0];
  for (const change of [
    { ownerID: 1 },
    { repositoryID: 99 },
    { repository: 'Other/comp-art' },
    { commit: '3'.repeat(64) },
    { version: '1.0.9' },
    { digest: '0'.repeat(64) },
    { minAidesVersion: '0.8.2' },
    { id: 'other' },
    { withdrawn: true },
    { paused: true },
  ]) {
    assert.equal(example({ ...item, ...change }, 'en'), undefined);
  }
  bindings[item.id + '@' + item.version].text = '0'.repeat(64);
  assert.equal(example(item, 'zh'), undefined);
});
