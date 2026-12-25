import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const api = 'https://api.github.com';
const raw = 'https://raw.githubusercontent.com';
const maximum = 8 * 1024 * 1024;
const repository = /^(aides-app|components|comp-[a-z0-9][a-z0-9-]*)$/;

function endpoint(path) {
  const url = new URL(path, api);
  const [, scope, owner, name] = url.pathname.split('/');
  assert(
    url.origin === api &&
      path === url.pathname + url.search &&
      owner === 'Aides-Project' &&
      !/[\\%]/.test(url.pathname) &&
      ((scope === 'repos' && repository.test(name)) || (scope === 'orgs' && (name === 'repos' || !name))),
    'Invalid GitHub endpoint',
  );
  return url;
}

function failure(status) {
  return Object.assign(new Error('GitHub request failed (' + status + ')'), { status });
}

async function read(response, limit) {
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw Error('Oversized GitHub response');
  }
  let size = 0;
  const parts = [];
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    assert(size <= limit, 'Oversized GitHub response');
    parts.push(chunk);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts));
}

function backoff({ status, headers }, attempt) {
  const retry = headers.get('retry-after');
  if (retry !== null) {
    if (/^\d+$/.test(retry)) return Number(retry) * 1000;
    return Math.max(0, Date.parse(retry) - Date.now());
  }
  if (headers.get('x-ratelimit-remaining') === '0') {
    const reset = Number(headers.get('x-ratelimit-reset')) * 1000;
    return reset > Date.now() ? reset - Date.now() + 1000 : Infinity;
  }
  // Defer an unspecified secondary limit to the next scheduled run.
  if (status === 403 || status === 429) return Infinity;
  return 1000 * 2 ** attempt;
}

// GitHub can return /repositories/<id>/... or /organizations/<id>/...
// in place of the named endpoint. Never forward credentials to a Link URL.
function pagination(header, source, page) {
  const links = {};
  if (!header) return links;
  const canonical = source.pathname
    .replace(/^\/repos\/Aides-Project\/[^/]+/, '/repositories/ID')
    .replace(/^\/orgs\/Aides-Project/, '/organizations/ID');
  const invalid = 'Invalid GitHub pagination';
  for (const part of header.split(',')) {
    const match = /^\s*<([^>]+)>;\s*rel="(first|last|prev|next)"\s*$/.exec(part);
    assert(match, invalid);
    const [, href, rel] = match;
    const target = new URL(href);
    const named = target.pathname === source.pathname;
    const numeric = target.pathname.replace(/^\/(repositories|organizations)\/[1-9]\d*\//, '/$1/ID/');
    assert(
      target.origin === api &&
        !target.username &&
        !target.password &&
        !target.hash &&
        (named || numeric === canonical) &&
        !links[rel],
      invalid,
    );
    const n = Number(target.searchParams.get('page'));
    assert(Number.isSafeInteger(n) && n > 0, invalid);
    target.searchParams.set('page', String(page));
    target.searchParams.sort();
    assert.equal(target.search, source.search, invalid);
    links[rel] = n;
  }
  assert(
    (!links.next || links.next === page + 1) &&
      (!links.prev || links.prev === page - 1) &&
      (!links.first || links.first === 1),
    invalid,
  );
  return links;
}

export function github(env = process.env, request = fetch) {
  const unavailable = new Map();
  async function get(url, limit = maximum) {
    const { origin } = url;
    const headers = { 'User-Agent': 'Aides-website' };
    if (origin === api) {
      headers.Accept = 'application/vnd.github+json';
      if (env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + env.GITHUB_TOKEN;
    }
    for (let attempt = 0; ; attempt++) {
      if (unavailable.has(origin)) throw failure(unavailable.get(origin));
      let response;
      try {
        response = await request(url.href, {
          headers,
          credentials: 'omit',
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
        });
        if (response.status === 200) {
          const text = await read(response, limit);
          if (response.headers.get('x-ratelimit-remaining') === '0') unavailable.set(origin, 429);
          return { text, headers: response.headers };
        }
        await response.body?.cancel();
      } catch (error) {
        if (error.message === 'Oversized GitHub response') throw error;
        // Do not include response bodies, request headers or fetch diagnostics in CI errors.
        response = { status: 0, headers: new Headers() };
      }
      const { status } = response;
      if (status && status < 500 && ![403, 408, 429].includes(status)) throw failure(status);
      const wait = backoff(response, attempt);
      // An outage of optional presentation data must not stall a verified withdrawal.
      if (attempt === 2 || !Number.isFinite(wait) || wait > 10000) {
        unavailable.set(origin, status);
        throw failure(status);
      }
      await delay(wait);
    }
  }

  async function data(url) {
    const { text, headers } = await get(url);
    try {
      return { value: JSON.parse(text), headers };
    } catch {
      throw Error('Invalid GitHub JSON');
    }
  }

  return {
    async json(path) {
      return (await data(endpoint(path))).value;
    },
    async list(path) {
      const url = endpoint(path);
      assert(!url.searchParams.has('page'), 'GitHub lists must start at the first page');
      const size = Number(url.searchParams.get('per_page') ?? 100);
      assert(Number.isInteger(size) && size > 0 && size <= 100);
      url.searchParams.set('per_page', String(size));
      const results = [],
        seen = new Set();
      let last;
      for (let page = 1; page <= 100; page++) {
        url.searchParams.set('page', String(page));
        url.searchParams.sort();
        const { value, headers } = await data(url);
        assert(Array.isArray(value) && value.length <= size, 'Invalid GitHub list');
        const links = pagination(headers.get('link'), url, page);
        if (links.last) {
          last ??= links.last;
          assert.equal(last, links.last, 'GitHub pagination changed during read');
        }
        if (last) {
          assert(
            page <= last && value.length && Boolean(links.next) === page < last,
            'Incomplete GitHub pagination',
          );
        }
        assert(!links.next || value.length === size, 'Incomplete GitHub page');
        for (const row of value) {
          const id = row?.id ?? row?.name;
          assert(id != null && !seen.has(id), 'Duplicate or missing GitHub identity');
          seen.add(id);
          results.push(row);
        }
        // Probe past a full page if no Link header arrived. Never truncate at a page boundary.
        if (!links.next && (last || value.length < size || links.prev)) return results;
      }
      throw Error('GitHub pagination limit exceeded');
    },
    async raw(repo, commit, file, limit = 262144) {
      assert(
        repository.test(repo) &&
          /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(commit) &&
          file.split('/').every((segment) => /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(segment)) &&
          Number.isSafeInteger(limit) &&
          limit > 0 &&
          limit <= 262144,
        'Invalid GitHub file',
      );
      const url = new URL('/Aides-Project/' + repo + '/' + commit + '/' + file, raw);
      return (await get(url, limit)).text;
    },
  };
}
