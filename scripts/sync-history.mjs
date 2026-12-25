import assert from 'node:assert/strict';
import {
  ownerID,
  parseRegistryJSON,
  versionPattern,
  verify,
  packagePath,
  limit,
} from './upstream/registry.mts';
import { sha } from './upstream/mac.mjs';

import { activationReceipts } from './upstream/publication-runs.mjs';
import reviewed from './upstream/publications.json' with { type: 'json' };

const contentLimit = 16 * 1024 * 1024;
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

// Only inspect signed snapshots witnessed by the protected publisher. A
// skipped half-hour may contain a real release, a renewal or an unpublished
// staging object. Sequence numbers alone cannot distinguish those cases.
export async function checkpoints(previous, catalogs, api, download, trusted, warn) {
  const cursors = { ...previous?.cursors };
  const witnessed = [];
  const seen = new Set([
    ...(previous?.entries ?? []).map((entry) => entry.digest),
    ...catalogs.flatMap(({ payload }) => payload?.entries.map((entry) => entry.digest) ?? []),
  ]);
  for (const { payload, watermark } of catalogs) {
    if (!payload) continue;
    const channel = payload.schemaVersion;
    let cursor = cursors[channel];
    if (cursor?.revision >= payload.revision) continue;
    const proofs = reviewed.filter(
      (item) =>
        item.schemaVersion === channel &&
        item.revision > (cursor?.revision ?? 0) &&
        item.revision <= payload.revision,
    );
    const last = proofs.at(-1) ?? cursor;
    if (last && last.revision < payload.revision) {
      try {
        const extra = await activationReceipts({
          get: (path) => api.json(path),
          after: Date.parse(last.publishedAt),
        });
        proofs.push(
          ...extra.filter(
            (item) =>
              item.schemaVersion === channel &&
              item.revision > last.revision &&
              item.revision <= payload.revision,
          ),
        );
      } catch {
        warn('Registry activation evidence unavailable for channel ' + channel);
      }
    }
    for (const receipt of proofs) {
      const { revision, publishedAt, digest } = receipt;
      try {
        if (cursor) {
          assert(revision === cursor.revision + 1 && publishedAt >= cursor.publishedAt);
        }
        const time = Date.parse(publishedAt);
        assert(time <= Date.now());
        let signed = payload;
        if (revision === payload.revision) {
          assert.equal(watermark.digest, digest);
        } else {
          const origin = 'https://registry.aides.dev/';
          const bytes = await download(origin + 'v' + channel + '/snapshots/' + revision + '.json', limit);
          const archived = verify(bytes, trusted, undefined, time, channel);
          assert.equal(archived.digest, digest);
          assert.equal(archived.payload.revision, revision);
          signed = archived.payload;
          for (const item of signed.entries) {
            if (seen.has(item.digest)) continue;
            const zip = await download(origin + packagePath(item), item.size);
            assert(zip.length === item.size && sha(zip) === item.digest);
            seen.add(item.digest);
          }
        }
        assert(Date.parse(signed.issuedAt) <= time && time < Date.parse(signed.expiresAt));
        witnessed.push({ payload: signed, publishedAt });
        cursor = cursors[channel] = receipt;
      } catch {
        warn('Could not confirm historical activation v' + channel + ' revision ' + revision);
        break;
      }
    }
  }
  return { cursors, witnessed };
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
  for (const { payload, publishedAt: date } of catalogs) {
    if (!payload) continue;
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
        (entry) => entry.id === current.id && entry.ownerID === current.ownerID && entry.repository === current.repository && entry.repositoryID === current.repositoryID && same(entry, row),
      ),
    );
    if (!history.length) continue;
    previous[current.id] = { ...copy, history };
    if (!history.some((row) => same(row, current))) delete previous[current.id].readme;
  }
  return previous;
}

// Retain identities, release links, statuses and signed facts even when the
// combined optional copy no longer fits the static asset budget. Discard
// large excerpts first, and let the next reconciliation retry those files.
export function boundedSnapshot(content, warn, limit = contentLimit) {
  const encode = () => Buffer.from(JSON.stringify(content) + '\n');
  const bytes = encode();
  if (bytes.length <= limit) return bytes;
  warn('Optional publication copy exceeds size budget. Retaining version facts and source links.');
  const excerpts = [];
  function optional(item, field, rows = []) {
    if (!item[field]) return;
    const size = Buffer.byteLength(JSON.stringify(item[field]));
    excerpts.push({
      size,
      remove() {
        if (field === 'original') item[field] = '';
        else delete item[field];
        for (const row of rows) delete row.cached;
      },
    });
  }
  for (const item of Object.values(content.presentation)) {
    optional(item, 'readme', item.history);
    for (const row of item.history) {
      optional(row, 'en', [row]);
      optional(row, 'zh', [row]);
    }
  }
  for (const note of content.notes) optional(note, 'original');
  let remaining = bytes.length;
  for (const excerpt of excerpts.sort((a, b) => b.size - a.size)) {
    if (remaining <= limit) break;
    excerpt.remove();
    remaining -= excerpt.size - 2;
  }
  const reduced = encode();
  assert(reduced.length <= limit, 'Publication facts exceed the public size limit');
  return reduced;
}
