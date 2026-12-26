import { parseHTML } from 'linkedom';
import { expect, it, vi } from 'vitest';
import { enhanceImage } from '../../src/lib/enhance-image';

function cover() {
  const { document, Event } = parseHTML(
    '<picture><source type="image/webp" srcset="/a.webp 1x,/b.webp 2x"><img src="/a.png" srcset="/a.png 1x,/b.png 2x" alt="封面"></picture>',
  );
  const picture = document.querySelector('picture')!;
  const img = picture.querySelector('img')!;
  const decode = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const set = (currentSrc: string, naturalWidth: number, complete = true) =>
    Object.assign(img, { currentSrc, naturalWidth, complete, decode });
  const signal = (event: 'load' | 'error') => img.dispatchEvent(new Event(event));
  set('/a.webp', 0, false);
  return { picture, img, decode, set, signal };
}

it('keeps a complete cache hit visible without waiting for another decode', () => {
  const { picture, set, decode, signal } = cover();
  set('/a.webp', 128);
  enhanceImage(picture);
  signal('load');
  expect(picture.dataset.state).toBe('ready');
  expect(decode).not.toHaveBeenCalled();
});

it('defers work until native load, then reveals only the decoded selection', async () => {
  const { picture, set, signal, decode } = cover();
  enhanceImage(picture);
  enhanceImage(picture);
  expect(decode).not.toHaveBeenCalled();
  set('/a.webp', 128);
  signal('load');
  expect(decode).toHaveBeenCalledTimes(1);
  expect(picture.dataset.state).toBe('loading');
  await Promise.resolve();
  expect(picture.dataset.state).toBe('ready');
});

it.each(['before enhancement', 'after enhancement', 'at decode'])(
  'reselects PNG once on WebP failure %s',
  async (when) => {
    const { picture, img, set, signal, decode } = cover();
    if (when === 'before enhancement') set('/b.webp', 0);
    enhanceImage(picture);
    if (when === 'after enhancement') {
      set('/b.webp', 0);
      signal('error');
    } else if (when === 'at decode') {
      decode.mockRejectedValueOnce(new Error('bad WebP'));
      set('/b.webp', 256);
      signal('load');
      await Promise.resolve();
    }
    expect(picture.querySelector('source')).toBeNull();
    expect(img.getAttribute('srcset')).toBe('/a.png 1x,/b.png 2x');
    expect(picture.dataset.state).toBe('loading');
    set('/b.png', 0);
    signal('error');
    expect(picture.dataset.state).toBe('failed');
    expect(img.alt).toBe('封面');
  },
);

it('ignores a rejected decode after the browser switches candidates or removes the picture', async () => {
  const { picture, set, signal, decode } = cover();
  enhanceImage(picture);
  decode.mockRejectedValue(new Error('cancelled'));
  set('/a.webp', 128);
  signal('load');
  set('/b.webp', 256);
  await Promise.resolve();
  expect(picture.querySelector('source')).not.toBeNull();
  signal('load');
  picture.remove();
  await Promise.resolve();
  expect(picture.querySelector('source')).not.toBeNull();
  expect(picture.dataset.state).toBe('loading');
});

it('retains the last good image during reselection and avoids an endless restore loop', () => {
  const { picture, img, set, signal } = cover();
  set('/a.webp', 128);
  enhanceImage(picture);
  set('/b.webp', 0);
  signal('error');
  set('/b.png', 0);
  signal('error');
  expect(picture.dataset.state).toBe('ready');
  expect(img.getAttribute('src')).toBe('/a.webp');
  expect(img.hasAttribute('srcset')).toBe(false);
  set('/a.webp', 0);
  signal('error');
  expect(picture.dataset.state).toBe('failed');
});

it('recovers a picture detached during decode and inserted again into the zoom dialog', async () => {
  const { picture, set, signal } = cover();
  const parent = picture.parentNode!;
  enhanceImage(picture);
  set('/a.webp', 128);
  signal('load');
  picture.remove();
  await Promise.resolve();
  expect(picture.dataset.state).toBe('loading');
  parent.appendChild(picture);
  enhanceImage(picture);
  expect(picture.dataset.state).toBe('ready');
});
