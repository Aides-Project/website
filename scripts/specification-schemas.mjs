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
};
export const optionalSchemas = Object.keys(extensions);

// Resolve references against these reviewed blobs only, never over the network.
export function verifySchemas(files, read) {
  const names = [...required, ...optionalSchemas.filter((name) => files.includes(name))];
  assert.deepEqual(files.toSorted(), names.toSorted(), 'Unexpected v1 schema inventory');
  const schemas = new Map();
  for (const name of names) {
    const schema = JSON.parse(read(name));
    assert.equal(schema.$id, base + name);
    schemas.set(schema.$id, schema);
  }

  const references = new Map();
  function checkRefs(value, id) {
    if (!value || typeof value !== 'object') return;
    if (Object.hasOwn(value, '$ref')) {
      assert.equal(typeof value.$ref, 'string');
      const [root, pointer] = new URL(value.$ref, id).href.split('#');
      references.get(id).add(root);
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
  for (const [id, schema] of schemas) {
    references.set(id, new Set());
    checkRefs(schema, id);
  }
  assert.equal(files.includes('apple.json'), files.includes('apple-matrix.json'), 'Incomplete Apple schemas');
  for (const [file, parents] of Object.entries(extensions)) {
    if (!files.includes(file)) continue;
    for (const parent of parents) {
      assert(
        references.get(base + parent)?.has(base + file),
        'Unexpected ' + file.slice(0, -5) + ' schema for ' + parent,
      );
    }
  }
  return schemas.size;
}
