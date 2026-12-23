import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execPath } from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import { verifySchemas } from '../../scripts/specification-schemas.mjs';

const script = fileURLToPath(new URL('../../scripts/sync-specifications.mjs', import.meta.url));
const base = 'https://raw.githubusercontent.com/Aides-Project/components/main/schemas/v1/';
const legacy = Object.fromEntries(
  ['component', 'connector', 'shape', 'ui', 'locale'].map((name) => [
    name + '.json',
    { $id: base + name + '.json' },
  ]),
);
const extended = () => ({
  ...legacy,
  'connector.json': {
    ...legacy['connector.json'],
    allOf: [{ $ref: 'host.json' }, { $ref: 'host.json#/$defs/execution' }],
  },
  'host.json': {
    $id: base + 'host.json',
    $defs: { execution: { $ref: '#/$defs/settings' }, settings: { type: 'object' } },
  },
});
const verify = (schemas) => verifySchemas(Object.keys(schemas), (file) => JSON.stringify(schemas[file]));

describe('offline v1 schema references', () => {
  it('accepts the original five schemas and complete host snapshots', () => {
    expect(verify(legacy)).toBe(5);
    expect(verify(extended())).toBe(6);
  });
  it('requires the host file, its execution definition and internal references together', () => {
    const files = extended();
    delete files['host.json'].$defs.settings;
    expect(() => verify(files)).toThrow('Unresolved schema reference #/$defs/settings');
    delete files['host.json'].$defs.execution;
    expect(() => verify(files)).toThrow('Unresolved schema reference host.json#/$defs/execution');
    delete files['host.json'];
    expect(() => verify(files)).toThrow('Unresolved schema reference host.json');
  });
  it('rejects unreviewed files, stale extensions, foreign identities and inherited pointer targets', () => {
    expect(() => verify({ ...legacy, 'extra.json': {} })).toThrow('Unexpected v1 schema inventory');
    expect(() => verify({ ...extended(), ...legacy })).toThrow('Unexpected host schema');
    const files = extended();
    files['host.json'].$id = 'https://example.invalid/schemas/v1/host.json';
    expect(() => verify(files)).toThrow();
    files['host.json'].$id = base + 'host.json';
    files['host.json'].$defs.execution.$ref = '#/constructor';
    expect(() => verify(files)).toThrow('Unresolved schema reference');
  });
});

it('imports only reviewed Git blobs and preserves the last snapshot if verification fails', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'site-spec-'));
  try {
    const repo = join(cwd, 'upstream');
    const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
    const path = (name) => join(repo, 'schemas/v1', name);
    const read = (file) => readFileSync(join(cwd, file), 'utf8');
    const sync = (commit) => execFileSync(execPath, [script, repo, commit], { cwd, stdio: 'pipe' });
    function snapshot(files) {
      for (const [name, json] of Object.entries(files)) writeFileSync(path(name), JSON.stringify(json));
      git('add', '.');
      git(
        '-c',
        'user.name=test',
        '-c',
        'user.email=test@example.invalid',
        'commit',
        '--no-gpg-sign',
        '-m',
        'test',
      );
      return git('rev-parse', 'HEAD');
    }
    mkdirSync(join(cwd, 'src/data'), { recursive: true });
    mkdirSync(join(repo, 'schemas/v1'), { recursive: true });
    mkdirSync(join(repo, 'specifications/v1'), { recursive: true });
    git('init', '--object-format=sha1', '-b', 'test');
    writeFileSync(join(repo, 'specifications/v1/README.md'), '# Reference\n## Operations\n');
    const original = snapshot(legacy);
    const current = snapshot(extended());
    rmSync(path('host.json'));
    const broken = snapshot({ 'shape.json': { ...legacy['shape.json'], title: 'partial' } });
    sync(current);
    expect(JSON.parse(read('public/schemas/v1/host.json'))).toEqual(extended()['host.json']);
    expect(read('public/developers/components/permissions.md')).toContain('/blob/' + current + '/');
    expect(() => sync(broken)).toThrow('Unresolved schema reference host.json');
    expect(JSON.parse(read('src/data/specifications.json')).commit).toBe(current);
    expect(JSON.parse(read('public/schemas/v1/shape.json'))).toEqual(legacy['shape.json']);
    sync(original);
    expect(() => read('public/schemas/v1/host.json')).toThrow(/ENOENT/);
    expect(JSON.parse(read('src/data/specifications.json')).commit).toBe(original);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
