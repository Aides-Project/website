import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import vectors from '../tests/artwork-vectors.json' with { type: 'json' };
import { checkCenter } from './check-center.mjs';
import { sha } from './upstream/mac.mjs';

const index = JSON.parse(vectors.valid);
function file(hash) {
  const bytes = Buffer.from(vectors.files[hash], 'base64');
  assert.equal(sha(bytes), hash);
  return bytes;
}

test('both synthetic v1 projections still pass the original Center checks without WebP', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'center-vectors-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'component-center/v1');
  for (const sub of ['en', 'zh', 'details', 'assets']) mkdirSync(join(dir, sub), { recursive: true });
  for (const [locale, raw] of Object.entries(vectors.center)) {
    assert(['en', 'zh'].includes(locale));
    writeFileSync(join(dir, locale, 'index.json'), raw);
    const [row] = JSON.parse(raw).entries;
    const hash = row.detail.sha256;
    writeFileSync(join(dir, 'details', hash + '.json'), file(hash));
    for (const ref of Object.values(row.assets).flat()) {
      writeFileSync(join(dir, 'assets', ref.sha256 + '.png'), file(ref.sha256));
    }
  }
  checkCenter(root, index.center, [vectors.fact]);
});

test('the lossless fixtures preserve the exact v1 pixels including partial transparency', async () => {
  const { assets } = JSON.parse(vectors.center.en).entries[0];
  assert.equal(index.entries.length, 2);
  assert.equal(assets.color.length, 1);
  for (const row of index.entries) {
    assert(['illustration', 'banner'].includes(row.kind));
    const ref = assets[row.kind].find((item) => item.scale === row.scale);
    assert.equal(row.png, ref.sha256);
    const webp = file(row.sha256);
    assert.equal(webp.length, row.bytes);
    const { data, info } = await sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, ref.width);
    assert.equal(info.height, ref.height);
    const png = await sharp(file(row.png)).ensureAlpha().raw().toBuffer();
    assert(data.equals(png));
    if (row.kind === 'illustration') {
      assert.deepEqual([data[3], data[4 * 64 + 3], data[4 * 127 + 3]], [0, 128, 255]);
    }
  }
});
