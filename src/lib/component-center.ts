// Build-only projection. Call this for an existing signed recommendation, never
// to enumerate listings, construct an installation URL or infer permissions.
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { crc32, inflateSync } from 'node:zlib';
import { artworkKey, checkWebP, manifestLimit, parseArtwork } from '../../scripts/check-artwork.mjs';
import { publicImage, type PublicImage, type ImageVariant } from './public-image';
import type { Component } from './delivery';
import type { Locale } from './i18n';

type Read = (path: string, max: number) => Buffer;
type Fields = Record<string, unknown>;
const root = '/component-center/v1/';
const identity = ['id', 'ownerID', 'repositoryID', 'version', 'commit', 'digest', 'minAidesVersion'] as const;

function readPublic(path: string, max: number) {
  const file = 'public' + path;
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > max) throw new Error('Component Center file too large');
  return readFileSync(file);
}

function record(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function localized(value: unknown, locale: Locale): value is Fields {
  return record(value) && value.schemaVersion === 1 && value.locale === locale;
}

function matches(value: Fields, item: Component) {
  return identity.every((key) => value[key] === item[key]);
}

function text(value: unknown) {
  return typeof value === 'string' && value.length <= 1024 ? value.trim() : '';
}

// Only content-addressed files from the same build may enter page markup.
function resource(read: Read, ref: Fields, kind: 'details' | 'assets', max: number) {
  const { sha256, path, bytes } = ref;
  if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) return;
  const suffix = kind === 'details' ? '.json' : '.png';
  if (path !== root + kind + '/' + sha256 + suffix) return;
  if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes <= 0 || bytes > max) return;
  try {
    const buffer = read(path, max);
    if (buffer.length === bytes && digest(buffer) === sha256) return buffer;
  } catch {
    // A missing variant must not suppress another scale or the text.
  }
}

function digest(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex');
}

type Derivative = { sha256: string; bytes: number };
const artworkRoot = '/component-artwork/v1/';
const indexLimit = 2 * 1024 * 1024;

// Old publications and a stale optional index both fall back to the v1 PNG.
// The production publication gate also checks the complete file set and lock.
function derivatives(read: Read, locale: Locale, index: Buffer) {
  try {
    const recordBytes = read('/publication.json', 256 * 1024);
    const publication: unknown = JSON.parse(recordBytes.toString('utf8'));
    if (!record(publication) || !record(publication.center) || typeof publication.artwork !== 'string')
      return;
    const bytes = read(artworkRoot + 'index.json', manifestLimit);
    if (digest(bytes) !== publication.artwork) return;
    const center = {
      en: digest(locale === 'en' ? index : read(root + 'en/index.json', indexLimit)),
      zh: digest(locale === 'zh' ? index : read(root + 'zh/index.json', indexLimit)),
    };
    if (center.en !== publication.center.en || center.zh !== publication.center.zh) return;
    const entries = new Map<string, Derivative>();
    for (const entry of parseArtwork(bytes, center).entries) entries.set(artworkKey(entry), entry);
    return entries;
  } catch {
    // A missing or unbound optional index cannot supply any URLs.
  }
}

function webpPath(read: Read, entry?: Derivative) {
  if (!entry) return;
  const path = artworkRoot + 'assets/' + entry.sha256 + '.webp';
  try {
    checkWebP(read(path, entry.bytes), entry);
    return path;
  } catch {
    // An unavailable alternative never replaces the same-scale fallback.
  }
}

const specs = {
  icon: [72, 72, 128],
  illustration: [128, 128, 384],
  banner: [896, 256, 3072],
} as const;

// Only accept the static RGB/RGBA raster subset emitted by center-art.mjs.
// Bound inflation by the exact row size before allocating any decoded data.
function staticPNG(bytes: Buffer, width: number, height: number, alpha: boolean) {
  const channels = alpha ? 4 : 3;
  if (
    bytes.length < 45 ||
    bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
    bytes.readUInt32BE(16) !== width ||
    bytes.readUInt32BE(20) !== height ||
    bytes[24] !== 8 ||
    bytes[25] !== (alpha ? 6 : 2) ||
    bytes.readUIntBE(26, 3) !== 0
  )
    return false;
  const chunks: Buffer[] = [];
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + length + 8;
    if (end + 4 > bytes.length || crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end))
      return false;
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    if (offset === 8) {
      if (type !== 'IHDR' || length !== 13) return false;
    } else if (type === 'IDAT') chunks.push(bytes.subarray(offset + 8, end));
    else if (type === 'IEND') {
      if (length || end + 4 !== bytes.length || !chunks.length) return false;
      const row = width * channels + 1;
      try {
        const pixels = inflateSync(Buffer.concat(chunks), { maxOutputLength: row * height });
        if (pixels.length !== row * height) return false;
        for (let y = 0; y < height; y++) if (pixels[y * row] > 4) return false;
        return true;
      } catch {
        return false;
      }
    } else if (type !== 'pHYs' || length !== 9 || chunks.length) return false;
    offset = end + 4;
  }
  return false;
}

