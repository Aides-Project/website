// Run after the CLI dry run, before acquiring the deployment credential.
// Re-read the actual staged bytes including _headers (sent as metadata).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkAssetHeaders } from './asset-headers.mjs';
import { checkPublication } from './check-publication.mjs';
import { bundle } from './static-version.mjs';

export function checkWorker(dist, assets, preview = false) {
  const list = (root) =>
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => !entry.isDirectory())
      .map((entry) => {
        assert(entry.isFile(), 'Unexpected Worker input ' + entry.name);
        return relative(root, resolve(entry.parentPath, entry.name));
      })
      .sort();
  const paths = list(dist);
  assert.deepEqual(list(assets), paths, 'Worker file list differs');
  checkAssetHeaders(readFileSync(assets + '/_headers', 'utf8'));
  for (const path of paths) {
    const data = readFileSync(resolve(dist, path));
    assert(data.equals(readFileSync(resolve(assets, path))), 'Worker changed ' + path);
  }
  if (preview) return;
  const release = checkPublication(assets);
  assert.equal(release.digest, checkPublication(dist).digest);
  const { manifest } = bundle(assets);
  console.log('Verified', Object.keys(manifest).length, 'Worker assets for', release.digest);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  checkWorker('dist', '.cloudflare/output/v1/workers/default/assets', process.env.AIDES_PREVIEW === '1');
}
