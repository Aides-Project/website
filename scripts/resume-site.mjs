import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Immutable publication from release-50012578660-1, independently matched to
// the last public response. A different deployment, including a rollback to
// the same version, cannot use this recovery.
const prior = {
  commit: '9820146a6f31f093d88eb6a2c612d068449eda4a',
  specifications: '85825e0a2c09f1f55bbec3be90db24d296250c60',
  registry: {
    revision: 1,
    digest: 'b1e97dfc4215eaa49d7ac545e514b874220be3b03c8c64b62103428df3c9dee5',
  },
  notes: '2957739d211142e2beb156ab90ebc74bb76fcd742917a5e90c43d5a9432422bb',
  digest: '886db6d648a9eecfd8e3a4af1d87844c0c192d114adada3a4d6340aac9170f34',
};
export async function verifyMaintenance() {
  const env = process.env;
  assert.equal(env.GITHUB_REPOSITORY_ID, '1500348409');
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.GITHUB_REF_PROTECTED, 'true');
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(env.SITE_LIVE, 'true');
  assert.equal(env.DEPLOY_ENABLED, 'true');
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  assert(/^[0-9a-f]{32}$/.test(account) && env.CLOUDFLARE_API_TOKEN);
  const path =
    'https://api.cloudflare.com/client/v4/accounts/' + account + '/workers/scripts/aides-website/deployments';
  const response = await fetch(path, {
    headers: { Authorization: 'Bearer ' + env.CLOUDFLARE_API_TOKEN },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, 200);
  const { success, result } = await response.json();
  assert(success);
  const [live, previous] = result.deployments;
  assert.equal(live.id, '51e1fcd0-b0e6-447d-937d-3d1b8df7153f');
  assert.equal(previous.id, '979652ae-433d-40e3-90ff-155f9992466d');
  for (const [deployment, version] of [
    [live, '0ea8e2ce-e0c9-42fd-b5ab-fe7071dee07b'],
    [previous, '3a377bea-cd79-4a36-96ab-d5edcb45a9f1'],
  ]) {
    assert.deepEqual(
      deployment.versions.map((v) => [v.version_id, v.percentage]),
      [[version, 100]],
    );
  }
  const page = await fetch('https://aides.dev/publication.json', {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(page.status, 503);
  assert.match(page.headers.get('cache-control') ?? '', /no-store/);
  assert.equal((await page.text()).trim(), 'Service temporarily unavailable.');
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verifyMaintenance();
  const bytes = JSON.stringify(prior, null, 2) + '\n';
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    '090afd393cd6b2df45a2136e35812d0b1547778cc21b24450ac9656237615bc3',
  );
  writeFileSync('.previous.json', bytes, { flag: 'wx' });
}
