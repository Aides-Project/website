import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha } from './upstream/mac.mjs';
import { ownerID } from './upstream/registry.mts';
import { marketHistory } from './market-history.mjs';

const current = {
  id: 'example',
  ownerID,
  repositoryID: 17,
  repository: 'Aides-Project/comp-example',
  version: '1.10.0',
  commit: 'a'.repeat(64),
  digest: 'b'.repeat(64),
  minAidesVersion: '0.8.0',
  description: 'Signed description',
};
const older = {
  ...current,
  version: '1.9.1',
  commit: 'c'.repeat(40),
  digest: 'd'.repeat(64),
  minAidesVersion: '0.5.0',
};
const tag = (entry) => ({ name: 'v' + entry.version, commit: { sha: entry.commit } });
const url = 'https://github.com/' + current.repository + '/releases/tag/v1.10.0';

function fixture() {
  const repo = {
    id: current.repositoryID,
    name: 'comp-example',
    full_name: current.repository,
    owner: { login: 'Aides-Project', id: ownerID },
    private: false,
    archived: false,
    is_template: false,
    fork: false,
    description: '  Public description  ',
  };
  const release = {
    tag_name: 'v1.10.0',
    html_url: url,
    draft: false,
    prerelease: false,
    published_at: '2026-12-20T00:00:00Z',
    body: 'Do not render this body.',
  };
  const tags = [tag(current), tag(older)];
  const releases = [release];
  const calls = [],
    warnings = [];
  const files = {
    'README.md': '# Example\n## Overview\n[Guide](guide.md)\n## Development\nDo not index this.',
    'README.zh-Hans.md': '## 简介 {#overview}\n使用说明',
    'CHANGELOG.md':
      '## Unreleased\nLater work\n## 1.11.0\nAnother change\n## 1.10.0 · Unreleased\n- Actual fix\n## 1.9.1\nWrong commit',
    'CHANGELOG.zh-Hans.md': '## 1.10.0\n- 修复',
  };
  const api = {
    async list(path) {
      calls.push(path);
      if (path === '/orgs/Aides-Project/repos?type=public') return [repo];
      if (path === '/repos/' + current.repository + '/tags') return tags;
      if (path === '/repos/' + current.repository + '/releases') return releases;
      throw Error('Unexpected endpoint');
    },
    async raw(name, commit, file) {
      calls.push([name, commit, file]);
      const entry = [current, older].find((row) => row.commit === commit);
      if (name !== 'comp-example' || !entry) throw Error('Unpinned file');
      if (entry === older && file === 'CHANGELOG.md') return '## 1.9.1 (unreleased)\nOld fix';
      if (file === 'component/component.json') return files[file] ?? JSON.stringify(entry);
      if (!files[file]) throw Object.assign(Error('Missing'), { status: 404 });
      return files[file];
    },
  };
  const sync = (options = {}) =>
    marketHistory({ entries: [current] }, api, { warn: (m) => warnings.push(m), ...options });
  return { repo, release, tags, releases, files, warnings, api, calls, sync };
}

test('publication rules match the reviewed components mirror', () => {
  assert.equal(
    sha(readFileSync(new URL('./upstream/publication.mjs', import.meta.url))),
    'eb50acdcc5e131058d48b124f2f22a1bd78b4936e6f80ba51bd81ad3c6f8ad37',
  );
});

test('only known signed versions appear, with their original commits, requirements and dates', async () => {
  const { sync, calls } = fixture();
  const publishedAt = '2026-12-13T12:00:00Z';
  const copy = structuredClone(current);
  const result = await sync({
    entries: [
      older,
      { ...current, publishedAt },
      { ...current, publishedAt: '2026-12-14T01:02:03Z' },
      older,
      { ...older, id: 'pending' },
    ],
  });
  assert.deepEqual(current, copy);
  assert.deepEqual(Object.keys(result), ['example']);
  const { description, readme, history } = result.example;
  assert.equal(description, 'Public description');
  assert.deepEqual(readme.en.sections, [
    { id: 'overview', title: 'Overview', markdown: '[Guide](guide.md)' },
  ]);
  assert.equal(readme.zh.sections[0].markdown, '使用说明');
  assert.equal(history.length, 2);
  assert.equal(history[0].publishedAt, publishedAt);
  assert.equal(history[0].url, url);
  assert.equal(history[0].en, '- Actual fix');
  assert.equal(history[0].zh, '- 修复');
  assert.equal(history[1].minAidesVersion, '0.5.0');
  assert.equal(history[1].en, 'Old fix');
  assert(!history[1].zh && !history[1].publishedAt && !history[1].url);
  assert(
    !calls.some((call) => Array.isArray(call) && call[1] === older.commit && call[2].startsWith('README')),
  );
  assert.doesNotMatch(JSON.stringify(result), /Later work|1\.11\.0|Unreleased|Do not|Wrong commit/);
});

test('refreshes About, tag targets and Release links without reading mutable branches or cached commit files', async () => {
  const { sync, calls, repo, files, releases } = fixture();
  delete files['README.zh-Hans.md'];
  delete files['CHANGELOG.zh-Hans.md'];
  const previous = await sync();
  calls.length = 0;
  assert.equal(JSON.stringify(await sync({ previous })), JSON.stringify(previous));
  assert.equal(calls.length, 3);
  assert(!calls.some(Array.isArray));
  repo.description = 'Updated About';
  releases.length = 0;
  const next = await sync({ previous });
  assert.equal(next.example.description, 'Updated About');
  assert.equal(next.example.history[0].url, undefined);
  assert.deepEqual(next.example.readme, previous.example.readme);
  assert.equal(next.example.history[0].en, '- Actual fix');
  repo.description = '   ';
  assert.equal((await sync({ previous })).example.description, undefined);
});

