import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { checkImages } from './check-images.mjs';
import { assetHeaders, checkAssetHeaders } from './asset-headers.mjs';

const files = new Set(['a.webp', 'b.webp', 'a.png', 'b.png']);
const verify = (html) => checkImages(parseHTML(html).document, '/marketplace', files);
const picture = `<picture>
  <source type="image/webp" srcset="/a.webp 1x, /b.webp 2x">
  <img alt="" width="72" height="72" src="/a.png" srcset="/a.png 1x, /b.png 2x">
</picture>`;
const preload = '<link rel="preload" as="image" type="image/webp" imagesrcset="/a.webp 72w, /b.webp 144w">';

test('validate fallback, picture source and preload candidates even without a preload href', () => {
  verify(preload + picture);
  verify(preload.replace('imagesrcset', 'href="/a.webp" imagesrcset'));
  for (const item of [
    picture.replace('/a.png', 'https://elsewhere.example/a.png'),
    picture.replace('/b.png', '/missing.png'),
    picture.replace('/a.webp', '/missing.webp'),
    picture.replace('/b.webp', '//elsewhere.example/b.webp'),
    picture.replace('/a.webp', '/foo/../a.webp'),
    picture.replace('image/webp', 'image/png'),
    picture.replace('2x', '1x'),
    picture.replace('2x', '144w'),
    picture.replace('2x', '0x'),
    preload.replace('/b.webp', '/missing.webp'),
    preload.replace('/a.webp', 'https://elsewhere.example/a.webp'),
    preload.replace('imagesrcset', 'href="//elsewhere.example/b.webp" imagesrcset'),
  ])
    assert.throws(() => verify(item), /marketplace/);
});

test('cache rules detach the global directive and only apply to content-addressed directories', () => {
  const text =
    '/*\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n  X-Frame-Options: DENY\n' +
    [
      'icon-previews',
      'component-center/v1/details',
      'component-center/v1/assets',
      'component-artwork/v1/assets',
    ]
      .map(
        (path) =>
          '/' +
          path +
          '/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable, no-transform\n',
      )
      .join('');
  checkAssetHeaders(text);
  const headers = assetHeaders(text);
  for (const path of ['/component-artwork/v1/assets/hash.webp', '/component-center/v1/assets/hash.png']) {
    assert.equal(headers(path).get('cache-control'), 'public, max-age=31536000, immutable, no-transform');
    assert.equal(headers(path).get('x-frame-options'), 'DENY');
  }
  assert.equal(
    headers('/component-artwork/v1/index.json').get('cache-control'),
    'public, max-age=0, must-revalidate, no-transform',
  );
  assert.throws(() => checkAssetHeaders(text.replace('  ! Cache-Control\n', '')));
  assert.throws(() => checkAssetHeaders(text.replace('component-artwork/v1/assets', 'component-artwork/v1')));
});
