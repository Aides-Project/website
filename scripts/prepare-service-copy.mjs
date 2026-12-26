// Offline review aid. Output is a proposed diff, never a catalog or an approval.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import keys from './upstream/keys.json' with { type: 'json' };
import { verify, parseRegistryJSON } from './upstream/registry.mts';
import { serviceBinding } from './service-copy.mjs';
import bindings from './service-copy-keys.json' with { type: 'json' };

export function prepareServiceCopy(pointer, snapshot, review, trusted = keys) {
  assert(pointer.equals(snapshot), 'Snapshot differs from pointer');
  const { registryV2, entries } = review;
  assert.equal(registryV2.schemaVersion, 2);
  const { payload, digest } = verify(pointer, trusted, registryV2, Date.now(), 2);
  assert.equal(digest, registryV2.digest);
  assert.equal(payload.revision, registryV2.revision);
  assert(Array.isArray(entries) && entries.length > 0, 'Select reviewed releases');
  const next = { ...bindings },
    seen = new Set();
  for (const candidate of entries) {
    const item = payload.entries.find((entry) => entry.id === candidate.id);
    assert(item && !seen.has(item.id), 'Missing or repeated recommendation');
    seen.add(item.id);
    const { id, ownerID, repositoryID, version, commit, digest, minAidesVersion } = item;
    assert.deepEqual(candidate, { id, ownerID, repositoryID, version, commit, digest, minAidesVersion });
    const binding = serviceBinding(item);
    assert(binding, 'No matching copy for ' + item.id);
    const { key, identity, text } = binding;
    if (Object.hasOwn(bindings, key))
      assert.equal(bindings[key].identity, identity, 'Release identity changed');
    next[key] = { identity, text };
  }
  return Object.fromEntries(
    Object.keys(next)
      .sort()
      .map((k) => [k, next[k]]),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 5, 'Usage: node scripts/prepare-service-copy.mjs INDEX SNAPSHOT REVIEW');
  const [pointer, snapshot, review] = process.argv.slice(2).map((file) => readFileSync(file));
  console.log(JSON.stringify(prepareServiceCopy(pointer, snapshot, parseRegistryJSON(review)), null, 2));
}
