// Run against public/, dist/ and the exact Worker version before activation.
// The deployment record covers both indexes and, transitively, every
// referenced byte. Nothing here grants an installation or updates a registry.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { compare, sha } from './upstream/mac.mjs';

const identity = ['id', 'ownerID', 'repositoryID', 'version', 'commit', 'digest', 'minAidesVersion'];
const same = (a, b) => identity.every((field) => a[field] === b[field]);
const base = 'component-center/v1/';
const imageSizes = {
  color: [72, 72, 128 * 1024],
  mono: [24, 24, 128 * 1024],
  illustration: [128, 128, 384 * 1024],
  banner: [896, 256, 3 * 1024 * 1024],
};

export function checkCenter(folder, hashes, facts) {
  const seen = new Set();
  const expected = new Set();
  const byVersion = new Map(facts.map((f) => [f.id + '@' + f.version, f]));
  const indexes = [];
  function resource(name, hash, limit, bytes) {
    const path = join(folder, base, name);
    const stat = lstatSync(path);
    assert(stat.isFile() && stat.size > 0 && stat.size <= limit, 'Invalid Center resource size');
    if (bytes !== undefined) assert.equal(stat.size, bytes, 'Center byte count differs');
    const buffer = readFileSync(path);
    assert.equal(sha(buffer), hash, 'Center digest differs');
    expected.add(name);
    return buffer;
  }
  function object(ref, kind) {
    const png = kind === 'assets';
    assert.match(ref.sha256, /^[a-f0-9]{64}$/);
    const name = kind + '/' + ref.sha256 + (png ? '.png' : '.json');
    assert.equal(ref.path, '/' + base + name, 'Unexpected Center object path');
    assert(Number.isSafeInteger(ref.bytes));
    return resource(name, ref.sha256, png ? 3 * 1024 * 1024 : 512 * 1024, ref.bytes);
  }
  for (const locale of ['en', 'zh']) {
    const index = JSON.parse(resource(locale + '/index.json', hashes[locale], 2 * 1024 * 1024));
    assert(index.schemaVersion === 1 && index.locale === locale);
    const ids = new Set();
    for (const row of index.entries) {
      const fact = byVersion.get(row.id + '@' + row.version);
      assert(
        fact && same(fact, row) && !fact.withdrawn && !fact.paused && !ids.has(row.id),
        'Unverified Center identity',
      );
      ids.add(row.id);
      const detail = JSON.parse(object(row.detail, 'details'));
      assert(
        detail.schemaVersion === 1 && detail.locale === locale && same(detail, row),
        'Center detail mismatch',
      );
      let previous;
      for (const revision of detail.history) {
        const record = byVersion.get(row.id + '@' + revision.version);
        assert(
          record &&
            !record.withdrawn &&
            !record.paused &&
            record.ownerID === row.ownerID &&
            record.repositoryID === row.repositoryID &&
            record.minAidesVersion === revision.minAidesVersion,
          'Unexpected Center history',
        );
        assert(!previous || compare(previous, revision.version) > 0);
        previous = revision.version;
        if (revision.releaseURL)
          assert.equal(
            revision.releaseURL,
            'https://github.com/Aides-Project/comp-' + row.id + '/releases/tag/v' + revision.version,
          );
      }
      for (const [kind, refs] of Object.entries(row.assets)) {
        const [width, height, cap] = imageSizes[kind];
        const scales = new Set();
        for (const ref of refs) {
          assert.deepEqual(Object.keys(ref).sort(), ['bytes', 'height', 'path', 'scale', 'sha256', 'width']);
          assert(
            Number.isSafeInteger(ref.bytes) && ref.bytes > 0 && ref.bytes <= cap,
            'Invalid PNG byte count',
          );
          assert([1, 2].includes(ref.scale) && !scales.has(ref.scale));
          scales.add(ref.scale);
          assert(ref.width === width * ref.scale && ref.height === height * ref.scale);
          const signature = [ref.path, ref.bytes, ref.sha256, ref.width, ref.height].join(' ');
          if (seen.has(signature)) continue;
          const png = object(ref, 'assets');
          assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
          assert(png.readUInt32BE(16) === ref.width && png.readUInt32BE(20) === ref.height);
          seen.add(signature);
        }
      }
    }
    assert(index.daily.every((id) => ids.has(id)) && index.features.every((feature) => ids.has(feature.id)));
    for (const topic of index.topics)
      assert(topic.members.includes(topic.imageID) && topic.members.every((id) => ids.has(id)));
    indexes.push(index.entries.map((item) => [...identity.map((k) => item[k]), item.assets]));
  }
  assert.deepEqual(indexes[0], indexes[1], 'Center locales disagree');
  for (const name of readdirSync(join(folder, base), { recursive: true })) {
    const stat = lstatSync(join(folder, base, name));
    if (!stat.isDirectory()) assert(expected.has(name), 'Unexpected Center file');
  }
}
