// Shared by the static-page adapter and the publication gate. The caller
// verifies the manifest digest before using an entry to select a file.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const hash = /^[0-9a-f]{64}$/;
const limits = { banner: [896, 256, 3 * 1024 * 1024], illustration: [128, 128, 384 * 1024] };
export const manifestLimit = 1024 * 1024;
export const artworkKey = ({ png, kind, scale, role }) => [png, kind, scale, role].join('/');

function exact(value, fields) {
  assert(value && typeof value === 'object' && !Array.isArray(value));
  assert(Object.keys(value).length === fields.length && fields.every((key) => Object.hasOwn(value, key)));
}

export function parseArtwork(bytes, center) {
  assert(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= manifestLimit);
  // No accepted field or value contains a delimiter or an escape. Bound
  // nesting before parsing, including on an otherwise invalid document.
  let depth = 0,
    quoted = false;
  for (const byte of bytes) {
    assert(byte !== 92);
    if (byte === 34) quoted = !quoted;
    if (quoted) continue;
    if (byte === 123 || byte === 91) assert(++depth <= 4);
    else if (byte === 125 || byte === 93) assert(--depth >= 0);
  }
  const document = JSON.parse(bytes);
  // Exact compact wire form also rejects duplicate and escaped duplicate
  // members, numeric coercions (1.0, 1e0) and trailing content.
  assert(bytes.equals(Buffer.from(JSON.stringify(document) + '\n')));
  exact(document, ['schemaVersion', 'center', 'entries']);
  exact(document.center, ['en', 'zh']);
  assert.equal(document.schemaVersion, 1);
  assert.match(document.center.en, hash);
  assert.match(document.center.zh, hash);
  assert.deepEqual(document.center, center, 'Artwork indexes differ');
  assert(Array.isArray(document.entries) && document.entries.length <= 4096);
  let previous = '';
  const outputs = new Map();
  for (const entry of document.entries) {
    exact(entry, ['png', 'kind', 'scale', 'role', 'format', 'sha256', 'bytes', 'width', 'height']);
    const { png, kind, scale, role, format, sha256, bytes, width, height } = entry;
    assert.match(png, hash);
    assert.match(sha256, hash);
    assert(kind === 'banner' || kind === 'illustration');
    assert(scale === 1 || scale === 2);
    assert(role === 'final' && format === 'webp');
    const [w, h, cap] = limits[kind];
    assert(width === scale * w && height === scale * h);
    assert(Number.isSafeInteger(bytes) && bytes > 0 && bytes <= cap);
    const key = artworkKey(entry);
    assert(previous < key, 'Unsorted or duplicate artwork');
    previous = key;
    const spec = [bytes, width, height].join('/');
    assert(!outputs.has(sha256) || outputs.get(sha256) === spec, 'Conflicting artwork output');
    outputs.set(sha256, spec);
  }
  return document;
}

// The encoder emits one VP8 (opaque banner) or VP8L chunk. No optional
// chunks, extended containers, animation, metadata or trailing bytes.
// Pixel decoding is also required before admitting a new reviewed output.
export function checkWebP(bytes, entry) {
  assert(Buffer.isBuffer(bytes) && bytes.length === entry.bytes && bytes.length >= 26);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, 'WebP digest differs');
  assert(bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP');
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  const size = bytes.readUInt32LE(16);
  assert(size + 20 + (size & 1) === bytes.length && (!(size & 1) || bytes.at(-1) === 0));
  const type = bytes.toString('latin1', 12, 16);
  if (type === 'VP8L') {
    assert(size > 5 && bytes[20] === 0x2f);
    const flags = bytes.readUInt32LE(21);
    assert.equal(flags >>> 29, 0);
    assert.equal((flags & 0x3fff) + 1, entry.width);
    assert.equal(((flags >>> 14) & 0x3fff) + 1, entry.height);
  } else {
    assert(type === 'VP8 ' && entry.kind === 'banner' && size > 10);
    const frame = bytes.readUIntLE(20, 3);
    assert((frame & 0x19) === 0x10 && (frame >>> 5) + 10 <= size);
    assert.equal(bytes.readUIntBE(23, 3), 0x9d012a);
    assert.equal(bytes.readUInt16LE(26), entry.width);
    assert.equal(bytes.readUInt16LE(28), entry.height);
  }
}
