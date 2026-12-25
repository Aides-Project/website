import assert from 'node:assert/strict';
import { ownerID, parseRegistryJSON, versionPattern } from './upstream/registry.mts';
import { sha } from './upstream/mac.mjs';

// Reviewed public readbacks of the first two channels, matched by payload hash.
// Never infer a publication date from a renewal, Git tag or release backfill.
const published = new Map([
  // https://github.com/Aides-Project/components/actions/runs/50009618018
  ['1:1:b1e97dfc4215eaa49d7ac545e514b874220be3b03c8c64b62103428df3c9dee5', '2026-12-17T08:24:34Z'],
  // https://github.com/Aides-Project/components/actions/runs/51223623118
  ['2:1:6666b44e72f24241bbe1991e91eef1884a8b02cc759298cb2fb7d32c819dd186', '2026-12-23T02:02:28Z'],
]);

export const contentLimit = 16 * 1024 * 1024;
export const fingerprint = (value) => sha(JSON.stringify(value));

export async function lastContent(prior, download) {
  if (!prior.content) return;
  assert(/^[0-9a-f]{64}$/.test(prior.content));
  const bytes = await download(
    'https://aides.dev/publication-content.json?digest=' + prior.content,
    contentLimit,
  );
  assert.equal(sha(bytes), prior.content, 'Previous public copy differs from publication');
  const content = JSON.parse(bytes);
  assert.equal(fingerprint(content.notes), prior.notes);
  assert.equal(fingerprint(content.presentation), prior.presentation);
  assert(Array.isArray(content.notes) && Array.isArray(content.entries));
  return content;
}

// A history item can only attest to display facts. Never persist a package URL,
// capability, installation decision or download in the fallback archive.
const key = ({ repositoryID, version }) => repositoryID + ':' + version;
const same = (x, y) =>
  x.version === y.version &&
  x.commit === y.commit &&
  x.digest === y.digest &&
  x.minAidesVersion === y.minAidesVersion;

export function signedHistory(previous, catalogs, warn) {
  const facts = new Map((previous?.entries ?? []).map((entry) => [key(entry), { ...entry }]));
  for (const { payload, watermark } of catalogs) {
    if (!payload) continue;
    const date = published.get([payload.schemaVersion, payload.revision, watermark.digest].join(':'));
    for (const item of payload.entries) {
      const { id, repository, ownerID, repositoryID, version, commit, digest, minAidesVersion } = item;
      const entry = { id, repository, ownerID, repositoryID, version, commit, digest, minAidesVersion };
      const prior = facts.get(key(entry));
      if (prior && (prior.id !== id || !same(prior, entry))) {
        warn('Conflicting publication for ' + id + ' ' + version);
        continue;
      }
      const fact = prior ?? entry;
      if (date && (!fact.publishedAt || date < fact.publishedAt)) fact.publishedAt = date;
      facts.set(key(entry), fact);
    }
  }
  return [...facts.values()].sort((a, b) => key(a).localeCompare(key(b), 'en'));
}

function covered(version, through) {
  const a = version.split('.').map(Number);
  const b = through.split('.').map(Number);
  return (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) <= 0;
}

// Registry source policy can mark already-proven history as unavailable. It
// cannot add a version, undo a withdrawal or change the signed recommendation.
export async function markWithdrawals(entries, api, warn) {
  if (!entries.length) return;
  const root = '/repos/Aides-Project/components';
  const repo = await api.json(root);
  assert(
    repo.full_name === 'Aides-Project/components' &&
      repo.id === 1497383246 &&
      repo.owner?.id === ownerID &&
      repo.private === false &&
      repo.archived === false &&
      repo.fork === false,
  );
  const head = await api.json(root + '/git/ref/heads/main');
  assert(
    head.ref === 'refs/heads/main' &&
      head.object?.type === 'commit' &&
      /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(head.object.sha),
  );
  const groups = Object.values(Object.groupBy(entries, (entry) => entry.repositoryID));
  for (let start = 0; start < groups.length; start += 4) {
    await Promise.all(
      groups.slice(start, start + 4).map(async (group) => {
        const { id, repositoryID } = group[0];
        try {
          const bytes = await api.raw(
            'components',
            head.object.sha,
            'registry/entries/' + id + '.json',
            16384,
          );
          const source = parseRegistryJSON(Buffer.from(bytes));
          const { paused, withdrawnThrough: floor } = source;
          assert(source.id === id && source.repositoryID === repositoryID);
          assert(paused === undefined || typeof paused === 'boolean');
          assert(!paused || floor);
          if (floor !== undefined) {
            assert(
              typeof floor === 'string' &&
                versionPattern.test(floor) &&
                floor.split('.').every((n) => Number.isSafeInteger(+n)),
            );
          }
          for (const entry of group) {
            if (paused) entry.paused = true;
            else delete entry.paused;
            if (floor && covered(entry.version, floor)) entry.withdrawn = true;
          }
        } catch {
          warn('Could not refresh withdrawal status for ' + id);
        }
      }),
    );
  }
}

// Restore copy only for the same numeric identity. A new release cannot
// inherit a former version's README, even during a complete GitHub outage.
export function previousCopy(catalog, prior) {
  const previous = Object.create(null);
  for (const current of catalog?.entries ?? []) {
    const copy = prior?.presentation[current.id];
    if (!copy) continue;
    const history = copy.history.filter((row) =>
      prior.entries.some(
        (entry) => entry.id === current.id && entry.repositoryID === current.repositoryID && same(entry, row),
      ),
    );
    if (!history.length) continue;
    previous[current.id] = { ...copy, history };
    if (!history.some((row) => same(row, current))) delete previous[current.id].readme;
  }
  return previous;
}
