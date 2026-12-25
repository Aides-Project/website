import { expect, it } from 'vitest';
import type { Component } from '../../src/lib/delivery';
import { entryLabel, presentation } from '../../src/lib/marketplace';

it('labels each entry type in both languages', () => {
  const kinds = ['connector', 'skill', 'view', 'widget'];
  expect(kinds.map((kind) => entryLabel(kind, 'zh'))).toEqual(['连接器', '技能', '视图', '小组件']);
  expect(kinds.map((kind) => entryLabel(kind, 'en'))).toEqual(['Connector', 'Skill', 'View', 'Widget']);
});

const current = {
  version: '2.0.0',
  commit: 'a'.repeat(40),
  minAidesVersion: '0.8.0',
  digest: '2'.repeat(64),
};
const item: Component = {
  ...current,
  id: 'sample',
  name: 'Sample',
  repository: 'Aides-Project/comp-sample',
  description: 'Signed summary',
  category: 'sample',
  ownerID: 1,
  repositoryID: 2,
  entries: [],
  capabilities: [],
  filename: 'sample.zip',
  size: 1,
};
const published = {
  description: 'GitHub About',
  readme: {
    en: {
      sections: [
        { id: 'development', title: 'Development', markdown: 'build' },
        { id: 'examples', title: 'Examples', markdown: 'Try this' },
        { id: 'overview', title: 'Overview', markdown: 'Summary' },
      ],
    },
    zh: { sections: [{ id: 'overview', title: '概览', markdown: '简介' }] },
  },
  history: [
    {
      ...current,
      en: 'New',
      zh: '新增',
      url: 'https://github.com/Aides-Project/comp-sample/releases/tag/v2.0.0',
    },
    {
      version: '1.0.0',
      commit: 'b'.repeat(40),
      minAidesVersion: '0.6.0',
      digest: '1'.repeat(64),
      en: 'Original version',
      withdrawn: true,
      url: 'https://github.com/Aides-Project/comp-sample/releases/latest',
    },
  ],
};
const copy = {
  presentation: { sample: published },
  chinese: { [item.digest]: { description: '已签名的简介', name: '示例' } },
};

it('prefers GitHub About in English and verified localized copy in Chinese', () => {
  expect(presentation(item, 'en', copy).description).toBe('GitHub About');
  expect(presentation(item, 'zh', copy)).toMatchObject({
    name: '示例 · Sample',
    description: '已签名的简介',
    descriptionLang: 'zh',
  });
  expect(presentation(item, 'zh', { presentation: copy.presentation })).toMatchObject({
    description: 'GitHub About',
    descriptionLang: 'en',
  });
  expect(
    presentation(item, 'en', { presentation: { sample: { ...published, description: '  ' } } }).description,
  ).toBe(item.description);
});

it('keeps only user sections and falls back by section and release', () => {
  const output = presentation(item, 'zh', copy);
  expect(output.sections).toEqual([
    { id: 'overview', title: '概览', markdown: '简介', lang: 'zh' },
    { id: 'examples', title: 'Examples', markdown: 'Try this', lang: 'en' },
  ]);
  expect(output.history).toMatchObject([
    { version: '2.0.0', markdown: '新增', lang: 'zh', url: published.history[0].url },
    {
      version: '1.0.0',
      minAidesVersion: '0.6.0',
      markdown: 'Original version',
      lang: 'en',
      withdrawn: true,
      url: undefined,
      publishedAt: undefined,
    },
  ]);
  expect(presentation(item, 'en', copy).history[0].markdown).toBe('New');
});

it('does not reuse presentation from a different package, commit or catalog entry', () => {
  for (const changed of [
    { digest: '3'.repeat(64) },
    { commit: 'c'.repeat(40) },
    { id: 'different' },
    { id: 'constructor' },
    { version: '2.0.1' },
  ]) {
    const next = { ...item, ...changed };
    const result = presentation(next, 'en', copy);
    expect(result.description).toBe(item.description);
    expect(result.sections).toEqual([]);
    expect(result.history).toMatchObject([
      { version: next.version, commit: next.commit, url: undefined, markdown: undefined },
    ]);
  }
});

it.each(['paused', 'withdrawn'])(
  'ignores a conflicting %s flag on a signed current recommendation',
  (flag) => {
    const altered = { ...published, history: [{ ...current, [flag]: true }] };
    expect(presentation(item, 'en', { presentation: { sample: altered } })).toMatchObject({
      historyConflict: true,
      description: item.description,
      sections: [],
      history: [{ version: current.version, url: undefined, markdown: undefined }],
    });
  },
);
