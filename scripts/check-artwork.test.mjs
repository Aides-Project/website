import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import vectors from '../tests/artwork-vectors.json' with { type: 'json' };
import { sha } from './upstream/mac.mjs';
import { parseArtwork, checkWebP } from './check-artwork.mjs';

const { center, entries } = JSON.parse(vectors.valid);
const file = (hash) => Buffer.from(vectors.files[hash], 'base64');
const parse = (text) => parseArtwork(Buffer.from(text), center);
const illustration = entries.find((entry) => entry.kind === 'illustration');

test('raw wire form rejects duplicate keys, reordered records, numeric coercions and excess data', () => {
  assert.deepEqual(parse(vectors.valid), { schemaVersion: 1, center, entries });
  assert.deepEqual(parse(vectors.empty).entries, []);
  for (const { name, json } of vectors.invalid) assert.throws(() => parse(json), name);
  assert.throws(() => parse(vectors.valid.trim()));
  assert.throws(() => parse(' '.repeat(1024 * 1024) + vectors.empty));
  assert.throws(() => parse('['.repeat(50000) + ']'.repeat(50000)));
  const conflict = entries.map((e) => ({ ...e, sha256: illustration.sha256 }));
  assert.throws(
    () => parse(JSON.stringify({ schemaVersion: 1, center, entries: conflict }) + '\n'),
    /Conflicting/,
  );
});

test('static image headers, container, byte count and digest are independent checks', async () => {
  for (const entry of entries) checkWebP(file(entry.sha256), entry);
  for (const { name, base64 } of vectors.broken) {
    const bytes = Buffer.from(base64, 'base64');
    assert.throws(() => checkWebP(bytes, { ...illustration, bytes: bytes.length, sha256: sha(bytes) }), name);
  }
  const bytes = await sharp({ create: { width: 896, height: 256, channels: 3, background: '#778899' } })
    .webp({ quality: 98 })
    .toBuffer();
  const ref = { kind: 'banner', width: 896, height: 256, bytes: bytes.length, sha256: sha(bytes) };
  checkWebP(bytes, ref);
  for (const change of [{ kind: 'illustration' }, { height: 512 }, { sha256: 'a'.repeat(64) }, { bytes: 1 }])
    assert.throws(() => checkWebP(bytes, { ...ref, ...change }));
});
