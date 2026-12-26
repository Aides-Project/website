import assert from 'node:assert/strict';

export const immutable = 'public, max-age=31536000, immutable, no-transform';
export const revalidate = 'public, max-age=0, must-revalidate, no-transform';

// Only the prefix rules emitted by headers.mjs. Apply matching patterns in
// byte order and detach before assigning, including in the local preview.
export function assetHeaders(text) {
  const rules = new Map();
  let rule;
  for (const line of text.trimEnd().split('\n')) {
    if (line.startsWith('/')) {
      assert(/^\/(?:[\w-]+\/)*\*$/.test(line) && !rules.has(line), line);
      rule = { remove: [], add: [] };
      rules.set(line, rule);
    } else if (line.startsWith('  ! ')) {
      rule.remove.push(line.slice(4));
    } else {
      const split = line.indexOf(':');
      assert(split > 2 && line.startsWith('  '), 'Invalid header line');
      rule.add.push([line.slice(2, split), line.slice(split + 1).trim()]);
    }
  }
  const sorted = [...rules.keys()].sort();
  return (path) => {
    const headers = new Headers();
    for (const pattern of sorted) {
      if (!path.startsWith(pattern.slice(0, -1))) continue;
      const { remove, add } = rules.get(pattern);
      for (const name of remove) headers.delete(name);
      for (const [name, value] of add) headers.append(name, value);
    }
    return headers;
  };
}

export function checkAssetHeaders(text) {
  const headers = assetHeaders(text);
  for (const path of [
    '/marketplace',
    '/zh/marketplace',
    '/screenshots/chat.webp',
    '/publication.json',
    '/component-artwork/v1/index.json',
    '/component-center/v1/en/index.json',
    '/component-center/v1/zh/index.json',
  ])
    assert.equal(headers(path).get('cache-control'), revalidate, path);
  for (const prefix of [
    'icon-previews',
    'component-center/v1/assets',
    'component-center/v1/details',
    'component-artwork/v1/assets',
  ]) {
    assert.equal(headers('/' + prefix + '/').get('cache-control'), immutable, prefix);
  }
}
