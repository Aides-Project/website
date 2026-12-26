// Build only. Source adapters verify access and bytes. The browser owns decoded
// images, HTTP cache and request selection. Never pass private files to Astro.
import { createHash } from 'node:crypto';
import { readPublicFile } from '../../scripts/public-files.mjs';
import sharp from 'sharp';

export type ImageVariant = Readonly<{
  width: number;
  height: number;
  scale: number;
  src: string;
  format: 'png' | 'webp';
  // SHA-256 of the verified input. Revalidated resizes share the source hash.
  source: string;
  webp?: string;
}>;

type Source = {
  scope: 'public' | 'restricted' | 'temporary';
  cache: 'immutable' | 'revalidate';
  kind: 'cover' | 'preview' | 'thumbnail' | 'icon' | 'banner' | 'illustration';
  width: number;
  height: number;
  variants: readonly ImageVariant[];
};

// A page can consume a checked image, not substitute an arbitrary object of URLs.
const reviewed = Symbol('reviewed public image');
export type PublicImage = Readonly<
  Source & {
    [reviewed]: true;
    scope: 'public';
    src: string;
  }
>;

// Accept only immutable references produced here, including at runtime.
const approved = new WeakSet<PublicImage>();
export function isPublicImage(value: unknown): value is PublicImage {
  return approved.has(value as PublicImage);
}

const digest = /^[0-9a-f]{64}$/;
const staticPath = /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:png|webp)$/;
const dimension = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 8192;

export function publicImage(source: Source): PublicImage | undefined {
  const { scope, cache, kind, width, height, variants } = source;
  if (scope !== 'public' || !variants.length || !dimension(width) || !dimension(height)) return;
  if (cache !== 'immutable' && cache !== 'revalidate') return;

  const ordered = [...variants].sort((a, b) => a.width - b.width);
  const fallback = ordered.find((v) => v.scale === 1) ?? ordered[0];
  const complete = ordered.every((v) => v.webp);
  const checked: ImageVariant[] = [];
  for (const variant of ordered) {
    const { scale, src, format, webp, source: hash } = variant;
    if (
      !dimension(variant.width) ||
      !dimension(variant.height) ||
      !Number.isFinite(scale) ||
      scale <= 0 ||
      Math.round(width * scale) !== variant.width ||
      Math.round(height * scale) !== variant.height ||
      checked.at(-1)?.width === variant.width ||
      format !== fallback.format ||
      !digest.test(hash) ||
      !staticPath.test(src) ||
      !src.endsWith('.' + format) ||
      (cache === 'immutable' && !src.endsWith('/' + hash + '.' + format)) ||
      (webp !== undefined &&
        (format !== 'png' || !staticPath.test(webp) || !/\/[0-9a-f]{64}\.webp$/.test(webp)))
    )
      return;
    // A partial <source> overrides the entire PNG set, even at higher DPR.
    checked.push(Object.freeze({ ...variant, webp: complete ? webp : undefined }));
  }
  const image: PublicImage = Object.freeze({
    [reviewed]: true as const,
    scope,
    cache,
    kind,
    width,
    height,
    src: fallback.src,
    variants: Object.freeze(checked),
  });
  approved.add(image);
  return image;
}

// Reviewed bilingual captures. scripts/images.mjs produces these smaller files
// after Astro renders. Unlike content-addressed paths, they must revalidate.
export async function screenshot(name: string, development = false): Promise<PublicImage | undefined> {
  if (!/^[a-z]+(?:-[a-z]+)*$/.test(name)) return;
  const stem = '/screenshots/' + name;
  let data: Buffer;
  try {
    data = readPublicFile('public', stem.slice(1) + '.webp', 8 * 1024 * 1024);
  } catch {
    return;
  }
  const { width, height, format, pages } = await sharp(data, {
    limitInputPixels: 16 * 1024 * 1024,
  }).metadata();
  if (format !== 'webp' || (pages && pages !== 1)) return;
  const source = createHash('sha256').update(data).digest('hex');
  const targets = development ? [] : [640, 1160].filter((w) => w < width);
  return publicImage({
    scope: 'public',
    cache: 'revalidate',
    kind: 'preview',
    width,
    height,
    variants: [...targets, width].map((w) => ({
      width: w,
      height: Math.round((height * w) / width),
      scale: w / width,
      src: stem + (w === width ? '' : '-' + w) + '.webp',
      format,
      source,
    })),
  });
}

// Build only when a measured above-the-fold benefit warrants the HTML cost.
// Re-read the reviewed input, never a newly supplied URL or a network resource.
async function previewBytes(image: PublicImage, width: number) {
  if (!isPublicImage(image) || image.cache !== 'immutable') return;
  const variant = image.variants[0];
  try {
    const bytes = readPublicFile('public', variant.src.slice(1), 3 * 1024 * 1024);
    if (createHash('sha256').update(bytes).digest('hex') !== variant.source) return;
    const preview = await sharp(bytes, {
      limitInputPixels: variant.width * variant.height,
      failOn: 'warning',
    })
      .resize({ width, withoutEnlargement: true })
      .webp({ lossless: true, exact: true })
      .toBuffer();
    if (preview.length <= 2048) return preview;
  } catch {
    // Never suppress the full-size image when the optional preview is unavailable.
  }
}

export async function tinyPreview(image: PublicImage) {
  if (!isPublicImage(image)) return;
  const preview = await previewBytes(image, image.kind === 'banner' ? 56 : 20);
  if (preview) return 'data:image/webp;base64,' + preview.toString('base64');
}

// One optional file for a filtered list. Keep a transparent gutter between
// cells so fractional CSS pixels cannot sample a neighbour. Offsets use the
// space left after subtracting one displayed icon from the scaled sheet.
export async function iconPreviewSheet(images: readonly (PublicImage | undefined)[]) {
  const width = 14;
  const stride = width + 2;
  const cells: { input: Buffer; left: number; top: number }[] = [];
  const indexes = new Map<string, number>();
  for (const image of images) {
    if (cells.length === 64) {
      console.warn('Review the 64-icon preview budget for the current catalog.');
      break;
    }
    if (
      !isPublicImage(image) ||
      image.kind !== 'icon' ||
      image.width !== image.height ||
      indexes.has(image.src)
    )
      continue;
    if (image.variants[0].width < width) continue;
    const input = await previewBytes(image, width);
    if (!input) continue;
    indexes.set(image.src, cells.length);
    cells.push({ input, left: 0, top: cells.length * stride });
  }
  if (!cells.length) return;
  const height = cells.at(-1)!.top + width;
  const bytes = await sharp({ create: { width, height, channels: 4, background: '#0000' } })
    .composite(cells)
    .webp({ lossless: true, exact: true })
    .toBuffer();
  if (bytes.length > 32 * 1024) {
    console.warn('Icon previews exceeded 32 KiB. Keeping native image candidates only.');
    return;
  }
  const digest = createHash('sha256').update(bytes).digest('hex');
  return {
    bytes,
    digest,
    src: '/icon-previews/' + digest + '.webp',
    offset(image?: PublicImage) {
      if (!isPublicImage(image)) return;
      const index = indexes.get(image.src);
      if (index !== undefined) return Number(((100 * index) / Math.max(1, cells.length - 1)).toFixed(5));
    },
  };
}
