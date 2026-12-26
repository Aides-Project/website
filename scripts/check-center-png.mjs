import { crc32, inflateSync } from 'node:zlib';

// Only accept the static RGB/RGBA raster subset emitted by center-art.mjs.
// Bound inflation by the exact row size before allocating any decoded data.
export function staticPNG(bytes, width, height, alpha) {
  const channels = alpha ? 4 : 3;
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length < 45 ||
    bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
    bytes.readUInt32BE(16) !== width ||
    bytes.readUInt32BE(20) !== height ||
    bytes[24] !== 8 ||
    bytes[25] !== (alpha ? 6 : 2) ||
    bytes.readUIntBE(26, 3) !== 0
  )
    return false;
  // Callers cap file bytes and check dimensions against the kind and scale.
  // Coalesce IDAT without retaining an object per chunk.
  const compressed = Buffer.alloc(bytes.length);
  let size = 0;
  let density = false;
  let started = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + length + 8;
    if (end + 4 > bytes.length || crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end))
      return false;
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    if (offset === 8) {
      if (type !== 'IHDR' || length !== 13) return false;
    } else if (type === 'pHYs') {
      if (density || started || length !== 9 || bytes[end - 1] > 1) return false;
      density = true;
    } else if (type === 'IDAT') {
      started = true;
      size += bytes.copy(compressed, size, offset + 8, end);
    } else if (type === 'IEND') {
      if (length || end + 4 !== bytes.length || !size) return false;
      const row = width * channels + 1;
      try {
        const { buffer: pixels, engine } = inflateSync(compressed.subarray(0, size), {
          maxOutputLength: row * height,
          info: true,
        });
        if (engine.bytesWritten !== size || pixels.length !== row * height) return false;
        for (let y = 0; y < height; y++) if (pixels[y * row] > 4) return false;
        return true;
      } catch {
        return false;
      }
    } else return false;
    offset = end + 4;
  }
  return false;
}
