import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
function services() {
  const files = extended();
  files['connector.json'].allOf.push(
    { $ref: 'apple.json#/$defs/connector' },
    { $ref: 'drive.json#/$defs/connector' },
  );
  files['host.json'].allOf = [{ $ref: 'apple.json' }, { $ref: 'drive.json#/$defs/host' }];
  files['apple.json'] = { $id: base + 'apple.json', $ref: 'apple-matrix.json', $defs: { connector: {} } };
  files['apple-matrix.json'] = { $id: base + 'apple-matrix.json' };
  files['drive.json'] = { $id: base + 'drive.json', $defs: { connector: {}, host: {} } };
  return files;
}
const verify = (schemas) => verifySchemas(Object.keys(schemas), (file) => JSON.stringify(schemas[file]));

describe('offline v1 schema references', () => {
  it('accepts the original five schemas and complete host snapshots', () => {
    expect(verify(legacy)).toBe(5);
    expect(verify(extended())).toBe(6);
  });
  it('requires complete and referenced Apple and Drive extensions', () => {
    expect(verify(services())).toBe(9);
    const files = services();
    delete files['drive.json'].$defs.host;
    expect(() => verify(files)).toThrow('Unresolved schema reference drive.json#/$defs/host');
    files['host.json'].allOf.pop();
    expect(() => verify(files)).toThrow('Unexpected drive schema for host.json');
    files['connector.json'].allOf.pop();
    delete files['drive.json'];
    expect(verify(files)).toBe(8);
    delete files['apple-matrix.json'];
    expect(() => verify(files)).toThrow('Unresolved schema reference apple-matrix.json');
    delete files['apple.json'].$ref;
    expect(() => verify(files)).toThrow('Incomplete Apple schemas');
    const orphan = services();
    orphan['connector.json'].allOf.splice(2, 1);
    expect(() => verify(orphan)).toThrow('Unexpected apple schema for connector.json');
    orphan['apple.json'].$ref = 'https://example.invalid/apple-matrix.json';
    expect(() => verify(orphan)).toThrow('Unresolved schema reference');
  });
  it('keeps service group routes and the dedicated connector schema together', () => {
    const files = services();
    files['service-groups.json'] = {
      $id: base + 'service-groups.json',
      allOf: [{ $ref: 'connector.json' }, { $ref: 'service-group-routes.json' }],
    };
    files['service-group-routes.json'] = {
      $id: base + 'service-group-routes.json',
      $ref: 'service-groups.json',
    };
    expect(verify(files)).toBe(11);
    files['service-groups.json'].allOf.shift();
    expect(() => verify(files)).toThrow('Missing service connector schema');
    delete files['service-groups.json'];
    expect(() => verify(files)).toThrow('Unresolved schema reference');
  });
  it('resolves only the known OAuth chain and checks every local pointer', () => {
    const files = extended();
    const names = Object.keys(files);
    const v1 = '../oauth/v1/payload.json';
    const v2 = '../oauth/v2/payload.json';
    const reference = '../oauth/v2/reference.json';
    files[v1] = { $id: new URL(v1, base).href, $defs: { service: {} } };
    files[v2] = { $id: new URL(v2, base).href, $ref: '../v1/payload.json#/$defs/service' };
    files[reference] = { $id: new URL(reference, base).href, $ref: 'payload.json' };
    const check = () => verifySchemas(names, (file) => JSON.stringify(files[file]));
    files['host.json'].description = '../oauth/v1/payload.json';
    expect(check()).toBe(6);
    for (const name of ['connector.json', 'host.json']) {
      files[name].anyOf = [{ $ref: v1 }, { $ref: reference }];
    }
    expect(check()).toBe(9);
    files[v2].$ref = '../v1/payload.json#/$defs/unknown';
    expect(check).toThrow('Unresolved schema reference');
    files[v2].$ref = '../v1/unreviewed.json';
    expect(check).toThrow('Unresolved schema reference');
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
    const sync = (commit, ...args) =>
      execFileSync(execPath, [script, repo, commit, ...args], { cwd, stdio: 'pipe' });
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
    for (const [source, target] of Object.entries({
      'registry/verify.mts': 'scripts/upstream/registry.mts',
      'registry/keys.json': 'scripts/upstream/keys.json',
      'cli/lib/fields.mts': 'scripts/upstream/fields.mts',
      'cli/lib/archive.mts': 'scripts/upstream/archive.mts',
      'conformance/registry/vectors.json': 'tests/registry-vectors.json',
      'conformance/registry/channels.json': 'tests/registry-channels.json',
    })) {
      for (const file of [join(repo, source), join(cwd, target)]) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, source);
      }
    }
    mkdirSync(join(repo, 'specifications/oauth/v1'), { recursive: true });
    writeFileSync(join(repo, 'specifications/oauth/v1/README.md'), '# OAuth');
    writeFileSync(join(repo, 'specifications/v1/apple-routes.json'), '[]');
    writeFileSync(
      join(repo, 'specifications/v1/README.md'),
      '# Reference\n## Operations\n`op.<operation>` `field.<leaf>` `ui.<leaf>.<value>`\n[Apple](apple-routes.json) [Auth](../oauth/v1/README.md#issuer) [Cases](../../conformance/registry/) [Section](#operations)',
    );
    const latest = snapshot(services());
    rmSync(join(repo, 'specifications/v1/apple-routes.json'));
    const stale = snapshot({});
    writeFileSync(
      join(repo, 'specifications/v1/README.md'),
      '# Reference\n## Operations\n<script>alert(1)</script>',
    );
    const unsafe = snapshot({});
    sync(latest);
    expect(() => sync(unsafe)).toThrow();
    sync(latest, '--check');
    const doc = read('public/developers/components/permissions.md');
    expect(doc).toContain('/blob/' + latest + '/specifications/v1/apple-routes.json');
    expect(doc).toContain('/blob/' + latest + '/specifications/oauth/v1/README.md#issuer');
    expect(doc).toContain('/tree/' + latest + '/conformance/registry)');
    expect(doc).toContain('[Section](#operations)');
    expect(() => sync(stale)).toThrow('apple-routes.json');
    expect(JSON.parse(read('src/data/specifications.json')).commit).toBe(latest);
    writeFileSync(join(cwd, 'scripts/upstream/fields.mts'), 'changed');
    expect(() => sync(latest, '--check')).toThrow(
      'Mirror differs from reviewed commit: scripts/upstream/fields.mts',
    );
    sync(current);
    for (const file of ['apple.json', 'apple-matrix.json', 'drive.json']) {
      expect(() => read('public/schemas/v1/' + file)).toThrow(/ENOENT/);
    }
    expect(read('scripts/upstream/fields.mts')).toBe('changed');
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

describe('reviewed service and presentation contract', () => {
  const schema = (name) =>
    JSON.parse(readFileSync(new URL('../../public/schemas/v1/' + name + '.json', import.meta.url), 'utf8'));

  it('preserves older native pages and scopes the new controls to v4', () => {
    const ui = schema('ui');
    expect(ui.properties.presentationVersion.enum).toEqual([2, 3, 4]);
    expect(ui.if.properties.presentationVersion.const).toBe(4);
    expect(ui.then.oneOf).toContainEqual({ $ref: '#/$defs/mapPage' });
    expect(ui.$defs.mapPage.properties.layout.items.properties.type.const).toBe('map');
    expect(ui.$defs.v4controls.items.oneOf).toContainEqual({ $ref: '#/$defs/projection' });
    expect(ui.$defs.projection.properties.type.enum).toEqual(['plot', 'formula']);
    expect(ui.$defs.v4controls.items.oneOf).toContainEqual({ $ref: '#/$defs/slider' });
    expect(ui.$defs.slider.properties.type.const).toBe('slider');
    expect(ui.else.then.properties.layout.$ref).toBe('#/$defs/v3controls');
    expect(ui.else.else.then.properties.layout.$ref).toBe('#/$defs/v2controls');
    expect(ui.else.else.else.properties.layout.$ref).toBe('#/$defs/controls');
  });

  it('retains the Apple route table and separate Drive View and Agent constraints', () => {
    const matrix = schema('apple-matrix');
    const map = matrix.oneOf.find(
      (row) => row.properties.execution.properties.profile.const.id === 'apple.maps',
    );
    expect(map.oneOf.flatMap((rule) => rule.properties.id.enum)).toContain('route');
    const drive = schema('drive').$defs;
    expect(drive['googledrive-browse'].properties.availability.const).toEqual(['view']);
    expect(drive['googledriveagent-find'].properties.availability.const).toEqual(['agent']);
  });

  it('keeps prereleases and out-of-range versions below the Apple compatibility gate', async () => {
    const { supportsAppleVersion } = await import('../../scripts/upstream/fields.mts');
    for (const version of ['0.8.0', '0.8.1-beta.2', '9223372036854775808.0.0']) {
      expect(supportsAppleVersion(version)).toBe(false);
    }
    for (const version of ['0.8.1', '0.8.1+build.2', '1.0.0']) {
      expect(supportsAppleVersion(version)).toBe(true);
    }
  });
});

it('resolves both public Markdown mirrors against the reviewed service and control revision', () => {
  const read = (file) => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
  const { commit } = JSON.parse(read('src/data/specifications.json'));
  expect(read('scripts/upstream/README.md')).toContain(commit);
  const repository = 'https://github.com/Aides-Project/components/';
  for (const name of ['manifest', 'permissions']) {
    const doc = read('public/developers/components/' + name + '.md');
    for (const source of [
      'specifications/v1/apple-routes.json',
      'specifications/oauth/v1/README.md',
      'schemas/v1/drive.json',
      'conformance/controls/map.json',
      'conformance/controls/plot.json',
    ]) {
      expect(doc).toContain(repository + 'blob/' + commit + '/' + source);
    }
    expect(doc).toContain(repository + 'tree/' + commit + '/conformance/drive)');
    expect(doc).toContain('plotView:1');
    expect(doc).toContain('driveView:1');
    expect(doc).toContain('View or Widget linked to a WebDAV service');
    expect(doc).toContain('ui.kind.{file,folder,error}');
    expect(doc).toContain(
      'ui.status.{ok,empty,partial,restricted,rateLimited,unavailable,verified,pending,unknown,offline,unsupported}',
    );
    expect(doc).not.toMatch(/\]\((?!https:\/\/|#)/);
  }
});
