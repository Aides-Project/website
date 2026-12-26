import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { iconPreviewSheet, publicImage } from '../../src/lib/public-image';

it('binds tile offsets to reviewed source bytes, excluding duplicates and changed files', async () => {
  const dir = 'public/test-' + randomUUID();
  mkdirSync(dir);
  try {
    async function icon(background: string) {
      const bytes = await sharp({ create: { width: 72, height: 72, channels: 4, background } })
        .png()
        .toBuffer();
      const source = createHash('sha256').update(bytes).digest('hex');
      const src = dir.slice('public'.length) + '/' + source + '.png';
      writeFileSync('public' + src, bytes);
      return publicImage({
        scope: 'public',
        cache: 'immutable',
        kind: 'icon',
        width: 72,
        height: 72,
        variants: [{ width: 72, height: 72, src, source, format: 'png', scale: 1 }],
      })!;
    }
    const first = await icon('#ff0000');
    const second = await icon('#0000ff');
    const stale = await icon('#00ff00');
    writeFileSync('public' + stale.src, 'changed');
    const forged = { ...first };
    const sheet = (await iconPreviewSheet([first, first, undefined, stale, second]))!;
    expect(sheet.src).toBe(
      '/icon-previews/' + createHash('sha256').update(sheet.bytes).digest('hex') + '.webp',
    );
    expect([first, second, stale, forged].map(sheet.offset)).toEqual([0, 100, undefined, undefined]);
    const { data, info } = await sharp(sheet.bytes).raw().toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ width: 14, height: 30, channels: 4 });
    expect([...data.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
    expect(data[14 * 14 * 4 + 3]).toBe(0);
    expect([...data.subarray(-4)]).toEqual([0, 0, 255, 255]);
    expect((await iconPreviewSheet([first]))?.offset(first)).toBe(0);
    expect(await iconPreviewSheet([undefined, stale, forged])).toBeUndefined();
  } finally {
    rmSync(dir, { recursive: true });
  }
});
