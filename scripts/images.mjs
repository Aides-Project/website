import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { publicFiles } from './public-files.mjs';

publicFiles('dist');
// OAuth consent screens use a square PNG of the same mark as the website.
await sharp('dist/brand/mark.svg').resize(512, 512).png().toFile('dist/brand/mark.png');

// Browsers that probe /favicon.ico without parsing the page get the light
// mark. An ICO directory can embed the same 64px PNG without re-encoding it.
const tab = readFileSync('dist/brand/favicon-light-v2.png');
const directory = Buffer.from([0, 0, 1, 0, 1, 0, 64, 64, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 22, 0, 0, 0]);
directory.writeUInt32LE(tab.length, 14);
writeFileSync('dist/favicon.ico', Buffer.concat([directory, tab]));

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
