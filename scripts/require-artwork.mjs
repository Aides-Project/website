import { readPublicFile } from './public-files.mjs';
import { manifestLimit } from './check-artwork.mjs';
import lock from './center-art-lock.json' with { type: 'json' };
import decisions from './artwork-decisions.json' with { type: 'json' };

// The file validators check bytes that exist. Independently enumerate what
// should exist from the current signed catalog, not from the generated rows.
// checkCenter has already required identical asset references in both locales.
export function requireArtwork(
  folder,
  current,
  { artwork, disabled = false, withdrawal = false, warn = console.warn } = {},
) {
  const read = (path, cap) => JSON.parse(readPublicFile(folder, path, cap)).entries;
  const rows = new Map(
    read('component-center/v1/en/index.json', 2 * 1024 * 1024).map((row) => [row.id, row]),
  );
  const derivatives = artwork ? read('component-artwork/v1/index.json', manifestLimit) : [];
  const missing = [];
  for (const entry of current) {
    const { id, ownerID, repositoryID } = entry;
    const pin = lock.components.find((p) => p.id === id && p.repositoryID === repositoryID);
    if (!pin || ownerID !== lock.ownerID || entry.paused || entry.withdrawn) continue;
    const row = rows.get(id);
    if (
      !row ||
      !['ownerID', 'repositoryID', 'version', 'commit', 'digest', 'minAidesVersion'].every(
        (k) => row[k] === entry[k],
      )
    ) {
      missing.push(id + '/record');
      continue;
    }
    for (const kind of ['color', 'mono', 'illustration', 'banner']) {
      for (const scale of [1, 2]) {
        const key = id + '/' + kind + '/' + scale + 'x';
        const file = row.assets[kind]?.find((ref) => ref.scale === scale);
        if (!file) {
          missing.push(key + '.png');
          continue;
        }
        if (disabled) continue;
        const decision = decisions.entries.find(
          (d) => d.id === id && d.kind === kind && d.scale === scale && d.source === pin.sha256[kind],
        );
        if (
          decision &&
          (decision.png !== file.sha256 ||
            !derivatives.some(
              (d) =>
                d.kind === kind &&
                d.scale === scale &&
                d.png === decision.png &&
                d.sha256 === decision.sha256,
            ))
        ) {
          missing.push(key + '.webp');
        }
      }
    }
  }
  if (!missing.length) return;
  const reason = 'Incomplete reviewed artwork (' + missing.length + '): ' + missing.slice(0, 24).join(', ');
  if (!withdrawal) throw Error(reason);
  warn(reason + '. Prioritizing a catalog withdrawal. Reconcile again after recovery.');
}

// Only a removal or newly restricted release may take priority over missing
// art. A routine catalog renewal or a GitHub outage is not such a transition.
export function artworkPolicy(catalog, facts, previous, changed) {
  const active = catalog?.entries ?? [];
  const restricted = facts.filter((e) => e.withdrawn || e.paused);
  const same = (a, b) => a.id === b.id && a.repositoryID === b.repositoryID && a.digest === b.digest;
  const current = active.filter((e) => !restricted.some((f) => same(e, f)));
  const removed =
    changed &&
    (!previous || Object.keys(previous.presentation).some((id) => !active.some((e) => e.id === id)));
  const newlyRestricted = restricted.some((f) =>
    previous?.entries.some((e) => same(e, f) && !e.paused && !e.withdrawn),
  );
  return { current, withdrawal: removed || newlyRestricted };
}
