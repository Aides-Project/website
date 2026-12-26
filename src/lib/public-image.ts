// Build only. Source adapters verify access and bytes. The browser owns decoded
// images, HTTP cache and request selection. Never pass private files to Astro.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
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
  const file = 'public' + stem + '.webp';
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size > 8 * 1024 * 1024) return;
  const data = readFileSync(file);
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
export async function tinyPreview(image: PublicImage) {
  if (!isPublicImage(image) || image.cache !== 'immutable') return;
  const variant = image.variants[0];
  try {
    const path = 'public' + variant.src;
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > 3 * 1024 * 1024) return;
    const bytes = readFileSync(path);
    if (createHash('sha256').update(bytes).digest('hex') !== variant.source) return;
    const preview = await sharp(bytes, {
      limitInputPixels: variant.width * variant.height,
      failOn: 'warning',
    })
      .resize({ width: image.kind === 'banner' ? 56 : 20, withoutEnlargement: true })
      .webp({ lossless: true, exact: true })
      .toBuffer();
    if (preview.length <= 2048) return 'data:image/webp;base64,' + preview.toString('base64');
  } catch {
    // Never suppress the full-size image when the optional preview is unavailable.
  }
}
