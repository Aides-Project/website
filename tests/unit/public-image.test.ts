import { expect, it } from 'vitest';
import { isPublicImage, publicImage, screenshot, tinyPreview } from '../../src/lib/public-image';

const source = 'a'.repeat(64);
const variant = {
  src: '/covers/' + source + '.png',
  source,
  format: 'png',
  width: 200,
  height: 100,
  scale: 1,
} as const;
const cover = {
  scope: 'public',
  cache: 'immutable',
  kind: 'cover',
  width: 200,
  height: 100,
  variants: [variant],
} as const;

it('accepts reviewed covers without catalog identity and excludes restricted or temporary inputs', () => {
  const image = publicImage(cover)!;
  expect(image.src).toBe(variant.src);
  expect(isPublicImage(image)).toBe(true);
  expect(isPublicImage({ ...image, src: 'https://elsewhere.invalid/image.png' })).toBe(false);
  expect(Object.isFrozen(image.variants[0])).toBe(true);
  for (const scope of ['temporary', 'restricted'] as const)
    expect(publicImage({ ...cover, scope })).toBeUndefined();
  expect(publicImage({ ...cover, variants: [] })).toBeUndefined();
  expect(publicImage({ ...cover, variants: [variant, variant] })).toBeUndefined();
  for (const change of [
    { src: 'https://elsewhere.invalid' + variant.src },
    { src: '//example' + variant.src },
    { src: '/covers/..' + variant.src },
    { src: variant.src + '?token' },
    { src: '/covers/static.png' },
    { webp: 'https://elsewhere.invalid/' + source + '.webp' },
    { scale: NaN },
    { width: 201 },
    { height: 200 },
  ])
    expect(publicImage({ ...cover, variants: [{ ...variant, ...change }] })).toBeUndefined();
});

it('does not trade a complete fallback set for partial WebP coverage', () => {
  const retina = {
    ...variant,
    scale: 2,
    width: 400,
    height: 200,
    source: 'b'.repeat(64),
    src: '/covers/' + 'b'.repeat(64) + '.png',
  };
  const webp = '/covers/' + 'c'.repeat(64) + '.webp';
  const image = publicImage({ ...cover, variants: [retina, { ...variant, webp }] })!;
  expect(image.variants.map((v) => v.width)).toEqual([200, 400]);
  expect(image.variants.every((v) => !v.webp)).toBe(true);
  expect(image.src).toBe(variant.src);
  expect(publicImage({ ...cover, variants: [{ ...variant, webp }] })?.variants[0].webp).toBe(webp);
});

it('uses reviewed localized screenshot stems and revalidates generated sizes', async () => {
  for (const name of ['chat', 'chat-zh']) {
    const shot = (await screenshot(name))!;
    expect(shot.src).toBe('/screenshots/' + name + '.webp');
    expect(shot.cache).toBe('revalidate');
    expect(shot.variants.map((v) => v.width)).toEqual([640, 1160, shot.width]);
    expect((await screenshot(name, true))?.variants).toHaveLength(1);
    expect(await tinyPreview(shot)).toBeUndefined();
  }
  for (const name of ['../chat', 'chat.webp', '//elsewhere/chat', 'not-a-real-capture']) {
    expect(await screenshot(name)).toBeUndefined();
  }
});
