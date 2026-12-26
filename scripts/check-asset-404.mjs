// Independent read-only zone check. This is deliberately outside the Worker
// publication job. Static asset headers cannot branch on response status.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { revalidate } from './asset-headers.mjs';

const zero = '0'.repeat(64);
const probes = [
  '/component-center/v1/assets/' + zero + '.png',
  '/component-center/v1/details/' + zero + '.json',
  '/component-artwork/v1/assets/' + zero + '.webp',
  '/icon-previews/' + zero + '.webp',
];

function directives(value) {
  return value
    ?.toLowerCase()
    .split(',')
    .map((part) => part.trim())
    .sort();
}

export async function checkAsset404(request, observe = () => {}) {
  const failures = [];
  for (const path of probes) {
    try {
      const response = await request('https://aides.dev' + path, {
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      await response.body?.cancel();
      const cache = response.headers.get('cache-control');
      observe({ path, status: response.status, cache });
      assert.equal(response.status, 404, 'Expected HTTP 404');
      assert.deepEqual(directives(cache), directives(revalidate), 'Unexpected Cache-Control');
    } catch (error) {
      failures.push(path + ' ' + error.message);
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await checkAsset404(fetch, (row) => console.log(JSON.stringify(row)));
}