test('never trusts same-name replacements, transfers, forks, templates or mismatched manifests', async () => {
  for (const change of [
    { id: 1 },
    { owner: { id: 1, login: 'Aides-Project' } },
    { owner: { id: ownerID, login: 'Other' } },
    { name: 'comp-other' },
    { full_name: 'Other/comp-example' },
    { archived: true },
    { disabled: true },
    { fork: true },
    { private: true },
    { is_template: true },
  ]) {
    const { sync, repo, calls } = fixture();
    Object.assign(repo, change);
    const result = (await sync()).example;
    assert(!result.description && !result.readme && !result.history[0].url);
    assert.equal(calls.length, 1);
  }
  for (const field of ['id', 'version', 'minAidesVersion']) {
    const { sync, files } = fixture();
    files['component/component.json'] = JSON.stringify({ ...current, [field]: 'wrong' });
    const result = (await sync()).example;
    assert(!result.description && !result.readme && !result.history[0].en && !result.history[0].url);
  }
});

test('no duplicate or conflicting history and no link to unverified or non-public GitHub records', async () => {
  for (const patch of [
    { draft: true },
    { prerelease: true },
    { published_at: null },
    { tag_name: 'v1.11.0' },
    { html_url: url + '?redirect' },
  ]) {
    const { sync, release } = fixture();
    Object.assign(release, patch);
    const row = (await sync()).example.history[0];
    assert(!row.url && !row.publishedAt);
    assert.equal(row.en, '- Actual fix');
  }
  const { sync, releases, warnings } = fixture();
  releases.push(releases[0]);
  const { history } = (
    await sync({ entries: [older, { ...older, digest: current.digest }, { ...older, repositoryID: 42 }] })
  ).example;
  assert.equal(history.length, 1);
  assert(!history[0].url);
  assert(warnings.some((m) => m.includes('conflicting publication')));
});

test('a missing or moved tag invalidates the public link, even on a cache hit', async () => {
  for (const replacement of [[], [tag({ ...current, commit: older.commit })]]) {
    const { sync, tags } = fixture();
    const previous = await sync();
    tags.splice(0, tags.length, ...replacement);
    const result = (await sync({ previous })).example;
    assert(!result.history[0].url && !result.readme);
  }
});

test('an outage preserves the verified copy but cannot undo a withdrawal or expose a pending entry', async () => {
  const { sync, api } = fixture();
  const previous = await sync({ entries: [older] });
  api.list = async () => {
    throw Error('Rate limited');
  };
  assert.deepEqual(await sync({ previous, entries: [older] }), previous);
  const changed = await sync({ previous, entries: [{ ...older, withdrawn: true }] });
  assert(changed.example.history[1].withdrawn);
  assert(!changed.example.history[0].withdrawn);
  assert.equal(changed.example.history[1].en, 'Old fix');
  const paused = await sync({ previous, entries: [{ ...current, paused: true, withdrawn: true }] });
  assert(!paused.example.readme && !paused.example.history[0].url && paused.example.history[0].paused);
  assert.deepEqual(await marketHistory({ entries: [] }, api, { previous, entries: [current, older] }), {});
});

test('a failed optional language is retried, unsafe content and unrelated sections stay out', async () => {
  const { sync, api, files } = fixture();
  const raw = api.raw;
  files['README.md'] = '## Overview\n<script>bad()</script>';
  files['CHANGELOG.md'] = '## 1.10.0\nOne\n## 1.10.0\nTwo';
  api.raw = async (...args) => {
    if (args[2].includes('zh-Hans')) throw Error('Temporary fault');
    return raw(...args);
  };
  const previous = await sync();
  assert(!previous.example.readme && !previous.example.history[0].en);
  assert.equal(previous.example.description, 'Public description');
  api.raw = raw;
  const next = (await sync({ previous })).example;
  assert.equal(next.readme.zh.sections[0].markdown, '使用说明');
  assert.equal(next.history[0].zh, '- 修复');
});

test('one failed source never discards a sibling or publishes another commit’s README', async () => {
  const { api } = fixture();
  const list = api.list;
  const sibling = { ...current, id: 'second', repositoryID: 51, repository: 'Aides-Project/comp-second' };
  api.list = async (path) => {
    if (path.includes('comp-second')) throw Error('unavailable');
    const data = await list(path);
    if (path.startsWith('/orgs/'))
      data.push({ ...data[0], name: 'comp-second', id: 51, full_name: sibling.repository });
    return data;
  };
  const result = await marketHistory({ entries: [sibling, current] }, api, {
    entries: [older],
    warn: () => {},
  });
  assert.deepEqual(Object.keys(result), ['second', 'example']);
  assert.equal(result.example.history[0].en, '- Actual fix');
  assert(!result.second.readme);
  api.list = async () => {
    throw Error('Offline');
  };
  const olderResult = await marketHistory({ entries: [older] }, api, { previous: result, warn: () => {} });
  assert.equal(olderResult.example.history[0].en, 'Old fix');
  assert.equal(olderResult.example.readme, undefined);
});
