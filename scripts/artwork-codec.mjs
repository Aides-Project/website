import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import sharp from 'sharp';
import decisions from './artwork-decisions.json' with { type: 'json' };

const options = { limitInputPixels: 1792 * 512, failOn: 'warning' };
const { vips, webp, png } = sharp.versions;
export const artworkToolchain = {
  sharp: sharp.versions.sharp,
  vips,
  webp,
  png,
  common: { effort: 4, alphaQuality: 100 },
  lossless: { lossless: true, exact: true },
  lossy: { smartSubsample: false },
};
const digest = (data) => createHash('sha256').update(data).digest('hex');
const hash = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const qualities = [85, 90, 95, 98, 100];

function validSpec({ kind, scale, mode }) {
  return (
    [1, 2].includes(scale) &&
    ((kind === 'illustration' && mode === 'lossless') ||
      (kind === 'banner' && (mode === 'lossless' || qualities.includes(mode))))
  );
}

// Encode only same-size, static, 8-bit v1 rasters. The v1 renderer strips
// metadata. Constrain the decoder to that output vocabulary before invoking it.
function pngSpec(bytes) {
  assert(Buffer.isBuffer(bytes) && bytes.length <= 3 * 1024 * 1024);
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a');
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const banner = bytes[25] === 2;
  const kind = banner ? 'banner' : 'illustration';
  const scale = width / (banner ? 896 : 128);
  assert(bytes[24] === 8 && (banner || (bytes[25] === 6 && bytes.length <= 384 * 1024)));
  assert([1, 2].includes(scale) && height === scale * (banner ? 256 : 128));
  for (let offset = 8; offset < bytes.length;) {
    const size = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    assert(offset === 8 ? type === 'IHDR' && size === 13 : ['pHYs', 'IDAT', 'IEND'].includes(type));
    offset += size + 12;
    if (type === 'IEND') {
      assert(size === 0 && offset === bytes.length);
      return { kind, scale };
    }
  }
  throw Error('Incomplete artwork PNG');
}

export async function encodeArtwork(bytes, mode) {
  const spec = pngSpec(bytes);
  assert(validSpec({ ...spec, mode }));
  const { common, lossless, lossy } = artworkToolchain;
  const result = await sharp(bytes, options)
    .webp({ ...common, ...(mode === 'lossless' ? lossless : { ...lossy, quality: mode }) })
    .toBuffer();
  const chunk = mode === 'lossless' ? 'VP8L' : 'VP8 ';
  assert.equal(result.toString('latin1', 8, 16), 'WEBP' + chunk);
  const length = result.readUInt32LE(16);
  assert.equal(20 + length + (length % 2), result.length);
  if (mode === 'lossless') {
    const raw = (input) => sharp(input, options).raw().toBuffer();
    assert((await raw(bytes)).equals(await raw(result)), 'Lossless pixels changed');
  }
  return result;
}

// An approval is only a choice of codec for an exact pair of inputs. The
// caller must already have checked the signed entry and its v1 artwork.
function decision({ kind, scale, png, source }) {
  if (
    decisions.schemaVersion !== 1 ||
    !isDeepStrictEqual(decisions.toolchain, artworkToolchain) ||
    !Array.isArray(decisions.entries) ||
    decisions.entries.length > 4096 ||
    !hash(png) ||
    !hash(source)
  )
    return;
  const matches = decisions.entries.filter(
    (item) => item?.png === png && item.source === source && item.kind === kind && item.scale === scale,
  );
  const [entry] = matches;
  if (
    entry &&
    // Several components may share identical source and output bytes.
    new Set(matches.map((item) => item.id)).size === matches.length &&
    matches.every((item) => isDeepStrictEqual({ ...item, id: entry.id }, entry)) &&
    validSpec(entry) &&
    entry.format === 'webp' &&
    hash(entry.sha256) &&
    Number.isSafeInteger(entry.bytes) &&
    entry.bytes > 0 &&
    entry.bytes <= (kind === 'banner' ? 3 * 1024 * 1024 : 384 * 1024)
  )
    return entry;
}

export function approvedArtwork(input) {
  const entry = decision(input);
  return (
    !!entry && entry.sha256 === input.sha256 && (input.bytes === undefined || input.bytes === entry.bytes)
  );
}

async function remember(path, directory, bytes) {
  const tmp = path + '.' + randomUUID();
  try {
    await mkdir(directory, { recursive: true });
    assert((await lstat(directory)).isDirectory());
    await writeFile(tmp, bytes, { flag: 'wx' });
    await rename(tmp, path);
  } catch {
    await rm(tmp, { force: true }).catch(() => {});
  }
}

export async function deriveArtwork(
  input,
  { cacheDir = '.center-art-cache', onWarning = console.warn } = {},
) {
  const entry = decision(input);
  if (!entry) return null;
  const { bytes, kind, scale, png } = input;
  try {
    assert.deepEqual(pngSpec(bytes), { kind, scale });
    assert(digest(bytes) === png && entry.bytes < bytes.length);
    const directory = join(cacheDir, 'webp');
    const path = join(directory, entry.sha256);
    const matches = (data) => data.length === entry.bytes && digest(data) === entry.sha256;
    try {
      assert((await lstat(directory)).isDirectory());
      const info = await lstat(path);
      if (info.isFile() && info.size === entry.bytes) {
        const cached = await readFile(path);
        if (matches(cached)) return cached;
      }
    } catch {
      // A cold, corrupt, or unavailable cache never determines the output.
    }
    const result = await encodeArtwork(bytes, entry.mode);
    assert(matches(result));
    await remember(path, directory, result);
    return result;
  } catch {
    onWarning('Using v1 PNG for unreproducible artwork ' + png);
    return null;
  }
}
