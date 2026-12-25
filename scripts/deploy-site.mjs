import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { checkPublication } from './check-publication.mjs';

const {
  CLOUDFLARE_ACCOUNT_ID: account,
  CLOUDFLARE_API_TOKEN: token,
  INITIAL_WORKER_VERSION: initial,
  SITE_LIVE: live,
} = process.env;
assert.equal(process.env.GITHUB_REPOSITORY_ID, '1500348409');
assert.equal(process.env.GITHUB_REF, 'refs/heads/main');
assert.equal(process.env.GITHUB_REF_PROTECTED, 'true');
assert(/^[0-9a-f]{32}$/.test(account) && token);
const release = checkPublication('dist');
assert.equal(release.digest, checkPublication('public').digest);
const args = ['exec', 'cf', 'deploy', 'dist'];
// A single-Worker token requires an existing Worker. Adopt only the empty,
// unbound reservation approved by an operator, never an existing traffic split.
if (initial && live !== 'true') {
  assert(/^[a-f0-9-]{36}$/.test(initial));
  const inspect = async (resource) => {
    const response = await fetch(
      'https://api.cloudflare.com/client/v4/accounts/' +
        account +
        '/workers/scripts/aides-website/' +
        resource,
      {
        headers: { Authorization: 'Bearer ' + token },
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      },
    );
    assert.equal(response.status, 200, 'Could not inspect ' + resource);
    const { success, result } = await response.json();
    assert(success);
    return result;
  };
  const [{ deployments }, { items }, settings] = await Promise.all(
    ['deployments', 'versions', 'settings'].map(inspect),
  );
  assert.equal(deployments.length, 1);
  assert.deepEqual(
    deployments[0].versions.map(({ version_id, percentage }) => [version_id, percentage]),
    [[initial, 100]],
  );
  assert.deepEqual(
    items.map(({ id }) => id),
    [initial],
  );
  assert.equal(settings.bindings.length, 0);
  args.push('--force');
}
if (live === 'true') {
  const { publishStatic } = await import('./static-version.mjs');
  await publishStatic(account, token, release.digest);
} else {
  execFileSync('pnpm', args, { stdio: 'inherit' });
}
