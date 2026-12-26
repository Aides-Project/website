import { reviewedClient } from './github-client.mjs';
import { checkArtwork } from './component-artwork.mjs';
import { checkCenter } from './check-center.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const digest = (value) => sha(JSON.stringify(value));

// Check the public fallback snapshot against the exact publication that
// describes it. Its contents never supply software or catalog watermarks.
export function checkPublication(folder, commit = process.env.GITHUB_SHA) {
  const bytes = readFileSync(resolve(folder, 'publication.json'));
  assert(bytes.length <= 131072, 'Oversized publication');
  const record = JSON.parse(bytes);
  const { digest: expected, ...fields } = record;
  assert.equal(expected, digest(fields), 'Invalid publication digest');
  assert.match(commit, /^[0-9a-f]{40}$/);
  assert.equal(record.commit, commit, 'Wrong publication commit');
  const snapshot = readFileSync(resolve(folder, 'publication-content.json'));
  assert(snapshot.length <= 16 * 1024 * 1024, 'Oversized presentation snapshot');
  assert.equal(record.content, sha(snapshot), 'Presentation snapshot differs');
  const { notes, presentation, entries } = JSON.parse(snapshot);
  assert(
    Array.isArray(entries) &&
      Array.isArray(notes) &&
      presentation &&
      typeof presentation === 'object' &&
      !Array.isArray(presentation),
  );
  assert.equal(record.notes, digest(notes), 'Application history differs');
  assert.equal(record.presentation, digest(presentation), 'Marketplace history differs');
  if (record.githubClient !== undefined) {
    assert(record.registryV2 && !record.software, 'Unexpected GitHub client channel');
    assert.deepEqual(record.githubClient, reviewedClient, 'Unreviewed GitHub client');
  }
  if (record.center) checkCenter(folder, record.center, entries);
  checkArtwork(folder, record.center, record.artwork);
  return record;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const record = checkPublication(process.argv[2]);
  console.log('Verified publication', record.digest);
}
