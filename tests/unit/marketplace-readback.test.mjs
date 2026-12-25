import { expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { verifyMarketplace } from '../../scripts/verify-marketplace.mjs';
import { sha } from '../../scripts/upstream/mac.mjs';

const entry = {
  id: 'sample',
  repository: 'Aides-Project/comp-sample',
  commit: 'a'.repeat(40),
  name: 'Sample',
  digest: '1'.repeat(64),
  version: '1.2.0',
  minAidesVersion: '0.8.0',
  category: 'test',
  description: 'Signed description',
};
const repo = 'https://github.com/' + entry.repository;
const release = repo + '/releases/tag/v1.2.0';
const catalog = { schemaVersion: 2, revision: 17, entries: [entry] };
const fields = { registryV2: { revision: 17, schemaVersion: 2, digest: sha(JSON.stringify(catalog)) } };
const publication = { ...fields, digest: sha(JSON.stringify(fields)) };
const source = {
  catalog,
  installEnabled: false,
  chinese: { [entry.digest]: { description: '示例' } },
  presentation: {
    sample: {
      description: 'About',
      readme: {
        en: { sections: [{ id: 'features', title: 'Features', markdown: 'Read [a note](Note.md).' }] },
      },
      history: [
        { ...entry, en: 'Updates', zh: '更新', url: release },
        {
          version: '1.1.0',
          minAidesVersion: '0.7.0',
          commit: 'b'.repeat(40),
          withdrawn: true,
          en: 'Earlier',
        },
      ],
    },
  },
};

async function readback(change = (html) => html) {
  return verifyMarketplace(
    async (path) => {
      const zh = path.startsWith('/zh/');
      const description = zh ? '示例' : 'About';
      const blob = repo + '/blob/' + entry.commit + '/';
      const html = path.endsWith('/marketplace')
        ? `
      <div data-channel="2" data-revision="17"><span id="matched">1</span></div>
      <a class="entry" data-category="test" href="${path}/sample"><h2>Sample</h2>
      <p>${description}</p><span class="version">Test · 1.2.0</span></a>`
        : `
      <article><h1>Sample</h1><p class="sub">${description}</p>Aides 0.8.0+ ${entry.digest}
      <a href="${repo}/tree/${entry.commit}">1.2.0</a>
      <a data-download href="https://github.com/Aides-Project/aides-app/releases/latest">Download</a>
      <section id="readme"><a href="${blob}README.md">README</a>
        <div lang="en"><h3 id="readme-features">Features</h3>
        <div class="published-markdown">Read <a href="${blob}Note.md">a note</a>.</div></div>
      </section>
      <a href="#changelog">Changelog</a>
      <section id="changelog">
        <details open data-version="1.2.0"><summary><strong>v1.2.0</strong></summary>
        <h3 id="v1.2.0">Aides 0.8.0+</h3><div class="published-markdown">${zh ? '更新' : 'Updates'}</div>
        <a data-release href="${release}">GitHub Release</a><a href="#v1.2.0">Link</a></details>
        <details data-version="1.1.0"><summary><strong>v1.1.0</strong><span data-withdrawn>Withdrawn</span></summary>
        <h3 id="v1.1.0">Aides 0.7.0+</h3><div class="published-markdown">Earlier</div>
        <a href="#v1.1.0">Link</a></details>
      </section></article>`;
      return parseHTML(
        '<html lang="' + (zh ? 'zh-Hans' : 'en') + '"><body>' + (zh ? change(html) : html) + '</body></html>',
      ).document;
    },
    source,
    null,
    publication,
  );
}

it('checks both public pages including localized copy and immutable Markdown links', async () => {
  expect(await readback()).toBe(1);
});

it.each([
  '示例',
  'README.md',
  'Note.md',
  'Features',
  '更新',
  'Earlier',
  'id="v1.1.0"',
  'data-withdrawn',
  'Aides 0.7.0+',
  release,
  'open data-version',
])('rejects changed Marketplace output for %s', async (text) => {
  await expect(readback((html) => html.replace(text, 'changed'))).rejects.toThrow(/zh\/marketplace/);
});
