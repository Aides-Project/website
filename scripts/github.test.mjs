import test from 'node:test';
import assert from 'node:assert/strict';
import { github } from './github.mjs';

const app = '/repos/Aides-Project/aides-app';
const releases = app + '/releases?per_page=2';
const env = { GITHUB_TOKEN: 'fixture' };
const base = 'https://api.github.com';
const link = (page, rel) =>
  '<' + base + '/repositories/123/releases?per_page=2&page=' + page + '>; rel="' + rel + '"';
const response = (rows, links = []) => Response.json(rows, { headers: { link: links.join(', ') } });

test('only the public API receives credentials, even with raw file reads in the same run', async () => {
  const seen = [];
  const client = github(env, async (url, options) => {
    seen.push([url, options.redirect, options.credentials, options.headers.Authorization]);
    return url.startsWith(base) ? Response.json({ id: 1 }) : new Response('Hello');
  });
  assert.deepEqual(await client.json(app), { id: 1 });
  const commit = 'a'.repeat(64);
  assert.equal(await client.raw('comp-example', commit, 'component/component.json'), 'Hello');
  assert.deepEqual(seen, [
    [base + app, 'error', 'omit', 'Bearer fixture'],
    [
      'https://raw.githubusercontent.com/Aides-Project/comp-example/' + commit + '/component/component.json',
      'error',
      'omit',
      undefined,
    ],
  ]);
  for (const path of [
    'https://other.example/',
    '//other.example/',
    app + '/../../website',
    '/repos/Aides-Project/website',
    '/repos/Aides-Project/%77ebsite',
    '/repos/Aides-Project/comp-one#fragment',
  ]) {
    await assert.rejects(client.json(path));
  }
  for (const args of [
    ['aides-app', 'main', 'distribution/notes.json'],
    ['website', commit, 'README.md'],
    ['comp-example', commit, '../file'],
    ['comp-example', commit, 'doc%2Ffile'],
    ['comp-example', commit, '/README.md'],
  ]) {
    await assert.rejects(client.raw(...args));
  }
  assert.equal(seen.length, 2);
});

test('named queries paginate completely without following canonical numeric links', async () => {
  const seen = [];
  const result = await github({}, async (url, options) => {
    seen.push([url, options.headers.Authorization]);
    return seen.length === 1
      ? response([{ id: 1 }, { id: 2 }], [link(2, 'next'), link(2, 'last')])
      : response([{ id: 3 }], [link(1, 'prev'), link(1, 'first')]);
  }).list(releases);
  assert.deepEqual(
    result.map((row) => row.id),
    [1, 2, 3],
  );
  assert.deepEqual(
    seen,
    [1, 2].map((page) => [base + app + '/releases?page=' + page + '&per_page=2', undefined]),
  );
  let count = 0;
  const tags = await github({}, async () =>
    response(++count === 1 ? [{ name: 'v1' }, { name: 'v2' }] : [{ name: 'v3' }]),
  ).list(app + '/tags?per_page=2');
  assert.equal(tags.length, 3);
  assert.equal(count, 2);
});

test('reject missing, oversized, duplicate, substituted and truncated pages without partial results', async () => {
  for (const invalid of [
    [link(3, 'next')],
    [link(2, 'next').replace('api.github.com', 'other.example')],
    [link(2, 'next').replace('releases', 'repos')],
    [link(2, 'next').replace('per_page=2', 'per_page=1')],
    [link(2, 'next'), link(2, 'next')],
    [link(2, 'last')],
    ['unrecognized'],
  ]) {
    let count = 0;
    await assert.rejects(
      github(env, async () => {
        count++;
        return response([{ id: 1 }, { id: 2 }], invalid);
      }).list(releases),
    );
    assert.equal(count, 1);
  }
  for (const fail of [
    response([{ id: 2 }]),
    response([]),
    response([{ id: 3 }, { id: 4 }, { id: 5 }]),
    response({}),
    new Response('oops'),
    new Response('missing', { status: 404 }),
  ]) {
    const pages = [response([{ id: 1 }, { id: 2 }], [link(2, 'next'), link(2, 'last')]), fail];
    await assert.rejects(github(env, async () => pages.shift()).list(releases));
    assert.equal(pages.length, 0);
  }
  const truncated = [
    response([{ id: 1 }, { id: 2 }], [link(2, 'next'), link(3, 'last')]),
    response([{ id: 3 }]),
  ];
  await assert.rejects(github(env, async () => truncated.shift()).list(releases), /Incomplete/);
});

test('bounded raw reads, explicit 404s and redirects do not disclose response content', async () => {
  const run = (reply) =>
    github(env, async () => reply).raw('aides-app', 'a'.repeat(40), 'distribution/upcoming/0.0.1.json', 4);
  await assert.rejects(run(new Response('12345')), /Oversized/);
  await assert.rejects(run(new Response('x', { headers: { 'Content-Length': 100 } })), /Oversized/);
  for (const status of [301, 404]) {
    await assert.rejects(
      run(new Response('fixture', { status })),
      (error) => error.status === status && !String(error).includes('fixture'),
    );
  }
  await assert.rejects(github(env, async () => new Response('fixture')).json(app), {
    message: 'Invalid GitHub JSON',
  });
});

test('honor short retry windows and stop on exhausted rate limits or sustained failures', async () => {
  for (const status of [403, 429, 503]) {
    let count = 0;
    const client = github(env, async () =>
      ++count === 1 ? new Response('', { status, headers: { 'Retry-After': '0' } }) : Response.json(123),
    );
    assert.equal(await client.json(app), 123);
    assert.equal(count, 2);
  }
  for (const [status, headers, expected] of [
    [429, { 'Retry-After': 90 }, 1],
    [403, { 'X-RateLimit-Remaining': '0' }, 1],
    [503, { 'Retry-After': '0' }, 3],
  ]) {
    let count = 0;
    const client = github(env, async (url) => {
      if (!url.startsWith(base)) return new Response('Still available');
      count++;
      return new Response('', { status, headers });
    });
    await assert.rejects(client.json(app), { status });
    await assert.rejects(client.json(app), { status });
    assert.equal(count, expected);
    assert.equal(await client.raw('aides-app', '1'.repeat(40), 'README.md'), 'Still available');
  }
  let count = 0;
  const limited = github({}, async () => {
    count++;
    return Response.json(42, { headers: { 'X-RateLimit-Remaining': 0 } });
  });
  assert.equal(await limited.json(app), 42);
  await assert.rejects(limited.json(app), { status: 429 });
  assert.equal(count, 1);
});
