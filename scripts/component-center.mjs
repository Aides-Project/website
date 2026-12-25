// Project only verified, current Marketplace entries. The result is display
// metadata. A client still needs the signed catalog for every action.
import {
  mkdirSync,
  writeFileSync,
  rmSync,
  readdirSync,
  unlinkSync,
  mkdtempSync,
  renameSync,
  existsSync,
} from 'node:fs';
import { join } from 'node:path';
import { publishedCopy } from '../src/lib/publication.ts';
import { sha, compare } from './upstream/mac.mjs';
import { idPattern, ownerID, versionPattern } from './upstream/registry.mts';
import { plainMarkdown } from './published-markdown.mjs';
import { example } from './center-copy.mjs';

const encode = (value) => Buffer.from(JSON.stringify(value) + '\n');
const schemaVersion = 1;
const emptyArt = { color: [], mono: [], illustration: [], banner: [] };
const root = 'component-center/v1';
const identity = ({ id, repositoryID, ownerID, version, commit, digest, minAidesVersion }) => ({
  id,
  repositoryID,
  ownerID,
  version,
  commit,
  digest,
  minAidesVersion,
});
const current = (item, row) =>
  ['version', 'commit', 'digest', 'minAidesVersion'].every((field) => item[field] === row[field]);
const available = (row) => !row.paused && !row.withdrawn;
const groups = [
  ['research', 'Organize research', '整理研究资料', 'blue', ['library', 'pdf', 'notes', 'flashcards']],
  ['review', 'Prepare a code review', '准备代码审查', 'purple', ['github', 'git', 'log-viewer', 'terminal']],
  ['spending', 'Review weekly spending', '回顾本周开销', 'sand', ['finance', 'spreadsheets', 'data-tools']],
];

function discovery(items, locale) {
  const zh = locale === 'zh';
  const reviewed = new Map(
    items.flatMap((item) => {
      const copy = example(item, locale);
      return copy ? [[item.id, copy]] : [];
    }),
  );
  const features = ['weather', 'library', 'finance']
    .filter((id) => reviewed.has(id))
    .map((id) => ({
      id,
      title: reviewed.get(id).question,
      subtitle:
        id === 'weather'
          ? zh
            ? '查看目的地未来三天的天气，挑个好日子出发。'
            : 'Check the three-day forecast and pick a day to head out.'
          : reviewed.get(id).summary,
    }));
  const preferred = ['calendar', 'library', 'github', 'finance', 'files', 'tasks'];
  const daily = [...new Set([...preferred, ...reviewed.keys()])].filter((id) => reviewed.has(id)).slice(0, 6);
  const topics = groups.flatMap(([id, en, cn, tint, ids]) => {
    const members = ids.filter((key) => reviewed.has(key));
    return members.length ? [{ id, title: zh ? cn : en, tint, imageID: members[0], members }] : [];
  });
  return { features, daily, topics };
}

function safe(text, max = 2048) {
  if (
    typeof text !== 'string' ||
    !text.isWellFormed() ||
    /[<>\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]|(?:https?:\/\/|aides:|javascript:|file:\/\/|data:text\/)/iu.test(
      text,
    )
  )
    return '';
  const value = text.trim();
  return Buffer.byteLength(value) <= max ? value : '';
}
const excerpt = (text) => safe(plainMarkdown(text), 16384);

function project(item, locale, source) {
  const copy = publishedCopy(item, locale, source);
  const reviewed = example(item, locale);
  const zh = locale === 'zh';
  const localized = zh && source.chinese?.[item.digest];
  const englishName = safe(item.name, 512);
  const name = safe(localized?.name, 512) || englishName;
  const summary = reviewed?.summary || safe(copy.description) || safe(item.description);
  const question = reviewed?.question ?? '';
  const result = reviewed?.result ?? '';
  const samples =
    item.id === 'weather' && reviewed
      ? [
          { label: zh ? '周五' : 'Fri', value: '9° – 17°', symbol: 'cloud.sun' },
          { label: zh ? '周六' : 'Sat', value: '11° – 21°', symbol: 'sun.max' },
          { label: zh ? '周日' : 'Sun', value: '10° – 15°', symbol: 'cloud.rain' },
        ]
      : [];
  const sections = copy.sections.map((s) => excerpt(s.markdown)).filter(Boolean);
  const usage =
    safe(sections.join('\n\n'), 16384) ||
    sections[0] ||
    reviewed?.usage ||
    safe(localized?.description) ||
    safe(item.description);
  const history = copy.history
    .filter(available)
    .map((row) => ({
      version: row.version,
      changes: excerpt(row.markdown),
      language: row.lang,
      minAidesVersion: row.minAidesVersion,
      releaseURL: row.url ?? '',
    }))
    .sort((a, b) => compare(b.version, a.version));
  return {
    name,
    englishName,
    summary,
    guideExamples: excerpt(copy.sections.find((section) => section.id === 'examples')?.markdown),
    detail: { schemaVersion, locale, ...identity(item), usage, question, result, samples, history },
  };
}

