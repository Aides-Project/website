import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { crc32, deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { buildCenter } from './component-center.mjs';
import { checkCenter } from './check-center.mjs';
import { sha } from './upstream/mac.mjs';
import { ownerID } from './upstream/registry.mts';
import { previousCopy } from './sync-history.mjs';
import { plainMarkdown } from './published-markdown.mjs';

const weather = {
  id: 'weather',
  repositoryID: 1507974700,
  ownerID,
  repository: 'Aides-Project/comp-weather',
  version: '1.0.0',
  minAidesVersion: '0.8.0',
  commit: 'e64b38eb41a33e2bb2aeff164df9a57bfa97e76962401eaab87562ebcb77d8ff',
  digest: 'be9365167a544885ffcefc8e5d19dfe24a9bf961f9a46476dab181076f23533c',
  name: 'Weather',
  description: 'Signed copy',
  category: 'productivity',
};
const current = { ...weather, version: '1.10.0', commit: 'a'.repeat(40), digest: 'b'.repeat(64) };
const patch = { ...current, version: '1.9.1', digest: 'c'.repeat(64) };
const url = 'https://github.com/Aides-Project/comp-weather/releases/tag/v1.10.0';
const empty = async () => new Map();

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'center-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const read = (path) => JSON.parse(readFileSync(join(dir, path)));
  const index = (locale = 'en') => read('component-center/v1/' + locale + '/index.json');
  const detail = (locale = 'en') => read(index(locale).entries[0].detail.path);
  const run = (entries, extra = {}, buildArt = empty) =>
    buildCenter({ catalog: { entries }, ...extra }, dir, { buildArt, onWarning: () => {} });
  return { dir, read, index, detail, run };
}

test('reviewed examples, features and assets never add listings or migrate to a different release', async (t) => {
  const { dir, index, detail, run } = fixture(t);
  const hashes = await run([weather], { chinese: { [weather.digest]: { name: '天气' } } });
  checkCenter(dir, hashes, [weather]);
  assert.equal(index('zh').entries[0].name, '天气');
  assert.equal(index().entries[0].englishName, 'Weather');
  assert.equal(index('zh').features[0].title, '周末适合去徒步吗？');
  assert.deepEqual(index().daily, ['weather']);
  assert.deepEqual(index().topics, []);
  assert.equal(detail().samples.length, 3);
  assert.match(detail('zh').usage, /经纬度发送给 Open-Meteo/);
  const path = join(dir, index().entries[0].detail.path);
  for (const change of [
    { repositoryID: 42 },
    { version: '1.0.1' },
    { minAidesVersion: '0.9.0' },
    { digest: current.digest },
    { commit: current.commit },
  ]) {
    await run([{ ...weather, ...change }]);
    assert.equal(detail().question, '');
    assert.equal(detail().usage, weather.description);
    assert.deepEqual(index().features, []);
    assert(!existsSync(path));
  }
  for (const change of [
    { ownerID: 42 },
    { repository: 'Other/comp-weather' },
    { paused: true },
    { withdrawn: true },
  ]) {
    await run([{ ...weather, ...change }]);
    assert.deepEqual(index().entries, []);
  }
  const withdrawn = await run([], { presentation: { weather: { history: [weather] } } });
  checkCenter(dir, withdrawn, [weather]);
  assert.deepEqual(index().entries, []);
  assert.notEqual(hashes.zh, withdrawn.zh);
});

