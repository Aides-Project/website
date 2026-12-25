// Compatibility evidence only. The reviewed Mac publisher checks both signatures in
// scripts/macos/deliver/bridge.mjs at the commit below. This reader has no write path.
import assert from 'node:assert/strict';
import { feed, oldBase, publicKey, repository, sha, verifyDMG } from './upstream/mac.mjs';

export const reviewedClient = Object.freeze({
  version: '0.8.1',
  build: 19,
  releaseID: 495257697,
  commit: '56ff4762f82e6a7653235e8e19582ca75119c68b',
  bytes: 92166591,
  appcastBytes: 1406,
  digest: '2efb4fb0980f50420b3bc906476daa7ad69c64552570ff62cd67464d8a4c7b94',
  appcast: 'e1e60523987d6627c6e1dc762bf267263223a2fb61ba15375e8457a6f214db9a',
});
const root = '/repos/' + repository;
const hosts = new Set([
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
]);

// GitHub redirects asset requests to temporary URLs. Never attach the API token,
// use an API-provided download destination or persist a signed redirect.
async function asset(request, name, size, signal) {
  let url = new URL(oldBase + 'latest/download/' + name);
  for (let hop = 0; hop < 5; ++hop) {
    assert(
      url.protocol === 'https:' && !url.username && !url.password && !url.port && hosts.has(url.hostname),
    );
    const response = await request(url.href, { redirect: 'manual', credentials: 'omit', signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      assert(location);
      url = new URL(location, url);
      continue;
    }
    if (response.status !== 200 || Number(response.headers.get('content-length')) > size) {
      await response.body?.cancel();
      throw Error('Unavailable GitHub asset');
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      assert(length <= size);
      chunks.push(chunk);
    }
    assert.equal(length, size);
    return Buffer.concat(chunks);
  }
  throw Error('Too many GitHub redirects');
}

export async function verifyGitHubClient(api, request = fetch, pin = reviewedClient, key = publicKey) {
  const { version, bytes, digest, appcast, commit, releaseID, build } = pin;
  const name = 'Aides-' + version + '-arm64.dmg';
  const download = oldBase + 'download/' + version + '/';
  const notes = oldBase + 'tag/' + version;
  const sums = Buffer.from(digest + '  ' + name + '\n');
  const repo = await api.json(root);
  assert(repo.id === 1467282281 && repo.owner.id === 368857922 && repo.full_name === repository);
  assert(repo.private === false && repo.archived === false && repo.fork === false && repo.disabled === false);
  async function head() {
    const tag = await api.json(root + '/git/ref/tags/' + version);
    assert(tag.ref === 'refs/tags/' + version && tag.object.type === 'commit' && tag.object.sha === commit);
    const release = await api.json(root + '/releases/latest');
    assert(release.id === releaseID && release.tag_name === version && release.html_url === notes);
    assert(release.draft === false && release.prerelease === false && release.assets.length === 3);
    function check(file, hash, size) {
      const matches = release.assets.filter((item) => item.name === file);
      assert.equal(matches.length, 1);
      const [item] = matches;
      assert(item.state === 'uploaded' && item.browser_download_url === download + file);
      assert(item.size === size && item.digest === 'sha256:' + hash);
    }
    check(name, digest, bytes);
    check('SHA256SUMS.txt', sha(sums), sums.length);
    check('appcast.xml', appcast, pin.appcastBytes);
  }
  await head();
  const signal = AbortSignal.timeout(90000);
  const xml = await asset(request, 'appcast.xml', pin.appcastBytes, signal);
  assert.equal(sha(xml), appcast);
  const info = feed(xml, key);
  assert(info.version === version && info.build === build && info.size === bytes && info.system === '15.0');
  assert(info.url === download + name && info.notes === notes);
  assert((await asset(request, 'SHA256SUMS.txt', sums.length, signal)).equals(sums));
  const image = await asset(request, name, bytes, signal);
  assert.equal(sha(image), digest);
  verifyDMG(info, image, key);
  await head();
  return pin;
}

// The deployment check and the live readback must agree on the same proof.
// Never combine the two sources or trust a version from the display snapshot.
export function clientVersion(source, latest, publication) {
  const proof = publication?.githubClient;
  if (proof !== undefined) {
    assert(!publication.software && !latest && publication.registryV2 && source.catalog?.schemaVersion === 2);
    assert.deepEqual(proof, reviewedClient);
    assert.equal(source.githubClient, proof.version);
    return proof.version;
  }
  assert.equal(source.githubClient, undefined);
  return latest;
}
