import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vectors from '../tests/artwork-vectors.json' with { type: 'json' };
import decisions from './artwork-decisions.json' with { type: 'json' };
import lock from './center-art-lock.json' with { type: 'json' };
import { sha } from './upstream/mac.mjs';
import { buildArtwork } from './component-artwork.mjs';
import { checkPublication } from './check-publication.mjs';

const { center, entries } = JSON.parse(vectors.valid);
const file = (hash) => Buffer.from(vectors.files[hash], 'base64');
const illustration = entries.find((entry) => entry.kind === 'illustration');

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'artwork-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const sub of ['en', 'zh', 'details', 'assets'])
    mkdirSync(join(dir, 'component-center/v1', sub), { recursive: true });
  for (const [locale, raw] of Object.entries(vectors.center)) {
    writeFileSync(join(dir, 'component-center/v1', locale, 'index.json'), raw);
    const [row] = JSON.parse(raw).entries;
    for (const ref of [row.detail, ...Object.values(row.assets).flat()])
      writeFileSync(join(dir, ref.path), file(ref.sha256));
  }
  const commit = 'a'.repeat(40);
  const snapshot = JSON.stringify({ notes: [], presentation: {}, entries: [vectors.fact] });
  writeFileSync(join(dir, 'publication-content.json'), snapshot);
  const save = (artwork) => {
    const fields = {
      commit,
      notes: sha('[]'),
      presentation: sha('{}'),
      content: sha(snapshot),
      center,
      ...(artwork === undefined ? {} : { artwork }),
    };
    const record = { ...fields, digest: sha(JSON.stringify(fields)) };
    writeFileSync(join(dir, 'publication.json'), JSON.stringify(record));
    return record;
  };
  const check = () => checkPublication(dir, commit);
  const root = join(dir, 'component-artwork/v1');
  return { dir, check, save, root };
}

test('v1 rejects extra image metadata and over-budget PNG references', (t) => {
  const { dir, save, check } = fixture(t);
  const record = save();
  for (const patch of [{ format: 'webp' }, { bytes: 128 * 1024 + 1 }]) {
    const index = JSON.parse(vectors.center.en);
    Object.assign(index.entries[0].assets.color[0], patch);
    const bytes = JSON.stringify(index) + '\n';
    const { digest, ...fields } = record;
    fields.center = { ...center, en: sha(bytes) };
    writeFileSync(join(dir, 'component-center/v1/en/index.json'), bytes);
    writeFileSync(
      join(dir, 'publication.json'),
      JSON.stringify({ ...fields, digest: sha(JSON.stringify(fields)) }),
    );
    assert.throws(check, /deep-equal|PNG byte count/);
  }
});

test('old publication is valid, but orphan, stale, unapproved or damaged indexes fail closed', (t) => {
  const { save, check, root } = fixture(t);
  const original = save();
  assert.deepEqual(check(), original);
  save(sha(vectors.valid));
  assert.throws(check, /Missing/);
  mkdirSync(root, { recursive: true });
  const set = (text) => writeFileSync(join(root, 'index.json'), text);
  set(vectors.valid);
  assert.throws(check, /Unapproved/);
  for (const { name, json } of vectors.mismatch) {
    save(sha(json));
    set(json);
    assert.throws(check, /indexes differ|Unreferenced/, name);
  }
  save(sha(vectors.empty));
  assert.throws(check, /digest/);
  set(vectors.empty);
  assert.equal(check().artwork, sha(vectors.empty));
  save();
  assert.throws(check, /Undeclared/);
});

test('only approved variants are emitted, rechecked in staging, and removed on fallback', async (t) => {
  const { dir, check, save, root } = fixture(t);
  const pin = { ...vectors.fact, sha256: { illustration: sha('source') } };
  const approval = { id: pin.id, ...illustration, source: pin.sha256.illustration, mode: 'lossless' };
  lock.components.push(pin);
  decisions.entries.push(approval);
  t.after(() => {
    assert.equal(lock.components.pop(), pin);
    assert.equal(decisions.entries.pop(), approval);
  });
  const options = { cacheDir: join(dir, 'cache'), onWarning: () => {} };
  const run = () => buildArtwork(dir, center, options);
  const digest = await run();
  assert.match(digest, /^[0-9a-f]{64}$/);
  const index = readFileSync(join(root, 'index.json'));
  assert.equal(sha(index), digest);
  assert.deepEqual(JSON.parse(index).entries, [illustration]);
  const record = save(digest);
  assert.deepEqual(check(), record);
  assert.equal(await run(), digest);
  const path = join(root, 'assets', illustration.sha256 + '.webp');
  writeFileSync(join(root, 'assets', 'extra.webp'), '');
  assert.throws(check, /Unexpected/);
  assert.equal(await run(), digest);
  writeFileSync(path, Buffer.alloc(illustration.bytes));
  assert.throws(check, /digest/);
  rmSync(path);
  assert.throws(check);
  symlinkSync(join(root, 'index.json'), path);
  assert.throws(check, /Invalid/);
  assert.equal(await run(), digest);
  approval.source = sha('changed');
  assert.throws(check, /Unapproved/);
  assert.equal(await run(), undefined);
  assert(!existsSync(root));
  const original = save();
  assert.deepEqual(check(), original);
});