test('a reviewed bilingual example complements the published guide only for the pinned release', async (t) => {
  const { index, detail, run } = fixture(t);
  const item = {
    ...weather,
    id: 'dictionary',
    name: 'Dictionary',
    repository: 'Aides-Project/comp-dictionary',
    repositoryID: 1508702439,
    minAidesVersion: '0.8.1',
    commit: '3f6619a6a310a7cb018d48e9afb5db5e2aeb11d5a4366104249f085b9d20226c',
    digest: '343ae82c8f80725a9cb2d846193b25dffd9f8c906655e7d942c50c4fb8dffe73',
  };
  const source = {
    presentation: {
      dictionary: {
        readme: {
          en: { sections: [{ id: 'overview', markdown: 'Published guide' }] },
          zh: { sections: [{ id: 'overview', markdown: '已发布的使用说明' }] },
        },
        history: [{ ...item, en: 'First release', zh: '首次发布' }],
      },
    },
  };
  await run([item], source);
  assert.equal(detail().usage, 'Published guide');
  assert.equal(detail('zh').usage, '已发布的使用说明');
  assert.match(detail().question, /scoop/);
  assert.match(detail('zh').result, /个人词条/);
  assert(index().entries[0].keywords.includes('查词并整理自己的例句'));
  await run([{ ...item, minAidesVersion: '0.9.0' }], source);
  assert.equal(detail('zh').question, '');
  assert.equal(detail().result, '');
});

test('release guide, localized keywords, mixed history and strictly matched release links', async (t) => {
  const { dir, index, detail, run } = fixture(t);
  const source = {
    presentation: {
      weather: {
        description: 'Evergreen',
        readme: {
          en: {
            sections: [
              { id: 'overview', markdown: 'Published text' },
              { id: 'examples', markdown: 'Example [label](https://example.org)' },
            ],
          },
          zh: { sections: [{ id: 'overview', markdown: '版本说明' }] },
        },
        history: [
          { ...patch, en: 'Older fix', url: url + '?redirect' },
          { ...current, en: 'Updated', zh: '更新', url },
        ],
      },
    },
    chinese: { [current.digest]: { name: '天气', description: '翻译' } },
  };
  const digest = await run([current], source);
  checkCenter(dir, digest, [current, patch]);
  assert.equal(index().entries[0].summary, 'Evergreen');
  assert.equal(index('zh').entries[0].summary, '翻译');
  assert.equal(detail('zh').usage, '版本说明\n\nExample label');
  assert.equal(detail().usage, 'Published text\n\nExample label');
  assert(index().entries[0].keywords.includes('版本说明'));
  assert.deepEqual(
    detail('zh').history.map((row) => [row.version, row.language, row.changes, row.releaseURL]),
    [
      [current.version, 'zh', '更新', url],
      [patch.version, 'en', 'Older fix', ''],
    ],
  );
  source.presentation.weather.history[0].paused = true;
  await run([current], source);
  assert.deepEqual(
    detail().history.map((row) => row.version),
    [current.version],
  );
  source.presentation.weather.history[1].withdrawn = true;
  await run([current], source);
  assert.deepEqual(index().entries, []);
  source.presentation.weather.history[1].commit = 'c'.repeat(64);
  await run([current], source);
  assert.equal(detail().usage, 'Signed copy');
  assert.equal(detail().history[0].changes, '');
  for (const change of [{ repositoryID: 42 }, { ownerID: 42 }, { repository: 'Other/comp-weather' }]) {
    const cache = previousCopy(
      { entries: [{ ...current, ...change }] },
      { ...source, entries: [current, patch] },
    );
    assert(!cache.weather);
  }
});

test('no markup, images, arbitrary link targets, oversized data or malformed text in a native guide', async (t) => {
  const { detail, run } = fixture(t);
  assert.equal(
    plainMarkdown('**text** ![banner](https://test.invalid) [read](javascript:foo)'),
    'text  read',
  );
  assert.equal(plainMarkdown('<script>oops</script>'), '');
  assert.equal(plainMarkdown('x'.repeat(8193)), '');
  await run([current], {
    presentation: {
      weather: {
        history: [{ ...current, en: '[fix](aides://install/test)' }],
        readme: {
          en: {
            sections: [
              { id: 'overview', markdown: 'https://untrusted.invalid' },
              { id: 'features', markdown: 'bad\u202eglyph' },
            ],
          },
        },
      },
    },
  });
  assert.equal(detail().usage, 'Signed copy');
  assert.equal(detail().history[0].changes, 'fix');
});

