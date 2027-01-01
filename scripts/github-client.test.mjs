import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { clientVersion, reviewedClient, verifyGitHubClient } from './github-client.mjs';
import { oldBase, repository, sha } from './upstream/mac.mjs';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const signature = (data) => sign(null, data, privateKey).toString('base64');
const version = '9.8.7';
const name = 'Aides-' + version + '-arm64.dmg';
const download = oldBase + 'download/' + version + '/';
const notes = oldBase + 'tag/' + version;

function fixture({ badImage, badFeed, otherURL, redirect } = {}) {
  const image = Buffer.from('synthetic image');
  const signed = Buffer.from(
    '<rss xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle"><item>' +
      '<sparkle:version>20</sparkle:version><sparkle:shortVersionString>' +
      version +
      '</sparkle:shortVersionString><sparkle:hardwareRequirements>arm64</sparkle:hardwareRequirements>' +
      '<sparkle:minimumSystemVersion>15.0</sparkle:minimumSystemVersion>' +
      '<sparkle:fullReleaseNotesLink>' +
      notes +
      '</sparkle:fullReleaseNotesLink>' +
      '<enclosure url="' +
      (otherURL || download + name) +
      '" length="' +
      image.length +
      '" sparkle:edSignature="' +
      signature(badImage ? Buffer.from('other') : image) +
      '"/></item></rss>\n',
  );
  const xml = Buffer.concat([
    signed,
    Buffer.from(
      '<!-- sparkle-signatures:\nedSignature: ' +
        signature(badFeed ? Buffer.from('other') : signed) +
        '\nlength: ' +
        signed.length +
        '\n-->\n',
    ),
  ]);
  const pin = {
    version,
    build: 20,
    releaseID: 2,
    commit: 'a'.repeat(40),
    bytes: image.length,
    appcastBytes: xml.length,
    digest: sha(image),
    appcast: sha(xml),
  };
  const files = new Map([
    ['appcast.xml', xml],
    [name, image],
    ['SHA256SUMS.txt', Buffer.from(sha(image) + '  ' + name + '\n')],
  ]);
  const repo = {
    id: 1467282281,
    owner: { id: 368857922 },
    full_name: repository,
    private: false,
    archived: false,
    fork: false,
    disabled: false,
  };
  const tag = { ref: 'refs/tags/' + version, object: { type: 'commit', sha: pin.commit } };
  const release = {
    id: 2,
    draft: false,
    prerelease: false,
    tag_name: version,
    html_url: notes,
    assets: [...files].map(([file, data]) => ({
      name: file,
      digest: 'sha256:' + sha(data),
      state: 'uploaded',
      size: data.length,
      browser_download_url: download + file,
    })),
  };
  let reads = 0;
  const api = {
    json: async (path) => {
      if (path === '/repos/' + repository) return repo;
      if (path.endsWith('/git/ref/tags/' + version)) return tag;
      assert(path.endsWith('/releases/latest'));
      reads++;
      return release;
    },
  };
  const request = async (url, options) => {
    assert.equal(options.redirect, 'manual');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.headers, undefined);
    const path = new URL(url);
    if (path.hostname === 'github.com') {
      assert(url.startsWith(oldBase + 'latest/download/'));
      return Response.redirect(redirect || 'https://release-assets.githubusercontent.com' + path.pathname);
    }
    assert.equal(path.hostname, 'release-assets.githubusercontent.com');
    return new Response(files.get(path.pathname.split('/').at(-1)));
  };
  return {
    run: () => verifyGitHubClient(api, request, pin, publicKey),
    files,
    repo,
    tag,
    release,
    pin,
    reads: () => reads,
  };
}

test('the public client requires a pinned release, tag, feed, checksums and signed DMG', async () => {
  const good = fixture();
  assert.deepEqual(await good.run(), good.pin);
  assert.equal(good.reads(), 2);
  for (const option of [
    { badImage: true },
    { badFeed: true },
    { otherURL: 'https://example.org/app.dmg' },
    { redirect: 'https://github.com.example.org/appcast.xml' },
    { redirect: 'http://github.com/appcast.xml' },
    { redirect: 'https://user@github.com/asset' },
    { redirect: oldBase + 'latest/download/appcast.xml' },
  ]) {
    await assert.rejects(fixture(option).run());
  }
});

test('a changed release, replaced asset or moved tag disables native review links', async () => {
  for (const change of [
    (f) => f.repo.id++,
    (f) => (f.repo.archived = true),
    (f) => (f.repo.private = true),
    (f) => f.repo.owner.id++,
    (f) => f.release.id++,
    (f) => (f.release.tag_name = '9.9.0'),
    (f) => (f.release.draft = true),
    (f) => (f.release.prerelease = true),
    (f) => f.release.assets.push(f.release.assets[0]),
    (f) => (f.release.assets[0].digest = 'invalid'),
    (f) => (f.release.assets[0].browser_download_url = 'https://example.org/appcast.xml'),
    (f) => (f.tag.object.sha = '0'.repeat(40)),
    (f) => f.pin.build++,
    (f) => f.files.set(name, Buffer.alloc(f.pin.bytes + 1)),
    (f) => f.files.set(name, Buffer.alloc(f.pin.bytes)),
    (f) => f.files.get('SHA256SUMS.txt').fill(0),
    (f) => f.files.get('appcast.xml').fill(0),
  ]) {
    const f = fixture();
    change(f);
    await assert.rejects(f.run());
  }
  const moved = fixture();
  const read = moved.files.get.bind(moved.files);
  moved.files.get = (key) => {
    if (key === name) moved.tag.object.sha = '0'.repeat(40);
    return read(key);
  };
  await assert.rejects(moved.run());
});