function keywords(item, copies) {
  const words = [item.id, item.category, item.description];
  for (const {
    name,
    summary,
    guideExamples,
    detail: { usage, question, result },
  } of copies) {
    words.push(name, summary, question, result, guideExamples);
    words.push(...usage.split('\n').filter(Boolean).slice(0, 2));
  }
  return [...new Set(words.map((word) => safe(word, 512)).filter(Boolean))].slice(0, 16);
}

function eligible(item, source) {
  const { id, repository, repositoryID, version, commit, digest, minAidesVersion } = item;
  if (
    !idPattern.test(id) ||
    repository !== 'Aides-Project/comp-' + id ||
    item.ownerID !== ownerID ||
    !Number.isSafeInteger(repositoryID) ||
    repositoryID < 1 ||
    !versionPattern.test(version) ||
    !versionPattern.test(minAidesVersion) ||
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ||
    !/^[a-f0-9]{64}$/.test(digest) ||
    !available(item)
  )
    return false;
  return !source.presentation?.[id]?.history?.some((row) => current(item, row) && !available(row));
}

export async function buildCenter(
  source,
  outputDir,
  { buildArt, cacheDir, repositories, onWarning = console.warn } = {},
) {
  const items = (source.catalog?.entries ?? []).filter((item) => eligible(item, source));
  const locales = ['en', 'zh'];
  mkdirSync(outputDir, { recursive: true });
  const stage = mkdtempSync(join(outputDir, '.center-'));
  const directory = join(stage, root);

  try {
    mkdirSync(join(directory, 'details'), { recursive: true });
    let assets = new Map();
    try {
      buildArt ??= (await import('./center-art.mjs')).buildCenterArt;
      assets = await buildArt(items, stage, { cacheDir, repositories, onWarning });
    } catch {
      onWarning('Component artwork unavailable. Using text and local icons.');
    }
    const records = { en: [], zh: [] };
    for (const item of items) {
      try {
        const copies = locales.map((locale) => project(item, locale, source));
        const terms = keywords(item, copies);
        const rows = copies.map(({ name, englishName, summary, detail }) => {
          const bytes = encode(detail);
          if (!name || !englishName || bytes.length > 512 * 1024) throw Error('Invalid display copy');
          const sha256 = sha(bytes);
          const path = '/' + root + '/details/' + sha256 + '.json';
          return {
            bytes,
            row: {
              ...identity(item),
              name,
              englishName,
              summary,
              keywords: terms,
              assets: assets.get(item.id) ?? emptyArt,
              detail: { path, sha256, bytes: bytes.length },
            },
          };
        });
        for (const [i, { bytes, row }] of rows.entries()) {
          writeFileSync(join(stage, row.detail.path), bytes);
          records[locales[i]].push(row);
        }
      } catch {
        onWarning(item.id + ': could not project display copy');
      }
    }
    // An optional asset or copy failure can leave unreferenced objects in
    // staging. Only referenced, digest-addressed files enter the publication.
    const objects = new Set(
      records.en.flatMap((row) =>
        Object.values(row.assets)
          .flat()
          .map((a) => a.sha256 + '.png'),
      ),
    );
    const artDir = join(directory, 'assets');
    if (existsSync(artDir))
      for (const file of readdirSync(artDir)) {
        if (!objects.has(file)) unlinkSync(join(artDir, file));
      }
    const hashes = {};
    for (const locale of locales) {
      const entries = records[locale];
      const bytes = encode({ schemaVersion, locale, entries, ...discovery(entries, locale) });
      if (bytes.length > 2 * 1024 * 1024) throw Error('Component Center index exceeds limit');
      mkdirSync(join(directory, locale), { recursive: true });
      writeFileSync(join(directory, locale, 'index.json'), bytes);
      hashes[locale] = sha(bytes);
    }
    const target = join(outputDir, root);
    mkdirSync(join(outputDir, 'component-center'), { recursive: true });
    const previous = join(stage, 'previous');
    if (existsSync(target)) renameSync(target, previous);
    try {
      renameSync(directory, target);
    } catch (error) {
      if (existsSync(previous)) renameSync(previous, target);
      throw error;
    }
    return hashes;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