function colorArt(png) {
  return async (entries, stage) => {
    assert.deepEqual(entries, [current]);
    const sha256 = sha(png);
    const path = '/component-center/v1/assets/' + sha256 + '.png';
    mkdirSync(join(stage, 'component-center/v1/assets'));
    writeFileSync(join(stage, path), png);
    return new Map([
      [
        'weather',
        {
          color: [{ path, sha256, bytes: png.length, scale: 1, width: 72, height: 72 }],
          mono: [],
          illustration: [],
          banner: [],
        },
      ],
    ]);
  };
}

const icon = (background) =>
  sharp({ create: { width: 72, height: 72, channels: 4, background } })
    .png()
    .toBuffer();

test('Center publication rejects malformed static PNGs even with matching digests and sizes', async (t) => {
  const { dir, run } = fixture(t);
  const publish = async (bytes) => {
    const hashes = await run([current], {}, colorArt(bytes));
    checkCenter(dir, hashes, [current]);
  };
  const png = await icon('#000000');
  const header = png.subarray(0, 33);
  const end = png.subarray(-12);
  const chunk = (type, data) => {
    const result = Buffer.alloc(12 + data.length);
    result.writeUInt32BE(data.length);
    result.write(type, 4);
    result.set(data, 8);
    result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
    return result;
  };
  const image = (...chunks) => Buffer.concat([header, ...chunks, end]);
  const idat = (bytes) => chunk('IDAT', bytes);
  const stride = 72 * 4 + 1;
  const pixels = Buffer.alloc(72 * stride);
  const valid = deflateSync(pixels);
  await publish(image(idat(valid.subarray(0, 5)), idat(valid.subarray(5))));
  const badCRC = Buffer.from(png);
  badCRC[badCRC.length - 1] ^= 1;
  const badFilter = Buffer.from(pixels);
  badFilter[71 * stride] = 5;
  const density = chunk('pHYs', Buffer.alloc(9));
  for (const [reason, bytes] of Object.entries({
    truncated: header,
    badCRC,
    trailing: Buffer.concat([png, png]),
    animated: image(chunk('acTL', Buffer.from('0000000200000000', 'hex')), idat(valid)),
    metadata: image(chunk('zTXt', Buffer.from('a\0\0')), idat(valid)),
    duplicateDensity: image(density, density, idat(valid)),
    invalidFilter: image(idat(deflateSync(badFilter))),
    excessRow: image(idat(deflateSync(Buffer.alloc(73 * stride)))),
    shortRow: image(idat(deflateSync(pixels.subarray(1)))),
    secondStream: image(idat(valid), idat(valid)),
  }))
    await assert.rejects(publish(bytes), /Invalid static Center PNG/, reason);
});

test('image-only changes refresh the publication, corruption blocks staging and an outage falls back to text', async (t) => {
  const { dir, index, run } = fixture(t);
  const image = async (background) => run([current], {}, colorArt(await icon(background)));
  const before = await image('#000000');
  checkCenter(dir, before, [current]);
  assert.deepEqual(await image('#000000'), before);
  const path = join(dir, index().entries[0].assets.color[0].path);
  const next = await image('#ffffff');
  assert(!existsSync(path));
  assert.notEqual(before.en, next.en);
  assert.notEqual(before.zh, next.zh);
  checkCenter(dir, next, [current]);
  assert.throws(() => checkCenter(dir, before, [current]), /digest differs/);
  writeFileSync(join(dir, index().entries[0].detail.path), '{}');
  assert.throws(() => checkCenter(dir, next, [current]), /byte count/);
  const failed = await run([current], {}, async () => {
    throw Error('offline');
  });
  checkCenter(dir, failed, [current]);
  assert.deepEqual(index().entries[0].assets.color, []);
  assert.equal(index().entries[0].summary, 'Signed copy');
});
