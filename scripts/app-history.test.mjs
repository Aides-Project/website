import assert from 'node:assert/strict';
import test from 'node:test';
import { appHistory, validateAppNotes } from './app-history.mjs';
import { noteSections, noteTitle } from '../src/lib/release-notes.ts';

const root = '/repos/Aides-Project/aides-app';
const repo = {
  full_name: 'Aides-Project/aides-app',
  id: 1467282281,
  owner: { id: 368857922 },
  private: false,
  archived: false,
  fork: false,
};
const commit = 'a'.repeat(40);
const other = 'b'.repeat(40);
const date = '2025-05-02T02:00:00Z';
const earlier = '2025-05-01T02:00:00Z';
const entry = (tag = 'v1.2.3', id = 1) => ({
  tag_name: tag,
  id,
  draft: false,
  prerelease: false,
  published_at: date,
  target_commitish: 'main',
  html_url: 'https://github.com/Aides-Project/aides-app/releases/tag/' + tag,
  body: '### Fixed\n\n- Fixed',
});
const ref = (name = 'v1.2.3', sha = commit) => ({ name, commit: { sha } });
const changes = (line) => ({ added: [], fixed: [line], improved: [] });
const copy = (version = '1.2.3') => ({ version, en: changes('Fixed'), zh: changes('已修复') });
const pinned = { ...copy(), tag: 'v1.2.3', commit, publishedAt: date };

function api({ releases = [entry()], tags = [ref()], repository = repo, raw = assert.fail } = {}) {
  return {
    async json(path) {
      assert.equal(path, root);
      return repository;
    },
    async list(path) {
      if (path === root + '/releases') return releases;
      assert.equal(path, root + '/tags');
      return tags;
    },
    raw,
  };
}

test('only published versions get facts, ordered numerically and deduplicated', async () => {
  const input = api({
    releases: [entry('1.2.10', 2), { draft: true }, entry(), { prerelease: true }, entry()],
    tags: [ref('1.2.10', other), ref(), ref('v1.3.0')],
  });
  const notes = [pinned, copy('1.3.0'), copy('1.2.10')];
  const rows = await appHistory(notes, input);
  assert.deepEqual(
    rows.map(({ version }) => version),
    ['1.2.3', '1.2.10'],
  );
  assert.deepEqual(rows[0].zh, pinned.zh);
  assert.equal(rows[0].url, entry().html_url);
  assert.equal(rows[1].commit, other);
  assert.equal(rows[1].tag, '1.2.10');
  assert.equal(rows[1].publishedAt, date);
  assert(!('original' in rows[1]));
  assert.deepEqual(await appHistory(notes, input, { previous: rows }), rows);
});

test('same tag and stale translation file cannot mask an edited GitHub body', async () => {
  const [before] = await appHistory([pinned], api());
  const body = [
    '## Aides 1.2.3 release notes',
    '### FIXED',
    '- Newly edited.',
    '- Fixed',
    '### Added',
    '- Use \\@ for \\*files\\*, \\#42, a\\_b and \\[brackets\\].',
    '- More',
    '- Third change',
    '### Improved',
    '- Read **your** [notes](https://example.org).',
    '### Upgrade',
    '- Removed instructions.',
    '<!-- aides-bridge ' + commit + ' ' + '0'.repeat(64) + ' -->',
  ].join('\r\n\r\n');
  const input = api({ releases: [{ ...entry(), body }] });
  const [row] = await appHistory([pinned], input, { previous: [before] });
  assert.notEqual(before.sourceDigest, row.sourceDigest);
  assert.equal(row.title, 'Aides 1.2.3 release notes');
  assert.deepEqual(
    row.headings.map((h) => h.text),
    ['FIXED', 'Added', 'Improved'],
  );
  assert.deepEqual(row.en.fixed, ['Newly edited.', 'Fixed']);
  assert.deepEqual(row.zh.fixed, ['Newly edited.', '已修复']);
  assert.deepEqual(row.en.added, ['Use @ for *files*, #42, a_b and [brackets].', 'More', 'Third change']);
  assert.deepEqual(row.en.improved, ['Read your notes.']);
  assert(!JSON.stringify(row).includes('Removed instructions'));
  const [translated] = await appHistory(
    [
      {
        ...pinned,
        en: { ...pinned.en, fixed: ['Fixed', 'Newly edited.'] },
        zh: { ...pinned.zh, fixed: ['已修复', '新内容。'] },
      },
    ],
    input,
    { previous: [row] },
  );
  assert.deepEqual(translated.zh.fixed, ['新内容。', '已修复']);
  assert.deepEqual(translated.en, row.en);
  assert.equal(translated.sourceDigest, row.sourceDigest);
  assert.deepEqual(await appHistory([], input, { previous: [translated] }), [translated]);
});