test('only the reviewed v2 proof can supply the GitHub client version, separately from software', () => {
  const source = { catalog: { schemaVersion: 2 }, githubClient: reviewedClient.version };
  const publication = { registryV2: { schemaVersion: 2 }, githubClient: reviewedClient };
  assert.equal(clientVersion(source, null, publication), reviewedClient.version);
  assert.equal(clientVersion({}, null, { notes: '0.8.1' }), null);
  assert.equal(clientVersion({}, '1.0.0', { software: { version: '1.0.0' } }), '1.0.0');
  assert.throws(() => clientVersion(source, null, {}));
  assert.throws(() => clientVersion({ ...source, githubClient: '1.0.0' }, null, publication));
  assert.throws(() => clientVersion(source, '1.0.0', publication));
  assert.throws(() => clientVersion(source, null, { ...publication, software: {} }));
  assert.throws(() =>
    clientVersion(source, null, { ...publication, githubClient: { ...reviewedClient, build: 18 } }),
  );
  assert.throws(() => clientVersion({ ...source, catalog: { schemaVersion: 1 } }, null, publication));
});

test('matching local and published versions cannot reuse the previous GitHub release proof', () => {
  const previous = {
    version: '0.8.1',
    build: 19,
    releaseID: 495257697,
    commit: '56ff4762f82e6a7653235e8e19582ca75119c68b',
    bytes: 92166591,
    appcastBytes: 1406,
    digest: '2efb4fb0980f50420b3bc906476daa7ad69c64552570ff62cd67464d8a4c7b94',
    appcast: 'e1e60523987d6627c6e1dc762bf267263223a2fb61ba15375e8457a6f214db9a',
  };
  const source = { catalog: { schemaVersion: 2 }, githubClient: previous.version };
  const publication = { registryV2: { schemaVersion: 2 }, githubClient: previous };
  assert.throws(() => clientVersion(source, null, publication));
});

test('matching versions cannot reuse the 0.8.6 GitHub proof after upgrading to 0.9.0', () => {
  const previous = {
    version: '0.8.6',
    build: 24,
    releaseID: 499619095,
    commit: 'a9b490af3492370ad3668463efb3f5ad32e3961a',
    bytes: 202222191,
    appcastBytes: 1489,
    digest: 'ec0df8cf2b10ec3ce5be5332f70f698e26273416c813ea6da70a8bd0e3bcd1bd',
    appcast: '2365050d4fa2869bc04160a3a0fd18e7eea3ad947a49b4f40541d359164c3c47',
  };
  const source = { catalog: { schemaVersion: 2 }, githubClient: previous.version };
  const publication = { registryV2: { schemaVersion: 2 }, githubClient: previous };
  assert.throws(() => clientVersion(source, null, publication));
});

test('matching versions cannot reuse the 0.9.0 GitHub proof after upgrading to 0.9.1', () => {
  const previous = {
    version: '0.9.0',
    build: 25,
    releaseID: 504243821,
    commit: '50529623deaf32543729cc03d4740a6b870bd13f',
    bytes: 210795170,
    appcastBytes: 1489,
    digest: '8333e6ee3d7f26ecb47dffab78d698000537527525fdf5ce3a02fd42e8da5b7e',
    appcast: 'bb88cb800e7eb8416272d3aa5bc00cf0ebb79ca34546e67adbf41fc3b79a5293',
  };
  const source = { catalog: { schemaVersion: 2 }, githubClient: previous.version };
  const publication = { registryV2: { schemaVersion: 2 }, githubClient: previous };
  assert.throws(() => clientVersion(source, null, publication));
});

test('matching versions cannot reuse the 0.9.1 GitHub proof after upgrading to 0.9.2', () => {
  const previous = {
    version: '0.9.1',
    build: 26,
    releaseID: 505200050,
    commit: 'b1166ad233dd8adda81d5999d7f21b7bba4a1af0',
    bytes: 211249323,
    appcastBytes: 1489,
    digest: 'b31b591c3c8bf8daecb1f09b80d5998288b0ed33637b10703ba4cf67010ace6c',
    appcast: '08b2c35eb0b616959ea55ce9de2ba8fa43586ad514c21706abf082b1b6f972f5',
  };
  const source = { catalog: { schemaVersion: 2 }, githubClient: previous.version };
  const publication = { registryV2: { schemaVersion: 2 }, githubClient: previous };
  assert.throws(() => clientVersion(source, null, publication));
});

test('matching versions cannot reuse the 0.9.2 GitHub proof after upgrading to 0.9.3', () => {
  const previous = {
    version: '0.9.2',
    build: 27,
    releaseID: 505374717,
    commit: 'e8a5f1e2deffc6d07a6b2a9f2d4a7ca9ce1010ee',
    bytes: 130273737,
    appcastBytes: 1489,
    digest: 'd9c0263c1b813262684c0c136d81bbad6338770bfbcece1522f72fbfeb53beb1',
    appcast: 'b0744e50c362df14d987264655b8b6aa7e3dc6d3857d068a58ef7939971ae50a',
  };
  const source = { catalog: { schemaVersion: 2 }, githubClient: previous.version };
  const publication = { registryV2: { schemaVersion: 2 }, githubClient: previous };
  assert.throws(() => clientVersion(source, null, publication));
});
