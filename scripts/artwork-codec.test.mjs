import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { approvedArtwork, artworkToolchain, deriveArtwork, encodeArtwork } from './artwork-codec.mjs';
import decisions from './artwork-decisions.json' with { type: 'json' };
import lock from './center-art-lock.json' with { type: 'json' };
import { renderCenterArt } from './center-art.mjs';
import { lockArtwork } from './lock-artwork.mjs';

const digest = (data) => createHash('sha256').update(data).digest('hex');
const raw = (data) => sharp(data).raw().toBuffer();
const raster = (width, height, channels) =>
  sharp({ create: { width, height, channels, background: { r: 23, g: 110, b: 255, alpha: 0.5 } } })
    .png()
    .toBuffer();

test('committed decisions bind exact pinned sources, software, settings and outputs', () => {
  assert.deepEqual(decisions.toolchain, artworkToolchain);
  assert.equal(decisions.schemaVersion, 1);
  const keys = [];
  for (const entry of decisions.entries) {
    assert.equal(entry.source, lock.components.find((p) => p.id === entry.id)?.sha256[entry.kind]);
    assert(approvedArtwork(entry));
    keys.push([entry.id, entry.kind, entry.scale].join('/'));
  }
  assert.deepEqual(keys, [...new Set(keys)].sort());
});

test('lossless WebP preserves hidden RGB as well as alpha and visible pixels', async () => {
  const data = Buffer.alloc(128 * 128 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 247;
    data[i + 1] = i % 256;
    data[i + 3] = (i >> 2) % 256;
  }
  const png = await sharp(data, { raw: { width: 128, height: 128, channels: 4 } })
    .png()
    .toBuffer();
  const result = await encodeArtwork(png, 'lossless');
  assert((await raw(result)).equals(data));
  assert.equal(result.toString('latin1', 12, 16), 'VP8L');
  await assert.rejects(encodeArtwork(png, 98));
  await assert.rejects(encodeArtwork(result, 'lossless'));
});

test('only supported static v1 rasters are accepted for candidate encodes', async () => {
  const png = await raster(896, 256, 3);
  const animated = Buffer.from(png);
  animated.write('acTL', 37);
  for (const input of [
    await raster(72, 72, 4),
    await raster(128, 128, 3),
    await raster(896, 256, 4),
    await raster(897, 256, 3),
    Buffer.alloc(3 * 1024 * 1024 + 1),
    animated,
    png.subarray(0, png.length - 4),
    Buffer.concat([png, Buffer.from('extra')]),
  ])
    await assert.rejects(encodeArtwork(input, 'lossless'));
  for (const mode of ['98', 0, 99, {}, null]) await assert.rejects(encodeArtwork(png, mode));
  for (const mode of [85, 90, 95, 98, 100, 'lossless']) {
    const out = await encodeArtwork(png, mode);
    assert(out.equals(await encodeArtwork(png, mode)));
    const { format, width, height, channels } = await sharp(out).metadata();
    assert.deepEqual([format, width, height, channels], ['webp', 896, 256, 3]);
  }
});

test('lock only reviewed bytes, reproduce deterministically and verify every cache hit', async (t) => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'artwork-codec-'));
  const id = 'test-codec';
  const original = await raster(1792, 512, 3);
  const source = digest(original);
  const pin = { id, sha256: { banner: source } };
  const saved = { ...decisions };
  lock.components.push(pin);
  t.after(async () => {
    assert.equal(lock.components.pop(), pin);
    Object.assign(decisions, saved);
    await rm(cacheDir, { recursive: true, force: true });
  });
  const file = join(cacheDir, source);
  await writeFile(file, original);
  const choices = [];
  const variants = await renderCenterArt('banner', original);
  for (const {
    data,
    asset: { scale, sha256: png },
  } of variants) {
    const mode = scale === 1 ? 98 : 'lossless';
    const sha256 = digest(await encodeArtwork(data, mode));
    choices.push({ id, kind: 'banner', scale, png, mode, sha256 });
  }
  const proof = await lockArtwork(choices, cacheDir);
  assert.deepEqual(await lockArtwork(choices.toReversed(), cacheDir), proof);
  const [choice] = choices;
  await assert.rejects(lockArtwork([choice, choice], cacheDir));
  const bad = 'a'.repeat(64);
  for (const patch of [
    { id: 'missing' },
    { png: bad },
    { sha256: bad },
    { mode: 80 },
    { kind: 'color' },
    { scale: 3 },
    { path: 'https://example.org' },
  ])
    await assert.rejects(lockArtwork([{ ...choice, ...patch }], cacheDir));
  await writeFile(file, 'damaged');
  await assert.rejects(lockArtwork(choices, cacheDir));

  const warnings = [];
  const options = { cacheDir, onWarning: (message) => warnings.push(message) };
  const input = { ...choice, source, bytes: variants[0].data };
  assert.equal(await deriveArtwork(input, options), null);
  Object.assign(decisions, proof);
  const output = await deriveArtwork(input, options);
  assert.equal(digest(output), choice.sha256);
  const cached = join(cacheDir, 'webp', choice.sha256);
  assert.deepEqual(await readFile(cached), output);
  await writeFile(cached, Buffer.alloc(output.length));
  assert.deepEqual(await deriveArtwork(input, options), output);
  assert.deepEqual(await readFile(cached), output);
  assert.deepEqual(warnings, []);
  for (const patch of [{ scale: 2 }, { source: bad }, { png: bad }, { kind: 'mono' }])
    assert.equal(await deriveArtwork({ ...input, ...patch }, options), null);
  assert(approvedArtwork({ ...choice, source, bytes: output.length }));
  assert(!approvedArtwork({ ...choice, source, sha256: bad }));
  assert(!approvedArtwork({ ...choice, source, bytes: 1 }));
  decisions.toolchain = { ...artworkToolchain, webp: 'different' };
  assert.equal(await deriveArtwork(input, options), null);
  decisions.toolchain = artworkToolchain;
  decisions.entries = [...proof.entries, proof.entries[0]];
  assert.equal(await deriveArtwork(input, options), null);
  decisions.entries = [...proof.entries, { ...proof.entries[0], id: 'another-component' }];
  assert.deepEqual(await deriveArtwork(input, options), output);
  decisions.entries.at(-1).mode = 95;
  assert.equal(await deriveArtwork(input, options), null);
  decisions.entries = proof.entries;
  assert.equal(await deriveArtwork({ ...input, bytes: variants[1].data }, options), null);
  decisions.entries[0].sha256 = bad;
  assert.equal(await deriveArtwork(input, options), null);
  assert.equal(warnings.length, 2);
});
