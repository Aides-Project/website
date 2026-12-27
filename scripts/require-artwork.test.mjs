import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { artworkPolicy, requireArtwork } from './require-artwork.mjs';
import lock from './center-art-lock.json' with { type: 'json' };
import decisions from './artwork-decisions.json' with { type: 'json' };

test('a partial projection cannot define its own publication requirements', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'coverage-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const { id, repositoryID } = lock.components.find((pin) => decisions.entries.some((d) => d.id === pin.id));
  const entry = { id, repositoryID, ownerID: lock.ownerID, version: '1.0.0', digest: 'a'.repeat(64) };
  const choices = decisions.entries.filter((d) => d.id === id);
  const assets = {};
  for (const kind of ['color', 'mono', 'illustration', 'banner']) {
    assets[kind] = [1, 2].map((scale) => ({
      scale,
      sha256: choices.find((d) => d.kind === kind && d.scale === scale)?.png || 'f'.repeat(64),
    }));
  }
  const row = { ...entry, assets };
  const save = (path, entries) => {
    mkdirSync(join(folder, path), { recursive: true });
    writeFileSync(join(folder, path, 'index.json'), JSON.stringify({ entries }));
  };
  const index = 'component-center/v1/en',
    webp = 'component-artwork/v1';
  save(index, [row]);
  save(webp, choices);
  const run = (extra = {}) => requireArtwork(folder, [entry], { artwork: true, ...extra });
  run();
  save(webp, choices.slice(1));
  assert.throws(() => run(), /\.webp/);
  assert.throws(() => run({ artwork: undefined }), /\.webp/);
  run({ disabled: true, artwork: undefined });
  save(webp, choices);
  assets.mono.pop();
  assets.color = [];
  save(index, [row]);
  assert.throws(() => run(), /color\/1x.png.*color\/2x.png.*mono\/2x.png/);
  save(index, []);
  assert.throws(() => run(), /record/);
  const warnings = [];
  run({ withdrawal: true, warn: (s) => warnings.push(s) });
  assert.match(warnings[0], /withdrawal/);
  requireArtwork(folder, []);
  requireArtwork(folder, [{ ...entry, withdrawn: true }]);
});

test('only actual removals, unavailable prior membership on a catalog transition or new restrictions take precedence', () => {
  const entry = { id: 'test', repositoryID: 123, digest: 'a'.repeat(64) };
  const previous = { entries: [entry], presentation: { test: {} } };
  const active = { entries: [entry] };
  assert.equal(artworkPolicy(active, [], previous, true).withdrawal, false);
  assert.equal(artworkPolicy(active, [], undefined, false).withdrawal, false);
  assert.equal(artworkPolicy(active, [], undefined, true).withdrawal, true);
  assert.equal(artworkPolicy({ entries: [] }, [], previous, true).withdrawal, true);
  for (const key of ['paused', 'withdrawn']) {
    const restricted = [{ ...entry, [key]: true }];
    assert.deepEqual(artworkPolicy(active, restricted, previous, false), { current: [], withdrawal: true });
    assert.equal(
      artworkPolicy(active, restricted, { ...previous, entries: restricted }, false).withdrawal,
      false,
    );
  }
});

test('a generic glyph or another component image cannot replace a projected image', async () => {
  const { verifyPictures } = await import('./verify-marketplace.mjs');
  const { parseHTML } = await import('linkedom');
  const page = (path) =>
    parseHTML(
      '<span class="component-glyph"><picture data-image><img srcset="' +
        path +
        ' 1x, /b.png 2x"></picture></span>',
    ).document;
  const correct = page('/a.png'),
    assets = { color: [{ path: '/a.png' }, { path: '/b.png' }] };
  verifyPictures(correct, correct, assets, '/test');
  assert.throws(() => verifyPictures(page('/wrong.png'), correct, assets, '/test'), /color/);
  assert.throws(() => verifyPictures(correct, parseHTML('<svg></svg>').document, assets, '/test'), /color/);
  assert.throws(() => verifyPictures(correct, correct, { banner: assets.color }, '/test'), /banner/);
});
