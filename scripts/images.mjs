import { existsSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { publicFiles } from './public-files.mjs';

publicFiles('dist');
// OAuth consent screens use a square PNG of the same mark as the website.
await sharp('dist/brand/mark.svg').resize(512, 512).png().toFile('dist/brand/mark.png');

const dir = 'dist/screenshots/';
if (existsSync(dir))
  for (const file of readdirSync(dir)) {
    if (!/^[a-z]+(?:-[a-z]+)*\.webp$/.test(file)) continue;
    const image = sharp(dir + file);
    const { width } = await image.metadata();
    for (const target of [640, 1160]) {
      if (target >= width) continue;
      await image
        .clone()
        .resize({ width: target })
        .webp({ quality: 88 })
        .toFile(dir + file.replace('.webp', '-' + target + '.webp'));
    }
  }
