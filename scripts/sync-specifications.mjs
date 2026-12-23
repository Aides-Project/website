// Import reviewed documentation as static text only. Never run source checkout code.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { verifySchemas } from './specification-schemas.mjs';

const [, , source, commit] = process.argv;
assert(source && /^[a-f0-9]{40}$/.test(commit), 'provide a components checkout and full reviewed commit');
const git = (...args) =>
  execFileSync('git', ['-C', source, ...args], { encoding: 'utf8', maxBuffer: 524288 });
assert.equal(git('cat-file', '-t', commit).trim(), 'commit');
const read = (path) => git('cat-file', 'blob', commit + ':' + path);
const base = 'https://github.com/Aides-Project/components/blob/' + commit + '/';
const files = git('ls-tree', '-z', '--name-only', commit + ':schemas/v1')
  .split('\0')
  .filter(Boolean);
const schemas = new Map();
verifySchemas(files, (file) => {
  const raw = read('schemas/v1/' + file);
  schemas.set(file, raw);
  return raw;
});
const spec = read('specifications/v1/README.md')
  .replaceAll('](../../', '](' + base)
  .replace(base + 'examples/writing)', base.replace('/blob/', '/tree/') + 'examples/writing)');
assert(!/<\/?[a-zA-Z]|javascript:|data:text|\]\(\/\//i.test(spec));
const at = spec.indexOf('## Operations');
assert(at > 0);
const link =
  '\n\n[Component Schema v1](' + base + 'specifications/v1/README.md) · [MIT license](' + base + 'LICENSE)\n';

// Only replace the snapshot after all schema references and the Markdown pass validation.
mkdirSync('public/schemas/v1', { recursive: true });
mkdirSync('public/developers/components', { recursive: true });
for (const [file, raw] of schemas) writeFileSync('public/schemas/v1/' + file, raw);
if (!schemas.has('host.json')) rmSync('public/schemas/v1/host.json', { force: true });
writeFileSync('public/developers/components/manifest.md', spec + link);
writeFileSync(
  'public/developers/components/permissions.md',
  '# Permissions and operations\n\n' + spec.slice(at) + link,
);
writeFileSync('src/data/specifications.json', JSON.stringify({ commit }) + '\n');
