// Run after the CLI dry run, before acquiring the deployment credential.
// Re-read the actual staged bytes including _headers (sent as metadata).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { publicFiles } from './public-files.mjs';
import { fileURLToPath } from 'node:url';
import { checkAssetHeaders } from './asset-headers.mjs';
import { checkPublication } from './check-publication.mjs';
import { assetType, bundle } from './static-version.mjs';

export function checkWorker(dist, assets, preview = false) {
  const paths = publicFiles(dist).sort();
  assert.deepEqual(publicFiles(assets).sort(), paths, 'Worker file list differs');
  checkAssetHeaders(readFileSync(assets + '/_headers', 'utf8'));
  for (const path of paths) {
    // Preview has no publication record, but must still catch file types
    // that the production bundle would reject before any upload.
    if (preview && path !== '_headers') assetType(path);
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
