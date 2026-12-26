import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import type { Component } from '../../src/lib/delivery';
import { centerFor } from '../../src/lib/component-center';

const item: Component = {
  id: 'sample',
  name: 'Sample',
  description: 'Signed description',
  category: 'knowledge',
  ownerID: 368857922,
  repositoryID: 123,
  repository: 'Aides-Project/comp-sample',
  version: '1.0.0',
  minAidesVersion: '0.8.0',
  commit: 'c'.repeat(40),
  digest: 'b'.repeat(64),
  filename: 'sample.zip',
  size: 42,
  entries: [],
  capabilities: [],
};
const root = '/component-center/v1/';

async function fixture() {
  const files = new Map<string, Buffer>();
  const attach = (data: Buffer, image = true) => {
    const sha256 = createHash('sha256').update(data).digest('hex');
    const path = root + (image ? 'assets/' + sha256 + '.png' : 'details/' + sha256 + '.json');
    files.set(path, data);
    return { path, sha256, bytes: data.length };
  };
  const variant = async (width: number, height: number, scale = 1) => {
    const png = await sharp({
      create: { width, height, channels: width === height ? 4 : 3, background: '#efeee2' },
    })
      .png()
      .toBuffer();
    return { width, height, scale, ...attach(png) };
  };
  const details = (changes = {}) =>
    attach(
      Buffer.from(
        JSON.stringify({
          ...item,
          schemaVersion: 1,
          locale: 'en',
          question: 'What changed?',
          result: 'Two items.',
          usage: 'Select the list and check access.',
          ...changes,
        }),
      ),
      false,
    );
  const color = [await variant(72, 72), await variant(144, 144, 2)];
  const banner = [await variant(896, 256)];
  const illustration = [await variant(128, 128), await variant(256, 256, 2)];
  const entry = { ...item, assets: { color, banner, illustration }, detail: details(), keywords: ['search'] };
  const index = { schemaVersion: 1, locale: 'en', entries: [entry] };
  const read = (path: string) => {
    if (path === root + 'en/index.json') return Buffer.from(JSON.stringify(index));
    const data = files.get(path);
    if (!data) throw new Error('unavailable');
    return data;
  };
  return { files, attach, entry, color, banner, illustration, index, details, read };
}

it('projects only static illustrations, examples and keywords for the signed recommendation', async () => {
  const { read, color, banner, illustration } = await fixture();
  const story = centerFor('en', read)(item)!;
  expect(story.images.icon?.variants.map((v) => v.src)).toContain(color[0].path);
  expect(story.images.icon?.variants.map((v) => v.src)).toContain(color[1].path);
  expect(story.images.banner?.variants.map((v) => v.src)).toContain(banner[0].path);
  expect(story.images.illustration?.variants.map((v) => v.src)).toContain(illustration[0].path);
  expect(story.images.illustration?.variants.map((v) => v.src)).toContain(illustration[1].path);
  expect(story.usage).toBe('Select the list and check access.');
  expect(story.example?.question).toBe('What changed?');
  expect(story.keywords).toEqual(['search']);
  expect(Object.keys(story).sort()).toEqual(['example', 'images', 'keywords', 'usage']);
});

it('rejects a fork, a changed release, ambiguous IDs and stale locales', async () => {
  const { read, index, entry } = await fixture();
  const lookup = centerFor('en', read);
  for (const changed of [
    { id: 'pending' },
    { repository: 'other/comp-sample' },
    { ownerID: 1 },
    { repositoryID: 2 },
    { version: '1.0.1' },
    { minAidesVersion: '0.8.1' },
    { digest: 'd'.repeat(64) },
    { commit: '0'.repeat(40) },
  ])
    expect(lookup({ ...item, ...changed })).toBeUndefined();
  index.entries.push(entry);
  expect(centerFor('en', read)(item)).toBeUndefined();
  index.entries.pop();
  index.locale = 'zh';
  expect(centerFor('en', read)(item)).toBeUndefined();
  expect(centerFor('zh', read)(item)).toBeUndefined();
  index.locale = 'en';
  index.schemaVersion++;
  expect(centerFor('en', read)(item)).toBeUndefined();
  expect(centerFor('en', () => Buffer.from('invalid'))(item)).toBeUndefined();
});

it('isolates stale or broken details and ignores external and mismatched images', async () => {
  const { read, files, entry, details, color, banner, attach } = await fixture();
  const story = () => centerFor('en', read)(item)!;
  for (const change of [{ digest: 'f'.repeat(64) }, { locale: 'zh' }, { repositoryID: 2 }]) {
    entry.detail = details(change);
    expect(story().example).toBeUndefined();
    expect(story().usage).toBeUndefined();
    expect(story().images.icon?.variants.map((v) => v.src)).toContain(color[0].path);
  }
  entry.detail = details();
  files.delete(color[0].path);
  expect(story().images.icon?.variants.map((v) => v.src)).toContain(color[1].path);
  color[1].path = 'https://example.org' + color[1].path;
  files.set(banner[0].path, Buffer.alloc(banner[0].bytes));
  expect(story().images.icon).toBeUndefined();
  expect(story().images.banner).toBeUndefined();
  expect(story().example?.result).toBe('Two items.');
  Object.assign(color[0], attach(Buffer.from('<svg onload="alert(1)"/>')));
  expect(story().images.icon).toBeUndefined();
  color[1].path = root + 'assets/' + color[1].sha256 + '.png';
  color[1].width++;
  expect(story().images.icon).toBeUndefined();
  files.set(entry.detail.path, Buffer.alloc(entry.detail.bytes));
  expect(story().example).toBeUndefined();
});

