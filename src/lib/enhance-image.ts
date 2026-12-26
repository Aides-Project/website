// A zoom dialog may detach an image before decode settles, then reuse it.
const resume = new WeakMap<HTMLImageElement, () => void>();

// The browser owns selection, in-flight requests and caching. Never start a
// decode before load: a decode() on every lazy image would defeat deferral.
export function enhanceImage(picture: HTMLPictureElement) {
  const img = picture.querySelector('img');
  if (!img) return;
  const existing = resume.get(img);
  if (existing) return existing();
  let generation = 0;
  let previous = '';

  function ready(url: string) {
    previous = url;
    picture.dataset.state = 'ready';
  }

  const failed = () => {
    if (!picture.isConnected || img.parentElement !== picture) return;
    generation++;
    const source = picture.querySelector('source');
    if (source && (!img.currentSrc || img.currentSrc.endsWith('.webp'))) {
      // Reselect once from the original PNG srcset with the same sizes.
      source.remove();
      return;
    }
    if (previous && previous !== img.currentSrc) {
      // A higher resolution failed. Restore the already decoded selection.
      img.src = previous;
      previous = '';
      img.removeAttribute('srcset');
      return;
    }
    picture.dataset.state = 'failed';
  };

  img.addEventListener('load', async () => {
    const url = img.currentSrc;
    const request = ++generation;
    if (url === previous && previous) return;
    const current = () =>
      picture.isConnected &&
      img.parentElement === picture &&
      request === generation &&
      img.currentSrc === url;
    try {
      await img.decode?.();
      if (current()) ready(url);
    } catch {
      if (current()) failed();
    }
  });
  img.addEventListener('error', () => {
    if (img.complete && !img.naturalWidth) failed();
  });
  const sync = () => {
    if (!img.complete) return;
    generation++;
    if (img.naturalWidth) ready(img.currentSrc);
    else failed();
  };
  resume.set(img, sync);
  if (!img.complete || !img.naturalWidth) picture.dataset.state = 'loading';
  sync();
}
