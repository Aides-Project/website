// An optional projection of already verified bilingual Center assets. A PNG
// may occur under several pins. All uses must agree before sharing its WebP.
import assert from 'node:assert/strict';
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { sha } from './upstream/mac.mjs';
import { artworkKey, checkWebP, manifestLimit, parseArtwork } from './check-artwork.mjs';
import lock from './center-art-lock.json' with { type: 'json' };

const codec = await import('./artwork-codec.mjs').catch(() => null);
const root = 'component-artwork/v1';
const file = (entry) => 'assets/' + entry.sha256 + '.webp';

function read(path, limit, hash) {
  const stat = lstatSync(path);
  assert(stat.isFile() && stat.size > 0 && stat.size <= limit, 'Invalid artwork file');
  const bytes = readFileSync(path);
  if (hash !== undefined) assert.equal(sha(bytes), hash, 'Artwork digest differs');
  return bytes;
}

function inputs(folder, center) {
  // checkCenter has already compared locale identities and asset references.
  const index = read(join(folder, 'component-center/v1/en/index.json'), 2 * 1024 * 1024, center.en);
  const groups = new Map();
  for (const row of JSON.parse(index).entries) {
    const pins = lock.components.filter(
      (item) => item.id === row.id || item.repositoryID === row.repositoryID,
    );
    const [pin] = pins;
    const pinned =
      row.ownerID === lock.ownerID &&
      pins.length === 1 &&
      pin.id === row.id &&
      pin.repositoryID === row.repositoryID;
    for (const kind of ['banner', 'illustration']) {
      for (const ref of row.assets[kind] ?? []) {
        const identity = { png: ref.sha256, kind, scale: ref.scale, role: 'final' };
        const key = artworkKey(identity);
        if (!groups.has(key)) groups.set(key, { identity, ref, sources: new Set() });
        groups.get(key).sources.add(pinned ? pin.sha256[kind] : undefined);
      }
    }
  }
  return groups;
}

function approved(sources, entry) {
  return sources && [...sources].every((source) => source && codec.approvedArtwork({ ...entry, source }));
}

function directory(path) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info) return false;
  assert(info.isDirectory(), 'Unexpected artwork directory');
  return true;
}

function verify(directoryPath, groups, center, digest) {
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert(directory(directoryPath));
  const bytes = read(join(directoryPath, 'index.json'), manifestLimit, digest);
  const manifest = parseArtwork(bytes, center);
  const assets = join(directoryPath, 'assets');
  const files = new Set();
  const hasAssets = directory(assets);
  assert.deepEqual(readdirSync(directoryPath).sort(), hasAssets ? ['assets', 'index.json'] : ['index.json']);
  for (const entry of manifest.entries) {
    const group = groups.get(artworkKey(entry));
    assert(group, 'Unreferenced artwork PNG');
    assert(approved(group.sources, entry), 'Unapproved artwork');
    const name = file(entry);
    if (files.has(name)) continue;
    checkWebP(read(join(directoryPath, name), entry.bytes), entry);
    files.add(name);
  }
  assert.equal(hasAssets ? readdirSync(assets).length : 0, files.size, 'Unexpected artwork file');
}

// Called after checkCenter for public/, dist/ and the Worker staging area.
// Validation cannot silently downgrade a publication that claims an index.
export function checkArtwork(folder, center, digest) {
  const present = directory(join(folder, 'component-artwork')) && directory(join(folder, root));
  if (digest === undefined) {
    assert(!present, 'Undeclared artwork');
    return;
  }
  assert(present && center, 'Missing artwork or Center indexes');
  verify(join(folder, root), inputs(folder, center), center, digest);
}

async function project(folder, { identity, ref, sources }, options) {
  const { png, kind, scale } = identity;
  const bytes = read(join(folder, 'component-center/v1/assets', png + '.png'), ref.bytes, png);
  const [source] = sources;
  const data = source && (await codec.deriveArtwork({ png, kind, scale, source, bytes }, options));
  if (!data) return;
  const entry = {
    ...identity,
    format: 'webp',
    sha256: sha(data),
    bytes: data.length,
    width: ref.width,
    height: ref.height,
  };
  if (!approved(sources, entry)) return;
  checkWebP(data, entry);
  const { default: sharp } = await import('sharp');
  const decoded = await sharp(data, { limitInputPixels: ref.width * ref.height, failOn: 'warning' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert(decoded.info.width === ref.width && decoded.info.height === ref.height);
  return { entry, data };
}

export async function buildArtwork(
  folder,
  center,
  { cacheDir, onWarning = console.warn, disabled = false } = {},
) {
  const target = join(folder, root);
  // Remove obsolete derivatives even on withdrawal, loss of approvals or
  // opt-out. A failure to remove them must stop staging.
  if (directory(join(folder, 'component-artwork'))) rmSync(target, { recursive: true, force: true });
  if (!center || disabled) return;
  let stage;
  try {
    assert(codec);
    const groups = inputs(folder, center);
    if (!groups.size) return;
    stage = mkdtempSync(join(folder, '.artwork-'));
    mkdirSync(join(stage, 'assets'));
    const entries = [];
    const files = new Set();
    for (const key of [...groups.keys()].sort()) {
      let result;
      try {
        result = await project(folder, groups.get(key), { cacheDir, onWarning });
      } catch {
        onWarning('Invalid artwork. Using v1 PNG for ' + key);
        continue;
      }
      if (!result) continue;
      const { entry, data } = result;
      if (!files.has(entry.sha256)) writeFileSync(join(stage, file(entry)), data);
      files.add(entry.sha256);
      entries.push(entry);
    }
    if (entries.length < groups.size)
      onWarning(
        groups.size - entries.length + ' artwork variants lack a reproducible approval. Using v1 PNG.',
      );
    if (!entries.length) return;
    const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, center, entries }) + '\n');
    const digest = sha(bytes);
    writeFileSync(join(stage, 'index.json'), bytes);
    verify(stage, groups, center, digest);
    mkdirSync(join(folder, 'component-artwork'), { recursive: true });
    renameSync(stage, target);
    stage = undefined;
    return digest;
  } catch {
    onWarning('Artwork projection unavailable. Retaining the current v1 PNGs.');
  } finally {
    if (stage) rmSync(stage, { recursive: true, force: true });
  }
}