it('keeps guide text independent of the example and failed or oversized illustrations', async () => {
  const { read, files, illustration, entry, details, attach } = await fixture();
  const story = () => centerFor('en', read)(item)!;
  entry.detail = details({ question: '' });
  expect(story().example).toBeUndefined();
  expect(story().usage).toBe('Select the list and check access.');
  files.delete(illustration[0].path);
  expect(story().images.illustration?.variants.map((v) => v.src)).toContain(illustration[1].path);
  const oversized = Buffer.concat([read(illustration[1].path), Buffer.alloc(384 * 1024)]);
  Object.assign(illustration[1], attach(oversized));
  expect(story().images.illustration).toBeUndefined();
  expect(story().images.banner).toBeDefined();
  expect(story().usage).toBe('Select the list and check access.');
});

const artRoot = '/component-artwork/v1/';
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const json = (value: unknown) => Buffer.from(JSON.stringify(value) + '\n');

async function optimized() {
  const base = await fixture();
  const { illustration, banner, files, read, index } = base;
  const zh = json({ ...index, locale: 'zh' });
  files.set(root + 'zh/index.json', zh);
  const center = { en: sha(read(root + 'en/index.json')), zh: sha(zh) };
  const variants = await Promise.all(
    [...illustration, ...banner].map(async (ref) => {
      const data = await sharp(read(ref.path)).webp({ lossless: true }).toBuffer();
      const sha256 = sha(data);
      const path = artRoot + 'assets/' + sha256 + '.webp';
      files.set(path, data);
      return {
        path,
        entry: {
          png: ref.sha256,
          kind: ref.width === ref.height ? 'illustration' : 'banner',
          scale: ref.scale,
          role: 'final',
          format: 'webp',
          sha256,
          bytes: data.length,
          width: ref.width,
          height: ref.height,
        },
      };
    }),
  );
  const entries = variants.map((v) => v.entry).sort((a, b) => a.png.localeCompare(b.png));
  function publish(changes = {}) {
    const bytes = json({ schemaVersion: 1, center, entries, ...changes });
    files.set(artRoot + 'index.json', bytes);
    files.set('/publication.json', json({ center, artwork: sha(bytes) }));
  }
  publish();
  return { ...base, center, variants, entries, publish };
}

it('binds shared responsive candidates to both indexes, the publication and the original PNGs', async () => {
  const { read, files, center, variants, illustration, publish, entries } = await optimized();
  const images = () => centerFor('en', read)(item)!.images;
  const urls = () => images().illustration?.variants.map((v) => v.webp);
  const approved = variants.slice(0, 2).map((v) => v.path);
  expect(urls()).toEqual(approved);
  expect(centerFor('zh', read)(item)!.images.illustration).toEqual(images().illustration);
  expect(images().illustration?.variants.map((v) => v.source)).toEqual(illustration.map((i) => i.sha256));
  expect(images().icon?.variants.map((v) => v.webp)).toEqual([undefined, undefined]);
  expect(images().banner?.variants[0].webp).toBe(variants[2].path);
  for (const invalid of [
    { schemaVersion: 2 },
    { center: { ...center, zh: '0'.repeat(64) } },
    { entries: [...entries, entries[0]] },
    { entries: entries.toReversed() },
    { entries: entries.map((e) => ({ ...e, path: 'https://elsewhere.invalid/asset.webp' })) },
    { entries: entries.map((e) => ({ ...e, role: 'preview' })) },
    { entries: entries.map((e) => ({ ...e, height: e.height + 1 })) },
    { entries: entries.filter((e) => e.png !== illustration[0].sha256) },
    { entries: entries.map((e) => ({ ...e, png: '0'.repeat(64) })) },
  ]) {
    publish(invalid);
    expect(urls()).toEqual([undefined, undefined]);
  }
  publish();
  files.set(artRoot + 'index.json', Buffer.from('\n'));
  expect(urls()).toEqual([undefined, undefined]);
  publish();
  files.set(root + 'zh/index.json', Buffer.from('{}'));
  expect(urls()).toEqual([undefined, undefined]);
  files.set('/publication.json', json({ center }));
  expect(images().illustration?.variants.map((v) => v.src)).toEqual(illustration.map((i) => i.path));
});

it('rejects tampering, duplicate scales, stale headers and corrupt fallback bytes independently', async () => {
  const { files, read, variants, illustration, color, attach } = await optimized();
  const images = () => centerFor('en', read)(item)!.images;
  files.set(variants[0].path, Buffer.alloc(variants[0].entry.bytes));
  expect(images().illustration?.variants.map((v) => v.webp)).toEqual([undefined, undefined]);
  expect(images().banner?.variants[0].webp).toBe(variants[2].path);
  files.delete(illustration[0].path);
  expect(images().illustration?.variants.map((v) => v.webp)).toEqual([variants[1].path]);
  color.push(color[0]);
  expect(images().icon?.variants.map((v) => v.scale)).toEqual([2]);
  color.pop();
  const png = read(color[0].path);
  const broken = Buffer.from(png);
  broken[broken.length - 13] ^= 1;
  for (const bytes of [broken, png.subarray(0, 24), Buffer.concat([png, Buffer.from('trailing')])]) {
    Object.assign(color[0], attach(bytes));
    expect(images().icon?.variants.map((v) => v.scale)).toEqual([2]);
  }
  Object.assign(color[1], { url: color[1].path });
  expect(images().icon).toBeUndefined();
});