test('untranslated sections retain their real headings and never insert links or HTML', async () => {
  const body =
    '## Aides 1.2.3 release notes\n\n### New capabilities\n\n- [Click](aides://install/terminal) <b>here</b>\n\n### Fixed\n\n- Fixed';
  const [row] = await appHistory([pinned], api({ releases: [{ ...entry(), body }] }));
  assert.deepEqual(
    row.headings.map((h) => h.text),
    ['New capabilities', 'Fixed'],
  );
  assert.deepEqual(row.en[row.headings[0].key], ['Click here']);
  assert(!JSON.stringify(row).includes('install/terminal'));
  assert.deepEqual(row.zh.fixed, ['已修复']);
  const [edited] = await appHistory([pinned], api({ releases: [{ ...entry(), body: 'Edited manually.' }] }), {
    previous: [row],
  });
  assert.equal(edited.original, 'Edited manually.');
  assert.deepEqual(edited.en.fixed, []);
});

test('list and detail use the GitHub heading order, including after a retired section', async () => {
  for (const old of ['Upgrade', 'Update', 'Before you update', '**Upgrade**', '升级须知']) {
    const body = [
      '## Aides 1.2.3 release notes',
      '### FIXED',
      '- Fixed',
      '### ' + old,
      '- Obsolete text',
      '### Added',
      '- Read &#x202e;all of it.',
    ].join('\n\n');
    const [note] = await appHistory([pinned], api({ releases: [{ ...entry(), body }] }));
    assert.equal(noteTitle(note, 'en'), 'Aides 1.2.3 release notes');
    assert.equal(noteTitle(note, 'zh'), 'Aides 1.2.3 更新日志');
    assert.deepEqual(noteSections(note, 'en'), [
      { title: 'FIXED', lines: ['Fixed'] },
      { title: 'Added', lines: ['Read all of it.'] },
    ]);
    assert.deepEqual(noteSections(note, 'zh'), [
      { title: '修复', lines: ['已修复'] },
      { title: '新增', lines: ['Read all of it.'] },
    ]);
    assert(!JSON.stringify(note).includes('Obsolete text'));
  }
});

test('untranslated manual release exposes plain text, never hidden metadata or a self link', async () => {
  for (const [body, expected] of [
    ['<!-- private\r\nvalue -->\r\n<b>Patch</b>\u202e\n<!-- unfinished', 'Patch'],
    ['[Details](https://aides.dev/changelog/1.2.3)', ''],
    ['https://aides.dev/changelog/1.2.3\n\n<!-- aides-bridge ' + commit + ' ' + '0'.repeat(64) + ' -->', ''],
    ['<https://aides.dev/zh/changelog/1.2.3>', ''],
    ['<img src="https://example.com">Changes', 'Changes'],
    [null, ''],
  ]) {
    const [row] = await appHistory([], api({ releases: [{ ...entry(), body }] }));
    assert.equal(row.original, expected);
    assert.equal(row.url, entry().html_url);
    assert.deepEqual(row.zh, { added: [], fixed: [], improved: [] });
  }
});

test('validate legacy and new notes without requiring upgrade text on older patches', () => {
  const rows = [pinned, copy('1.2.4')];
  rows[1].en.upgrade = [];
  rows[1].zh.upgrade = [];
  assert.equal(validateAppNotes(rows), rows);
  for (const invalid of [
    [copy(), pinned],
    [{ ...copy(), tag: '1.2.3' }],
    [{ ...copy(), extra: true }],
    [{ ...copy(), zh: changes('<html>') }],
    [{ ...copy(), zh: changes('  ') }],
    [{ ...copy(), zh: { ...copy().zh, fixed: [] } }],
    [{ ...pinned, tag: '1.2.4' }],
  ])
    assert.throws(() => validateAppNotes(invalid));
});

