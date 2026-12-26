// Run only after visual review. Require the hashes of both images actually
// compared, so a source or encoder change cannot silently mint new approvals.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { artworkToolchain, encodeArtwork } from './artwork-codec.mjs';
import lock from './center-art-lock.json' with { type: 'json' };
import { renderCenterArt } from './center-art.mjs';

const digest = (data) => createHash('sha256').update(data).digest('hex');
const key = ({ id, kind, scale }) => [id, kind, scale].join('/');
const compare = (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

export async function lockArtwork(choices, cacheDir) {
  assert(Array.isArray(choices) && choices.length <= 4096);
  assert.equal(new Set(choices.map(key)).size, choices.length, 'Duplicate review');
  const entries = [];
  const reviewed = new Map();
  let previous, variants;
  for (const choice of choices.toSorted(compare)) {
    assert.deepEqual(Object.keys(choice).sort(), ['id', 'kind', 'mode', 'png', 'scale', 'sha256']);
    const { id, kind, scale, png, mode, sha256 } = choice;
    assert(['illustration', 'banner'].includes(kind) && [1, 2].includes(scale));
    const pins = lock.components.filter((p) => p.id === id);
    assert.equal(pins.length, 1);
    const source = pins[0].sha256[kind];
    assert.match(source, /^[a-f0-9]{64}$/);
    if (previous !== source) {
      const file = join(cacheDir, source);
      const info = await lstat(file);
      assert(info.isFile() && info.size <= 3 * 1024 * 1024);
      const bytes = await readFile(file);
      assert.equal(digest(bytes), source);
      variants = await renderCenterArt(kind, bytes);
      previous = source;
    }
    const { asset, data } = variants.find((v) => v.asset.scale === scale);
    assert.equal(asset.sha256, png, 'Review PNG changed for ' + key(choice));
    const identity = [png, kind, scale].join('/');
    if (reviewed.has(identity))
      assert.deepEqual(reviewed.get(identity), { mode, sha256 }, 'Conflicting reviews for a shared PNG');
    reviewed.set(identity, { mode, sha256 });
    const candidate = await encodeArtwork(data, mode);
    assert.equal(digest(candidate), sha256, 'Review WebP changed for ' + key(choice));
    assert(candidate.length < data.length, 'Keep PNG when WebP does not save bytes');
    entries.push({ id, kind, scale, source, png, mode, format: 'webp', sha256, bytes: candidate.length });
  }
  return { schemaVersion: 1, toolchain: artworkToolchain, entries };
}

if (import.meta.main) {
  const [, , review, cacheDir = '.center-art-cache'] = process.argv;
  assert(review, 'Usage: node scripts/lock-artwork.mjs choices.json [source-cache]');
  const decisions = await lockArtwork(JSON.parse(await readFile(review, 'utf8')), cacheDir);
  const output = new URL('artwork-decisions.json', import.meta.url);
  const tmp = new URL(output.href + '.' + randomUUID());
  try {
    await writeFile(tmp, JSON.stringify(decisions, null, 2) + '\n', { flag: 'wx' });
    await rename(tmp, output);
  } finally {
    await rm(tmp, { force: true });
  }
}
