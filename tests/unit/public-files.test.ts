import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { checkCenter } from '../../scripts/check-center.mjs';
import { publicFiles, readPublicFile } from '../../scripts/public-files.mjs';
import { centerFor } from '../../src/lib/component-center';
import type { Component } from '../../src/lib/delivery';
import { screenshot, tinyPreview } from '../../src/lib/public-image';
import vectors from '../artwork-vectors.json';

const item = { ...vectors.fact, repository: 'Aides-Project/comp-' + vectors.fact.id } as Component;
const files: Record<string, string> = vectors.files;
const { center, entries } = JSON.parse(vectors.valid);
const illustration = entries.find((entry: { kind: string }) => entry.kind === 'illustration');
const original = JSON.parse(vectors.center.en).entries[0];
const v1 = 'public/component-center/v1';
const optional = 'public/component-artwork/v1';

function fixture() {
  const write = (path: string, data: string | Buffer) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  };
  for (const [lang, index] of Object.entries(vectors.center)) {
    write(v1 + '/' + lang + '/index.json', index);
    const row = JSON.parse(index).entries[0];
    for (const ref of [row.detail, ...Object.values(row.assets).flat()])
      write('public' + ref.path, Buffer.from(files[ref.sha256], 'base64'));
  }
  const bytes = Buffer.from(files[illustration.sha256], 'base64');
  write('public/screenshots/demo.webp', bytes);
  write(optional + '/assets/' + illustration.sha256 + '.webp', bytes);
  write(optional + '/index.json', vectors.valid);
  const artwork = createHash('sha256').update(vectors.valid).digest('hex');
  write('public/publication.json', JSON.stringify({ center, artwork }));
}

// Keep the exact approved bytes. Only the path to them changes.
async function linked(path: string, inspect: () => unknown) {
  const external = resolve('external');
  renameSync(path, external);
  symlinkSync(external, path);
  try {
    expect(() => publicFiles('public'), path).toThrow(/Invalid public/);
    await inspect();
  } finally {
    unlinkSync(path);
    renameSync(external, path);
  }
}

it('rejects links at every public path level before copying, publishing or embedding bytes', async () => {
  const cwd = process.cwd();
  const scratch = mkdtempSync(join(tmpdir(), 'public-inputs-'));
  process.chdir(scratch);
  try {
    fixture();
    const page = () => centerFor('en')(item);
    const check = () => checkCenter('public', center, [item]);
    const image = page()!.images.illustration!;
    check();
    expect(page()?.usage).toBe('Example');
    expect(await tinyPreview(image)).toMatch(/^data:image\/webp/);
    expect(await screenshot('demo')).toBeDefined();
    expect(page()?.images.illustration?.variants[0].webp).toContain(illustration.sha256);

    for (const path of ['public', 'public/component-center', v1, v1 + '/en', v1 + '/en/index.json'])
      await linked(path, async () => {
        expect(check).toThrow(/Invalid public/);
        expect(page()).toBeUndefined();
        if (!path.startsWith(v1 + '/en')) expect(await tinyPreview(image)).toBeUndefined();
      });
    for (const path of [v1 + '/details', 'public' + original.detail.path])
      await linked(path, () => {
        expect(check).toThrow(/Invalid public/);
        expect(page()?.usage).toBeUndefined();
        expect(page()?.images.illustration).toBeDefined();
      });
    for (const path of [v1 + '/assets', 'public' + original.assets.illustration[0].path])
      await linked(path, async () => {
        expect(check).toThrow(/Invalid public/);
        expect(page()?.images.illustration).toBeUndefined();
        expect(page()?.usage).toBe('Example');
        expect(await tinyPreview(image)).toBeUndefined();
      });
    for (const path of [
      'public/publication.json',
      v1 + '/zh/index.json',
      'public/component-artwork',
      optional,
      optional + '/index.json',
      optional + '/assets',
      optional + '/assets/' + illustration.sha256 + '.webp',
    ])
      await linked(path, () => {
        const variant = page()?.images.illustration?.variants[0];
        expect(variant?.src).toBe(original.assets.illustration[0].path);
        expect(variant?.webp).toBeUndefined();
      });
    for (const path of ['public/screenshots', 'public/screenshots/demo.webp'])
      await linked(path, async () => expect(await screenshot('demo')).toBeUndefined());
    for (const path of ['../public/publication.json', '/publication.json', './publication.json'])
      expect(() => readPublicFile('public', path, 1024)).toThrow(/Invalid public/);
    check();
  } finally {
    process.chdir(cwd);
    rmSync(scratch, { recursive: true, force: true });
  }
});
