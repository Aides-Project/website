import assert from 'node:assert/strict';

// The site emits canonical, root-relative files only. Reject URL aliases,
// remote hosts and arbitrary descriptors even if another candidate is valid.
export function checkImages(document, page, files) {
  function image(src, type) {
    assert.match(src, /^\/(?:[\w-]+\/)*[\w.-]+\.(?:webp|png|svg|avif)$/, page + ' invalid image ' + src);
    assert(files.has(src.slice(1)), page + ' missing image ' + src);
    if (type) {
      const ext = src.split('.').at(-1);
      assert.equal(type, 'image/' + (ext === 'svg' ? 'svg+xml' : ext), page + ' image MIME ' + src);
    }
  }
  function candidates(set, type) {
    const seen = new Set();
    let unit;
    for (const item of set.split(',')) {
      const [src, descriptor = '1x', ...extra] = item.trim().split(/\s+/);
      image(src, type);
      const value = Number(descriptor.slice(0, -1));
      unit ??= descriptor.at(-1);
      assert(
        !extra.length &&
          /^(?:[1-9]\d*w|\d+(?:\.\d+)?x)$/.test(descriptor) &&
          descriptor.endsWith(unit) &&
          value > 0 &&
          Number.isFinite(value) &&
          !seen.has(value),
        page + ' invalid srcset ' + item,
      );
      seen.add(value);
    }
  }
  for (const img of document.querySelectorAll('img')) {
    assert(
      img.hasAttribute('width') && img.hasAttribute('height') && img.hasAttribute('alt'),
      page + ' missing image attributes',
    );
    image(img.getAttribute('src'));
    if (img.hasAttribute('srcset')) candidates(img.getAttribute('srcset'));
  }
  for (const source of document.querySelectorAll('picture source')) {
    assert(!source.hasAttribute('src') && source.hasAttribute('srcset'), page + ' invalid picture source');
    candidates(source.getAttribute('srcset'), source.getAttribute('type'));
  }
  for (const link of document.querySelectorAll('link')) {
    const preload =
      link.getAttribute('rel')?.toLowerCase().split(/\s+/).includes('preload') &&
      link.getAttribute('as')?.toLowerCase() === 'image';
    if (!preload && !link.hasAttribute('imagesrcset')) continue;
    assert(
      preload && (link.hasAttribute('href') || link.hasAttribute('imagesrcset')),
      page + ' invalid image preload',
    );
    const type = link.getAttribute('type');
    if (link.hasAttribute('href')) image(link.getAttribute('href'), type);
    if (link.hasAttribute('imagesrcset')) candidates(link.getAttribute('imagesrcset'), type);
  }
}
