import { it, expect } from 'vitest';
import { upcoming } from '../../src/lib/upcoming';
import copy from '../../src/data/upcoming.json';

it('retires the preview when the version is published or superseded', () => {
  expect(upcoming([])).toEqual(copy);
  expect(upcoming([{ version: copy.version }])).toBeUndefined();
  expect(upcoming([{ version: '99.0.0' }])).toBeUndefined();
});

it('rejects publication facts, invalid versions and incomplete translations', () => {
  for (const change of [
    { publishedAt: '' },
    { tag: copy.version },
    { commit: '' },
    { downloadURL: '' },
    { version: '../notes' },
    { version: 'v' + copy.version },
    { zh: { ...copy.zh, upgrade: [] } },
    { zh: { ...copy.zh, added: [] } },
    { zh: { added: [], improved: [], fixed: [] }, en: { added: [], improved: [], fixed: [] } },
    { en: { ...copy.en, added: ['<p>'] } },
  ])
    expect(() => upcoming([], { ...copy, ...change })).toThrow();
});
