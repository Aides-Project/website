// Import reviewed documentation as static text only. Never run source checkout code.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { optionalSchemas, verifySchemas } from './specification-schemas.mjs';

const [, , source, commit, mode] = process.argv;
assert(source && /^[a-f0-9]{40}$/.test(commit), 'provide a components checkout and full reviewed commit');
assert(mode === undefined || mode === '--check', 'unknown mode');
const git = (...args) =>
  execFileSync('git', ['--no-replace-objects', '-C', source, ...args], { encoding: 'utf8', maxBuffer: 524288 });
assert.equal(git('cat-file', '-t', commit).trim(), 'commit');
const read = (path) => git('cat-file', 'blob', commit + ':' + path);
const base = 'https://github.com/Aides-Project/components/blob/' + commit + '/';
const files = git('ls-tree', '-z', '--name-only', commit + ':schemas/v1')
  .split('\0')
  .filter(Boolean);
const outputs = new Map();
verifySchemas(files, (file) => {
  const raw = read('schemas/v1/' + file);
  outputs.set('public/schemas/v1/' + file, raw);
  return raw;
});

// Links to sibling specifications, the Apple routes and directories must
// resolve at this exact revision even when read outside the source tree.
const markdown = read('specifications/v1/README.md');
assert(!/<\/?[a-zA-Z]|javascript:|data:text|\]\(\/\//i.test(markdown));
const spec = markdown.replaceAll(/\]\(([^)]+)\)/g, (link, target) => {
  if (target.startsWith('#') || target.startsWith('https://')) return link;
  assert(/^[\w.-][\w./-]*(?:#[\w-]+)?$/.test(target), 'Unexpected Markdown target ' + target);
  const [relative, anchor] = target.split('#');
  const path = posix.join('specifications/v1', relative).replace(/\/$/, '');
  assert(path !== '..' && !path.startsWith('../'), 'Markdown target outside repository');
  const type = git('cat-file', '-t', commit + ':' + path).trim();
  assert(type === 'blob' || type === 'tree', 'Unsupported Markdown target ' + target);
  const prefix = type === 'tree' ? base.replace('/blob/', '/tree/') : base;
  return '](' + prefix + path + (anchor ? '#' + anchor : '') + ')';
});
const at = spec.indexOf('## Operations');
assert(at > 0);
const link =
  '\n\n[Component Schema v1](' + base + 'specifications/v1/README.md) · [MIT license](' + base + 'LICENSE)\n';
outputs.set('public/developers/components/manifest.md', spec + link);
outputs.set('public/developers/components/permissions.md', '# Permissions and operations\n\n' + spec.slice(at) + link);
outputs.set('src/data/specifications.json', JSON.stringify({ commit }) + '\n');

if (mode === '--check') {
  assert.deepEqual(readdirSync('public/schemas/v1').sort(), files.toSorted());
  // Compare independently reviewed executable mirrors, vectors and keys.
  // This importer must not replace them.
  for (const [file, path] of Object.entries({
    'scripts/upstream/registry.mts': 'registry/verify.mts',
    'scripts/upstream/fields.mts': 'cli/lib/fields.mts',
    'scripts/upstream/archive.mts': 'cli/lib/archive.mts',
    'scripts/upstream/keys.json': 'registry/keys.json',
    'tests/registry-vectors.json': 'conformance/registry/vectors.json',
    'tests/registry-channels.json': 'conformance/registry/channels.json',
  })) outputs.set(file, read(path));
  for (const [file, raw] of outputs) {
    assert(readFileSync(file).equals(Buffer.from(raw)), 'Mirror differs from reviewed commit: ' + file);
  }
} else {
  // Only replace the snapshot after all schema references and the Markdown pass validation.
  mkdirSync('public/schemas/v1', { recursive: true });
  mkdirSync('public/developers/components', { recursive: true });
  for (const [file, raw] of outputs) writeFileSync(file, raw);
  for (const name of optionalSchemas) {
    if (!files.includes(name)) rmSync('public/schemas/v1/' + name, { force: true });
  }
}