test('missing, moved, ambiguous or replaced public records fail before publication', async () => {
  const previous = await appHistory([], api());
  for (const invalid of [
    { repository: { ...repo, id: 1 } },
    { repository: { ...repo, owner: { id: 1 } } },
    { releases: [] },
    { tags: [] },
    { tags: [ref(), ref('v1.2.3', other)] },
    { tags: [ref('v1.2.3', other)] },
    { releases: [entry('v1.2.3', 2)] },
    { releases: [entry(), entry('1.2.3', 2)], tags: [ref(), ref('1.2.3')] },
    { releases: [entry(), entry('1.2.4')], tags: [ref(), ref('1.2.4')] },
    { releases: [{ ...entry(), html_url: 'https://example.org/' }] },
    { releases: [{ ...entry(), published_at: '2025-02-30T00:00:00Z' }] },
    { releases: [{ ...entry(), published_at: earlier }] },
    { releases: [{ ...entry(), body: '## Aides 1.2.4 release notes\n\n### Added\n\n- Other version' }] },
    { releases: [{ ...entry(), body: '<!-- aides-bridge ' + other + ' ' + '0'.repeat(64) + ' -->' }] },
    { releases: [{ ...entry(), body: 'x'.repeat(256 * 1024 + 1) }] },
  ])
    await assert.rejects(appHistory([], api(invalid), { previous }));
  await assert.rejects(appHistory([pinned], api({ releases: [] })), /Missing previously/);
  await assert.rejects(appHistory([{ ...pinned, commit: other }], api()), /commit changed/);
  await assert.rejects(
    appHistory([], {
      ...api(),
      list: async () => {
        throw Error('rate limit');
      },
    }),
    /rate limit/,
  );
});

test('a tagged candidate alone stays unpublished, the verified channel promotes its immutable copy', async () => {
  const stable = [{ version: '1.2.4', publishedAt: earlier }];
  const source = api({
    tags: [ref(), ref('1.2.4', other)],
    raw: async (...args) => {
      assert.deepEqual(args, ['aides-app', other, 'distribution/upcoming/1.2.4.json', 32768]);
      return JSON.stringify(copy('1.2.4'));
    },
  });
  const before = await appHistory([pinned], source);
  assert.equal(before.length, 1);
  const rows = await appHistory([pinned], source, { stable, previous: before });
  assert.deepEqual(rows[0], before[0]);
  assert.deepEqual(rows[1], { ...copy('1.2.4'), tag: '1.2.4', commit: other, publishedAt: earlier });
  assert.deepEqual(await appHistory([pinned], source, { stable, previous: rows }), rows);
});

test('bridge appears once with actual GitHub time and URL even when promotion follows the verified record', async () => {
  const stable = [{ version: '1.2.3', publishedAt: earlier }];
  const previous = await appHistory([copy()], api({ releases: [] }), { stable });
  assert.equal(previous[0].url, undefined);
  const rows = await appHistory([copy()], api(), { stable, previous });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].url, entry().html_url);
  assert.equal(rows[0].publishedAt, date);
  await assert.rejects(
    appHistory([copy()], api({ releases: [] }), { stable, previous: rows }),
    /Missing original/,
  );
});

test('verified releases require a unique matching tag and reviewed bilingual copy', async () => {
  const stable = [{ version: '1.2.3', publishedAt: earlier }];
  for (const invalid of [
    { tags: [] },
    { tags: [ref(), ref('1.2.3')] },
    { raw: async () => JSON.stringify(copy('1.2.4')) },
    { raw: async () => JSON.stringify({ ...copy(), zh: null }) },
    { raw: async () => JSON.stringify(pinned) },
    {
      raw: async () => {
        throw Error('missing candidate');
      },
    },
  ])
    await assert.rejects(appHistory([], api({ releases: [], ...invalid }), { stable }));
});
