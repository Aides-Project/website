// Display metadata only. The caller verifies the live catalog, publication
// evidence and previous snapshot before passing them in. Neither a GitHub tag
// nor the presence of a Markdown section is evidence of a catalog publication.
import { ownerID, idPattern, versionPattern } from './upstream/registry.mts';
import { json } from './upstream/fields.mts';
import { parseReadme, parseChangelog } from './upstream/publication.mjs';
import { reviewReadme } from './published-markdown.mjs';

const org = 'Aides-Project';
const locales = [
  ['en', '.md'],
  ['zh', '.zh-Hans.md'],
];

function sameVersion(a, b) {
  return ['version', 'commit', 'digest', 'minAidesVersion'].every((field) => a[field] === b[field]);
}

function newerFirst(a, b) {
  const x = a.version.split('.').map(Number);
  const y = b.version.split('.').map(Number);
  return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
}

// Project only the display fields. Preserve the strongest safety status
// across channels, and never interpret a missing recommendation as withdrawal.
function versions(current, entries, warn) {
  const rows = new Map();
  const conflicts = new Set();
  for (const source of [current, ...entries]) {
    const { id, repository, repositoryID, version, commit, digest, minAidesVersion, publishedAt } = source;
    if (id !== current.id) continue;
    if (
      source.ownerID !== ownerID ||
      repository !== current.repository ||
      repositoryID !== current.repositoryID ||
      !versionPattern.test(version) ||
      !versionPattern.test(minAidesVersion) ||
      !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ||
      !/^[a-f0-9]{64}$/.test(digest)
    ) {
      warn(id + ': rejected mismatched publication identity');
      continue;
    }
    if (conflicts.has(version)) continue;
    const row = rows.get(version) ?? { version, commit, digest, minAidesVersion };
    if (!sameVersion(row, source)) {
      warn(id + ': conflicting publication for ' + version);
      conflicts.add(version);
      if (version !== current.version) rows.delete(version);
      continue;
    }
    if (
      Number.isFinite(Date.parse(publishedAt)) &&
      (!row.publishedAt || Date.parse(publishedAt) < Date.parse(row.publishedAt))
    )
      row.publishedAt = publishedAt;
    if (source.withdrawn) row.withdrawn = true;
    if (source.paused) row.paused = true;
    rows.set(version, row);
  }
  return [...rows.values()].sort(newerFirst);
}

function description(value) {
  if (
    typeof value === 'string' &&
    value.trim() &&
    value.isWellFormed() &&
    Buffer.byteLength(value) <= 2048 &&
    !/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)
  )
    return value.trim();
}

function eligible(repo, current) {
  return (
    repo.id === current.repositoryID &&
    repo.name === 'comp-' + current.id &&
    repo.full_name === current.repository &&
    repo.owner?.login === org &&
    repo.owner?.id === ownerID &&
    repo.private === false &&
    !repo.archived &&
    !repo.disabled &&
    !repo.fork &&
    !repo.is_template
  );
}

async function list(api, path, warn) {
  try {
    const values = await api.list(path);
    if (Array.isArray(values) && values.every((item) => item && typeof item === 'object')) return values;
  } catch {
    // Never include service errors, user-supplied text or credentials in logs.
  }
  warn('Could not refresh ' + path);
}

async function manifestMatches(api, name, row) {
  const file = 'component/component.json';
  const raw = await api.raw(name, row.commit, file);
  const manifest = json(new Map([[file, Buffer.from(raw)]]), file, file);
  return (
    typeof manifest.id === 'string' &&
    'comp-' + manifest.id === name &&
    manifest.version === row.version &&
    manifest.minAidesVersion === row.minAidesVersion
  );
}

async function documents(api, name, row, active, result, warn) {
  let complete = true;
  for (const [locale, suffix] of locales) {
    for (const base of active ? ['README', 'CHANGELOG'] : ['CHANGELOG']) {
      const file = base + suffix;
      try {
        const text = await api.raw(name, row.commit, file);
        if (base === 'README') {
          const { sections } = reviewReadme(text, parseReadme(text, { locale }), { locale });
          if (sections.length) (result.readme ??= {})[locale] = { sections };
          else warn(name + ' ' + row.version + ': no matching user sections in ' + file);
        } else {
          const { markdown } = parseChangelog(text, row.version, { locale });
          if (markdown) row[locale] = markdown;
          else warn(name + ' ' + row.version + ': missing or ambiguous version in ' + file);
        }
      } catch (error) {
        if (locale !== 'en' && error?.status === 404) continue;
        complete = false;
        warn(name + ' ' + row.version + ': could not use ' + file);
      }
    }
  }
  // Only immutable inputs are cached. Never cache a failed request as a
  // missing translation. Readme files are only fetched for the active version.
  if (complete) row.cached = active ? 'current' : 'history';
}

