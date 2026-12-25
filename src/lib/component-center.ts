// Build-only projection. Call this for an existing signed recommendation, never
// to enumerate listings, construct an installation URL or infer permissions.
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import type { Component } from './delivery';
import type { Locale } from './i18n';

type Read = (path: string, max: number) => Buffer;
type Fields = Record<string, unknown>;
const root = '/component-center/v1/';
const identity = ['id', 'ownerID', 'repositoryID', 'version', 'commit', 'digest', 'minAidesVersion'] as const;

function readPublic(path: string, max: number) {
  const file = 'public' + path;
  if (statSync(file).size > max) throw new Error('Component Center file too large');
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
    if (buffer.length === bytes && createHash('sha256').update(buffer).digest('hex') === sha256)
      return buffer;
  } catch {
    // A missing variant must not suppress another scale or the text.
  }
}

function image(read: Read, refs: unknown, width: number, height: number, maxKiB: number) {
  if (!Array.isArray(refs)) return;
  const paths = [1, 2].map((scale) => {
    const candidates = refs.filter((ref) => record(ref) && ref.scale === scale);
    const ref = candidates[0];
    if (candidates.length !== 1 || !record(ref) || typeof ref.path !== 'string') return;
    if (ref.width !== width * scale || ref.height !== height * scale) return;
    const buffer = resource(read, ref, 'assets', maxKiB * 1024);
    if (
      buffer &&
      buffer.length >= 24 &&
      buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      buffer.readUInt32BE(16) === ref.width &&
      buffer.readUInt32BE(20) === ref.height
    )
      return ref.path;
  });
  const [standard, retina] = paths;
  // These are decorative layers, so missing or blocked images never show
  // a browser's broken-image badge, even with scripting disabled.
  if (standard && retina) return `image-set(url("${standard}") 1x, url("${retina}") 2x)`;
  if (standard || retina) return `url("${standard ?? retina}")`;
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
  try {
    const index: unknown = JSON.parse(read(root + locale + '/index.json', 2 * 1024 * 1024).toString('utf8'));
    if (localized(index, locale) && Array.isArray(index.entries)) {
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
    return {
      get icon() {
        return image(read, assets.color, 72, 72, 128);
      },
      get illustration() {
        return image(read, assets.illustration, 128, 128, 384);
      },
      get banner() {
        return image(read, assets.banner, 896, 256, 3072);
      },
      example: detail?.example,
      usage: detail?.usage,
      keywords,
    };
  };
}

export type CenterStory = NonNullable<ReturnType<ReturnType<typeof centerFor>>>;
