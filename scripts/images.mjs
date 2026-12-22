import { existsSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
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
