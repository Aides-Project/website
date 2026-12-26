import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';

// Review guard, not a URL validator. checkImages validates the built candidates.
// Include new views and helpers even when a clean build has no Marketplace rows.
function violations(file, text) {
  const problems = [];
  function flag(pattern, advice) {
    for (const match of text.matchAll(pattern)) {
      const line = text.slice(0, match.index).split('\n').length;
      problems.push(`${file}:${line} ${match[0].trim()} — ${advice}`);
    }
  }

  if (file !== 'src/components/PublicImage.astro') {
    // Header and Footer have one fixed vector wordmark. No dynamic sources.
    if (/^src\/components\/(Header|Footer)\.astro$/.test(file))
      text = text.replace(/<img src="\/brand\/mark\.svg" alt="" width="\d+" height="\d+" \/>/, '');
    flag(/<(?:img|picture)\b|!\[[^\]\n]*\]\s*[(\[]/g, 'use PublicImage.astro or Shot.astro');
    flag(/\bimage-set\s*\(|\burl\s*\([^)]*\.(?:png|webp|jpe?g|avif|gif)\b/gi, 'remove duplicate CSS sources');
  }
  flag(/\bnew\s+(?:window\.)?Image\s*\(|\bcreateElement\s*\(\s*['"]img['"]/g, 'reuse the picture node');

  const imageCode =
    /\/marketplace\/|(?:image|artwork|thumbnail|cover|preview|component-center|shot|glyph|componentexample)\./i.test(
      file,
    ) || /PublicImage|public-image|<Shot\b|component-(?:center|artwork)\/v1|\.(?:png|webp)\b/.test(text);
  if (imageCode) {
    flag(
      /\b(?:fetch\s*\(|XMLHttpRequest|createObjectURL\s*\()/g,
      'let the browser request a reviewed candidate',
    );
    flag(/\b(?:caches|indexedDB|localStorage|sessionStorage|serviceWorker)\b/g, 'use browser HTTP caching');
    flag(/\b\w*(?:cache|images|bitmaps)\w*\s*=\s*new\s+Map\b/gi, 'reuse decoded images in the browser');
  }
  return problems;
}

test('public images stay on the shared rendering and browser cache path', () => {
  const files = globSync('src/**/*.{astro,md,mdx,css,js,mjs,ts,tsx}');
  assert(files.includes('src/components/PublicImage.astro'));
  const errors = files.flatMap((file) => violations(file, readFileSync(file, 'utf8')));
  assert.deepEqual(errors, []);
});

test('Marketplace and screenshot wrappers delegate to PublicImage', () => {
  for (const file of [
    'src/components/ComponentGlyph.astro',
    'src/components/ComponentExample.astro',
    'src/components/Shot.astro',
    'src/pages/[...lang]/marketplace/[id].astro',
  ]) {
    const text = readFileSync(file, 'utf8');
    assert.match(text, /from ['"].*\/PublicImage\.astro['"]/, file);
  }
});

test('report the source location even for a new consumer', () => {
  const view = 'src/components/Cover.astro';
  for (const bypass of [
    '<img src={url} />',
    'background: image-set(var(--url) 1x)',
    'new Image()',
    'fetch(url)',
    'caches.open(key)',
    'localStorage.setItem(key, bytes)',
    'const cache = new Map()',
    'const imageCache = new Map<string, Blob>()',
  ]) {
    const errors = violations(view, '\n' + bypass);
    assert(
      errors.some((item) => item.startsWith(view + ':2 ')),
      bypass,
    );
  }
  assert.deepEqual(violations(view, 'const labels = new Map()'), []);
  assert.deepEqual(violations(view, '<Picture image={image} alt="" />'), []);
});