function image(read: Read, refs: unknown, kind: keyof typeof specs, options?: Map<string, Derivative>) {
  if (!Array.isArray(refs)) return;
  const [width, height, maxKiB] = specs[kind];
  const variants: ImageVariant[] = [];
  for (const scale of [1, 2]) {
    const candidates = refs.filter((ref) => record(ref) && ref.scale === scale);
    const ref = candidates[0];
    if (
      candidates.length !== 1 ||
      !record(ref) ||
      Object.keys(ref).length !== 6 ||
      typeof ref.path !== 'string' ||
      typeof ref.sha256 !== 'string'
    )
      continue;
    if (ref.width !== width * scale || ref.height !== height * scale) continue;
    const buffer = resource(read, ref, 'assets', maxKiB * 1024);
    if (!buffer || !staticPNG(buffer, ref.width, ref.height, kind !== 'banner')) continue;
    const key = artworkKey({ png: ref.sha256, kind, scale, role: 'final' });
    variants.push({
      width: ref.width,
      height: ref.height,
      scale,
      src: ref.path,
      source: ref.sha256,
      format: 'png',
      webp: webpPath(read, options?.get(key)),
    });
  }
  return publicImage({ scope: 'public', cache: 'immutable', kind, width, height, variants });
}

function background(image?: PublicImage) {
  if (!image) return;
  if (image.variants.length === 1) return `url("${image.src}")`;
  return 'image-set(' + image.variants.map((v) => `url("${v.src}") ${v.scale}x`).join(', ') + ')';
}

function readDetail(read: Read, ref: unknown, locale: Locale, item: Component) {
  if (!record(ref)) return;
  const data = resource(read, ref, 'details', 512 * 1024);
  if (!data) return;
  try {
    const detail: unknown = JSON.parse(data.toString('utf8'));
    if (!localized(detail, locale) || !matches(detail, item)) return;
    const question = text(detail.question);
    const result = text(detail.result);
    const usage = text(detail.usage);
    const samples = Array.isArray(detail.samples)
      ? detail.samples
          .slice(0, 3)
          .flatMap((sample) =>
            record(sample) && text(sample.label) && text(sample.value)
              ? [{ label: text(sample.label), value: text(sample.value) }]
              : [],
          )
      : [];
    return { usage, example: question && result ? { question, result, samples } : undefined };
  } catch {
    // Old or malformed detail. Keep the signed summary and published guide.
  }
}

export function centerFor(locale: Locale, read: Read = readPublic) {
  const entries = new Map<string, Fields | null>();
  let options: Map<string, Derivative> | undefined;
  try {
    const bytes = read(root + locale + '/index.json', indexLimit);
    const index: unknown = JSON.parse(bytes.toString('utf8'));
    if (localized(index, locale) && Array.isArray(index.entries)) {
      options = derivatives(read, locale, bytes);
      for (const entry of index.entries) {
        if (record(entry) && typeof entry.id === 'string')
          entries.set(entry.id, entries.has(entry.id) ? null : entry);
      }
    }
  } catch {
    // A standalone checkout or an older publication has no projection.
  }
  return (item: Component) => {
    const entry = entries.get(item.id);
    if (!entry || !matches(entry, item) || item.repository !== 'Aides-Project/comp-' + item.id) return;
    const assets = record(entry.assets) ? entry.assets : {};
    const keywords = Array.isArray(entry.keywords)
      ? entry.keywords.slice(0, 64).map(text).filter(Boolean)
      : [];
    const detail = readDetail(read, entry.detail, locale, item);
    const images = {
      get icon() {
        return image(read, assets.color, 'icon');
      },
      get illustration() {
        return image(read, assets.illustration, 'illustration', options);
      },
      get banner() {
        return image(read, assets.banner, 'banner', options);
      },
    };
    return {
      images,
      get icon() {
        return background(images.icon);
      },
      get illustration() {
        return background(images.illustration);
      },
      get banner() {
        return background(images.banner);
      },
      example: detail?.example,
      usage: detail?.usage,
      keywords,
    };
  };
}

export type CenterStory = NonNullable<ReturnType<ReturnType<typeof centerFor>>>;
