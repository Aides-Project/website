import assert from 'node:assert/strict';
import { compare, oldBase, repository, sha, version } from './upstream/mac.mjs';
import { upcoming } from '../src/lib/upcoming.ts';

const root = '/repos/' + repository;
const blank = () => ({ added: [], improved: [], fixed: [], upgrade: [] });

function timestamp(value) {
  assert(
    typeof value === 'string' &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().replace('.000Z', 'Z') === value,
    'Invalid application release date',
  );
  return value;
}

function checkCommit(commit) {
  assert(typeof commit === 'string' && /^[0-9a-f]{40}$/.test(commit), 'Invalid application commit');
  return commit;
}

// A reviewed translation is never evidence of publication. Only older entries
// pin their release facts in addition to the two sets of notes.
export function validateAppNotes(notes) {
  assert(Array.isArray(notes), 'Expected a release notes array');
  const seen = new Set();
  for (const note of notes) {
    const v = version(note.version);
    assert(v === note.version && !seen.has(v), 'Invalid or duplicate notes for ' + v);
    seen.add(v);
    const fields = Object.keys(note).sort().join();
    if (fields !== 'en,version,zh') {
      assert.equal(fields, 'commit,en,publishedAt,tag,version,zh', 'Unexpected release fields for ' + v);
      assert.equal(version(note.tag), v, 'Unexpected release tag for ' + v);
      checkCommit(note.commit);
      timestamp(note.publishedAt);
    }
    for (const copy of [note.en, note.zh]) {
      assert.equal(Object.keys(copy).sort().join(), 'added,fixed,improved,upgrade');
      for (const [section, lines] of Object.entries(copy)) {
        assert(
          Array.isArray(lines) &&
            lines.length === note.en[section].length &&
            lines.every(
              (line) => typeof line === 'string' && line.trim() && line.length < 2000 && !/[<>]/.test(line),
            ),
          'Invalid bilingual release notes for ' + v,
        );
      }
      assert(
        Object.values(copy).some((lines) => lines.length),
        'Missing translation for ' + v,
      );
    }
  }
  return notes;
}

// Render as escaped text, never as HTML or executable Markdown. Do not include
// bridge metadata or send a visitor back to the same notes page.
function originalText(body) {
  const text = body.replaceAll('\r\n', '\n').replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  return text
    .split('\n')
    .filter(
      (line) => !/^\s*(?:\[.*?\]\()?<?https?:\/\/(?:www\.)?aides\.dev(?:\/[^\s]*)?>?\)?\s*$/i.test(line),
    )
    .map((line) =>
      line
        .replace(/\[[^\[\]\n]*\]\(https?:\/\/(?:www\.)?aides\.dev\/[^)]*\)/gi, '')
        .replace(/https?:\/\/(?:www\.)?aides\.dev\/\S*/gi, '')
        .replace(/<[^<>]*>/g, '')
        .replace(/[<>\p{Cc}\p{Bidi_Control}]/gu, '')
        .trimEnd(),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function githubFacts(releases, tags) {
  const history = new Map();
  const ids = new Map();
  for (const release of releases) {
    if (release.draft === true || release.prerelease === true) continue;
    const { id, tag_name: tag, html_url: url, published_at: publishedAt } = release;
    const v = version(tag);
    assert(
      release.draft === false &&
        release.prerelease === false &&
        Number.isSafeInteger(id) &&
        id > 0 &&
        (!ids.has(id) || ids.get(id) === v),
      'Invalid public release identity for ' + v,
    );
    ids.set(id, v);
    assert.equal(url, oldBase + 'tag/' + tag, 'Invalid release link for ' + v);
    const commit = tags.get(tag);
    assert(commit, 'Missing application tag ' + tag);
    const body = release.body ?? '';
    assert(typeof body === 'string' && Buffer.byteLength(body) <= 256 * 1024, 'Invalid release body');
    const marker = body.match(/<!-- aides-bridge ([a-f0-9]{40}) [a-f0-9]{64} -->/);
    if (marker) assert.equal(commit, marker[1], 'Bridge tag moved for ' + v);
    const facts = {
      version: v,
      tag,
      commit,
      publishedAt: timestamp(publishedAt),
      url,
      releaseID: id,
      sourceDigest: sha(body.replaceAll('\r\n', '\n')),
      original: originalText(body),
    };
    if (history.has(v)) assert.deepEqual(facts, history.get(v), 'Conflicting public releases for ' + v);
    history.set(v, facts);
  }
  return history;
}

// stable is supplied only by the verified Sparkle/DMG pipeline. Dates there
// describe a version record and may differ from a GitHub publication time.
export async function appHistory(notes, api, { stable = [], previous = [] } = {}) {
  const translations = new Map(validateAppNotes(notes).map((note) => [note.version, note]));
  const repo = await api.json(root);
  assert(
    repo.full_name === repository &&
      repo.id === 1467282281 &&
      repo.owner?.id === 368857922 &&
      repo.private === false &&
      repo.fork === false &&
      repo.archived === false,
    'Unexpected application repository',
  );
  // The paginated tags endpoint supplies the commit, including for annotated
  // tags. target_commitish may be a branch name and does not identify the build.
  const releases = await api.list(root + '/releases');
  const tags = new Map();
  for (const { name, commit } of await api.list(root + '/tags')) {
    if (tags.has(name)) assert.equal(tags.get(name), commit.sha, 'Conflicting tag ' + name);
    tags.set(name, checkCommit(commit.sha));
  }
  const history = githubFacts(releases, tags);
  const verified = new Set();
  for (const record of stable) {
    const v = version(record.version);
    assert(v === record.version && !verified.has(v), 'Duplicate or invalid verified record for ' + v);
    verified.add(v);
    const names = [v, 'v' + v].filter((tag) => tags.has(tag));
    assert.equal(names.length, 1, 'Missing or ambiguous verified application tag for ' + v);
    const [tag] = names;
    const commit = tags.get(tag);
    if (!history.has(v)) {
      history.set(v, { version: v, tag, commit, publishedAt: timestamp(record.publishedAt) });
    }
    if (!translations.has(v)) {
      const file = 'distribution/upcoming/' + v + '.json';
      const copy = upcoming([], JSON.parse(await api.raw('aides-app', commit, file, 32 * 1024)));
      assert.equal(copy?.version, v, 'Mismatched verified release notes for ' + v);
      translations.set(v, copy);
    }
  }

  // An unpublished three-field entry stays out of the history. Legacy pins
  // and previously observed identities must never disappear on a partial read.
  const archived = notes.filter((note) => note.tag);
  for (const pin of [...archived, ...previous]) {
    const v = pin.version;
    const item = history.get(v);
    assert(item, 'Missing previously published application release ' + v);
    assert.equal(item.tag, pin.tag, 'Application tag changed for ' + v);
    assert.equal(item.commit, pin.commit, 'Application commit changed for ' + v);
    if (pin.url) assert.equal(item.url, pin.url, 'Missing original release link for ' + v);
    if (pin.releaseID) assert.equal(item.releaseID, pin.releaseID, 'Application release replaced for ' + v);
    if (pin.publishedAt && (pin.url || !item.url || !verified.has(v) || archived.includes(pin))) {
      assert.equal(item.publishedAt, pin.publishedAt, 'Application publication date changed for ' + v);
    }
  }
  return [...history.values()]
    .sort((a, b) => compare(a.version, b.version))
    .map(({ original, ...facts }) => {
      const copy = translations.get(facts.version);
      if (!copy) return { ...facts, original, en: blank(), zh: blank() };
      return { ...facts, en: copy.en, zh: copy.zh };
    });
}