function releaseLink(row, repository, releases, previous, warn) {
  const tag = 'v' + row.version;
  const url = 'https://github.com/' + repository + '/releases/tag/' + tag;
  if (!releases) {
    if (previous?.url === url) row.url = url;
    return;
  }
  const matches = releases.filter((item) => item.tag_name === tag);
  if (!matches.length) return;
  const [release] = matches;
  if (
    matches.length === 1 &&
    release.draft === false &&
    release.prerelease === false &&
    release.html_url === url &&
    Number.isFinite(Date.parse(release.published_at))
  )
    row.url = url;
  else warn(repository + ': rejected ambiguous or non-public release ' + tag);
}

async function present(current, entries, previous, repos, api, warn) {
  const { id, repository, repositoryID } = current;
  const history = versions(current, entries, warn);
  const result = {};
  const matches = repos?.filter((repo) => repo.id === repositoryID || repo.full_name === repository);
  const repo = matches?.length === 1 && eligible(matches[0], current) ? matches[0] : undefined;
  if (!repo && repos) warn(id + ': repository unavailable or identity changed');
  const blocked = !!matches?.length && !repo;
  const tags = repo && (await list(api, '/repos/' + repository + '/tags', warn));
  const releases = tags && (await list(api, '/repos/' + repository + '/releases', warn));
  for (const row of history) {
    const active = sameVersion(current, row);
    const prior = previous?.history?.find((item) => sameVersion(item, row));
    if (prior?.withdrawn) row.withdrawn = true;
    if (row.paused) continue;
    const tag = 'v' + row.version;
    const refs = tags?.filter((item) => item.name === tag);
    if (blocked || (refs && (refs.length !== 1 || refs[0].commit?.sha !== row.commit))) {
      warn(repository + ': unavailable or conflicting source for ' + tag);
      continue;
    }
    const cached = prior?.cached === 'current' || (!active && prior?.cached === 'history');
    let verified = cached;
    if (repo && tags && !cached) {
      try {
        if (!(await manifestMatches(api, repo.name, row))) {
          warn(repository + ': manifest mismatch for ' + tag);
          continue;
        }
        verified = true;
      } catch {
        warn(repository + ': cannot read manifest for ' + tag);
      }
    }
    if (prior) {
      for (const [locale] of locales) if (prior[locale]) row[locale] = prior[locale];
      if (cached) row.cached = active ? 'current' : 'history';
      // Previous history can contain both the old and new recommendation.
      // The top-level README belongs only to the prior active version.
      if (
        active &&
        !row.withdrawn &&
        previous.readme &&
        (prior.cached === 'current' || (!prior.cached && prior === previous.history[0]))
      )
        result.readme = structuredClone(previous.readme);
    }
    if (active && !row.withdrawn) {
      const about = description(verified && repo && tags ? repo.description : previous?.description);
      if (about) result.description = about;
    }
    if (repo && tags && verified && !cached)
      await documents(api, repo.name, row, active && !row.withdrawn, result, warn);
    releaseLink(row, repository, verified ? releases : undefined, prior, warn);
  }
  // Property order must not depend on a cache hit.
  return {
    history,
    ...(result.description && { description: result.description }),
    ...(result.readme && { readme: result.readme }),
  };
}

export async function marketHistory(
  catalog,
  api,
  { entries = [], previous = {}, warn = console.warn, onRepositories } = {},
) {
  const current = catalog?.entries ?? [];
  if (!current.length) return {};
  const repos = await list(api, '/orgs/' + org + '/repos?type=public', warn);
  onRepositories?.(repos);
  const jobs = current.entries();
  const results = [];
  // Bound request concurrency across repositories and preserve catalog order
  // regardless of network timing so identical content hashes identically.
  await Promise.all(
    Array.from({ length: Math.min(3, current.length) }, async () => {
      for (const [index, item] of jobs) {
        if (
          !idPattern.test(item.id) ||
          item.ownerID !== ownerID ||
          item.repository !== org + '/comp-' + item.id ||
          !Number.isSafeInteger(item.repositoryID) ||
          item.repositoryID < 1
        )
          continue;
        results[index] = [item.id, await present(item, entries, previous[item.id], repos, api, warn)];
      }
    }),
  );
  return Object.fromEntries(results.filter(Boolean));
}
