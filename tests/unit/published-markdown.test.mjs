import { describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { renderMarkdown, reviewReadme } from '../../scripts/published-markdown.mjs';

const origin = { repository: 'Aides-Project/comp-example', commit: 'a'.repeat(64) };
const root = `https://github.com/${origin.repository}/blob/${origin.commit}/`;
const render = (source, options = {}) =>
  parseHTML('<main>' + renderMarkdown(source, { ...origin, ...options }) + '</main>').document;
const excerpt = { id: 'overview', title: 'Overview', markdown: 'Start here.' };
const parsed = { sections: [excerpt], issues: ['Missing section: License'] };

describe('README excerpt verification', () => {
  it('preserves normalized Markdown, stops at unknown headings, and excludes development', () => {
    const feature = { id: 'features', title: 'Features', markdown: '### Sorting\n- Sort.' };
    const source =
      '\uFEFF# Example\r\n## Overview ##\r\nStart here.\r\n## Misc\r\nOther.\r\n' +
      '## Features\r\n### Sorting\r\n- Sort.\r\n## Development\r\nBuild.\r\n';
    const hidden = { id: 'development', title: 'Development', markdown: 'Build.' };
    const result = reviewReadme(source, { sections: [excerpt, feature, hidden], issues: parsed.issues });
    expect(result.sections).toEqual([excerpt, feature]);
    expect(result.issues).toEqual(['Missing section: License', 'Unverified README section: development']);
  });
  it('requires stable IDs for localized headings', () => {
    const sections = [{ ...excerpt, title: '概述', markdown: '开始。' }];
    const review = (label) =>
      reviewReadme('## ' + label + '\n开始。', { sections, issues: [] }, { locale: 'zh' }).sections;
    expect(review('概述 {#overview}')).toEqual(sections);
    expect(review('概述 {#features}')).toEqual([]);
    expect(review('概述')).toEqual([]);
  });
  it.each([
    '~~~\n## Overview\nStart here.\n~~~',
    '<!--\n## Overview\nStart here.\n-->',
    '> ## Overview\n> Start here.',
    '- item\n  ## Overview\n  Start here.',
    '## Overview\nStart here.\n## Overview\nStart here.',
    '## Overview\nChanged.',
    '## Overview {#features}\nStart here.',
    '## Overview\nStart here.\n### Additional text\nOther.',
  ])('drops unmatched, nested or ambiguous excerpts in %j', (source) => {
    const result = reviewReadme(source, parsed);
    expect(result.sections).toEqual([]);
    expect(result.issues).toContain('Unverified README section: overview');
  });
});

describe('untrusted publication Markdown', () => {
  it('renders only fixed tags and escaped text, without evaluating HTML or MDX', () => {
    const source = [
      '### Added',
      '- **Markup** and *emphasis* with `<button onclick="bad()">&`.',
      '> Example {throw new Error("MDX")}',
      '',
      '<script>bad()</script>',
      '',
      '<Widget {...payload} />',
      '',
      '~~~js',
      '</code></pre><img src=x onerror=bad()>',
      '~~~',
      '&lt;iframe&gt;',
    ].join('\n');
    const doc = render(source);
    expect(doc.querySelector('h4').textContent).toBe('Added');
    expect(doc.querySelector('ul li strong').textContent).toBe('Markup');
    expect(doc.querySelector('li em').textContent).toBe('emphasis');
    expect(doc.querySelector('li code').textContent).toBe('<button onclick="bad()">&');
    expect(doc.querySelector('pre code').textContent).toContain('</code></pre><img');
    expect(doc.querySelector('blockquote').textContent).toContain('{throw new Error("MDX")}');
    expect(doc.querySelector('main').textContent).toContain('<iframe>');
    expect(doc.querySelector('img,button,widget,iframe,script,[onclick],[onerror]')).toBeNull();
  });
  it('pins links, translated fragments and user-initiated image previews to the immutable blob viewer', () => {
    const doc = render(
      '[Guide](./docs/my%20guide.md#setup) [更新](#新增) ![Window](shot.png) ' +
        '[![Open](shot.png)](LICENSE) [Guide](' +
        root +
        'README.md)',
      { file: 'CHANGELOG.zh-Hans.md' },
    );
    const links = [...doc.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      root + 'docs/my%20guide.md#setup',
      root + 'CHANGELOG.zh-Hans.md#' + encodeURIComponent('新增'),
      root + 'shot.png',
      root + 'LICENSE',
      root + 'README.md',
    ]);
    expect(links[2].textContent).toBe('Window');
    expect(links.every((link) => link.getAttribute('rel') === 'noreferrer nofollow')).toBe(true);
    expect(doc.querySelector('img,[src],[srcset],a a,[download],[data-download]')).toBeNull();
  });
  it('rejects install instructions as links, mutable or foreign URLs, traversal and encoded delimiters', () => {
    const targets = [
      'aides://install/example',
      'aides&#58;//install/example',
      'javascript&#58;bad',
      'data:text/html;base64,AAAA',
      'file:///tmp/a.md',
      '//example.invalid/docs.md',
      'https://github.com/Aides-Project/comp-other/blob/' + origin.commit + '/README.md',
      'https://github.com/Aides-Project/comp-example/blob/main/README.md',
      'https://registry.aides.dev/packages/example/1.0.0/component.zip',
      'https://example.invalid/track.png',
      'https://github.com@example.invalid/docs.md',
      'release.zip',
      'setup.dmg',
      'guide.md?raw=1',
      '../escape.md',
      '/outside.md',
      'a/%2E./escape.md',
      'a/..%2Fescape.md',
      root + '%252e%252e/escape.md',
      'a%5Cb.md',
      'a%00.md',
      'a%0A.md',
      'a%22onclick%3Dbad.md',
      'a%ZZ.md',
      'a.svg',
    ];
    const input = targets.map((url) => '[Label](' + url + ') ![Alt](' + url + ')').join('\n\n');
    const doc = render(input + '\n\n[Label][ref]\n\n[ref]: aides://install/example');
    expect(doc.querySelector('a,img,[src],[href]')).toBeNull();
    expect(doc.querySelector('main').textContent).toContain('Label');
    expect(doc.querySelector('main').textContent).toContain('Alt');
  });
  it('accepts both catalog commit formats, never a branch, alternate owner or arbitrary filename', () => {
    const source = '[Guide](README.md)';
    for (const length of [40, 64]) {
      const commit = 'b'.repeat(length);
      expect(render(source, { commit }).querySelector('a').getAttribute('href')).toContain('/blob/' + commit);
    }
    for (const patch of [
      { commit: 'main' },
      { commit: 'a'.repeat(41) },
      { repository: 'other/comp-example' },
      { repository: 'Aides-Project/comp-example/../..' },
      { file: '../README.md' },
    ])
      expect(renderMarkdown(source, { ...origin, ...patch })).toBe('');
  });
  it('bounds input size in bytes and rejects oversized lines', () => {
    const oversized = '文\n'.repeat(65537);
    expect(() => reviewReadme(oversized, parsed)).toThrow('256 KiB');
    expect(renderMarkdown(oversized, origin)).toBe('');
    expect(renderMarkdown('x'.repeat(8193), origin)).toBe('');
  });
});
