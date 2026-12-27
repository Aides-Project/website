import assert from 'node:assert/strict';

const base = 'https://raw.githubusercontent.com/Aides-Project/components/main/schemas/v1/';
const required = ['component.json', 'connector.json', 'shape.json', 'ui.json', 'locale.json'];

// Optional files and the schemas that must apply them. Older snapshots omit
// the extensions and their references together.
const extensions = {
  'host.json': ['connector.json'],
  'apple.json': ['connector.json', 'host.json'],
  'apple-matrix.json': ['apple.json'],
  'drive.json': ['connector.json', 'host.json'],
  'service-groups.json': ['service-group-routes.json'],
  'service-group-routes.json': ['service-groups.json'],
};
export const optionalSchemas = Object.keys(extensions);

// Only these three transitive OAuth references may leave schemas/v1.
// Request them by fixed path, never by an upstream-provided filename.
const oauth = {
  '../oauth/v1/payload.json': ['connector.json', 'host.json', '../oauth/v2/payload.json'],
  '../oauth/v2/reference.json': ['connector.json', 'host.json'],
  '../oauth/v2/payload.json': ['../oauth/v2/reference.json'],
};
export const oauthSchemas = Object.keys(oauth);
const url = (name) => new URL(name, base).href;

// Resolve references against these reviewed blobs only, never over the network.
export function verifySchemas(files, read) {
  const names = [...required, ...optionalSchemas.filter((name) => files.includes(name))];
  assert.deepEqual(files.toSorted(), names.toSorted(), 'Unexpected v1 schema inventory');
  const schemas = new Map();
  function load(name) {
    const schema = JSON.parse(read(name));
    assert.equal(schema.$id, url(name));
    schemas.set(schema.$id, schema);
  }

  for (const name of names) load(name);
  const references = new Map();
  function checkRefs(value, id) {
    if (!value || typeof value !== 'object') return;
    if (Object.hasOwn(value, '$ref')) {
      assert.equal(typeof value.$ref, 'string');
      const [root, pointer] = new URL(value.$ref, id).href.split('#');
      references.get(id).add(root);
      if (!schemas.has(root) && oauthSchemas.some((name) => url(name) === root)) {
        for (const name of oauthSchemas) load(name);
      }
      let target = schemas.get(root);
      if (pointer) {
        assert(pointer.startsWith('/'), 'Unsupported schema fragment ' + value.$ref);
        for (const part of pointer.slice(1).split('/')) {
          const key = decodeURIComponent(part).replaceAll('~1', '/').replaceAll('~0', '~');
          target = target && Object.hasOwn(target, key) ? target[key] : undefined;
        }
      }
      assert(
        typeof target === 'boolean' || (target && typeof target === 'object' && !Array.isArray(target)),
        'Unresolved schema reference ' + value.$ref,
      );
    }
    for (const item of Object.values(value)) checkRefs(item, id);
  }
  // Map traversal also validates the fixed OAuth files loaded during reference resolution.
  for (const [id, schema] of schemas) {
    references.set(id, new Set());
    checkRefs(schema, id);
  }
  assert.equal(files.includes('apple.json'), files.includes('apple-matrix.json'), 'Incomplete Apple schemas');
  assert.equal(
    files.includes('service-groups.json'),
    files.includes('service-group-routes.json'),
    'Incomplete service group schemas',
  );
  if (files.includes('service-groups.json')) {
    assert(
      references.get(url('service-groups.json')).has(url('connector.json')),
      'Missing service connector schema',
    );
  }
  for (const [file, parents] of Object.entries({ ...extensions, ...oauth })) {
    if (!schemas.has(url(file))) continue;
    for (const parent of parents) {
      assert(
        references.get(url(parent))?.has(url(file)),
        'Unexpected ' + file.slice(0, -5) + ' schema for ' + parent,
      );
    }
  }
  return schemas.size;
}
