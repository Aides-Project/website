import { it, expect } from 'vitest';
import { groupReleases, originalRelease } from '../../src/lib/delivery';

it('keeps all patches in their major.minor series, preserving publication order within each', () => {
  const history = ['1.10.1', '1.9.3', '1.10.0', '1.9.2', '0.10.1'].map((version) => ({ version }));
  expect(groupReleases(history)).toEqual([
    { series: '1.10', versions: [history[0], history[2]] },
    { series: '1.9', versions: [history[1], history[3]] },
    { series: '0.10', versions: [history[4]] },
  ]);
  expect(groupReleases([])).toEqual([]);
});

it('links to a published tag, including legacy offline snapshots, independently of verified downloads', () => {
  const note = { version: '1.2.3', tag: 'v1.2.3' };
  const url = 'https://github.com/Aides-Project/aides-app/releases/tag/v1.2.3';
  expect(originalRelease(note, [])).toBe(url);
  expect(originalRelease({ ...note, tag: note.version }, [])).toBe(url.replace('/v1', '/1'));
  expect(originalRelease(note, [note])).toBeUndefined();
  expect(originalRelease({ ...note, url }, [note])).toBe(url);
  for (const invalid of [url + '4', 'javascript:alert(1)', 'https://other.example/', url + '#fragment'])
    expect(originalRelease({ ...note, url: invalid }, [])).toBeUndefined();
  expect(originalRelease({ ...note, tag: 'v1.2.4' }, [])).toBeUndefined();
});
