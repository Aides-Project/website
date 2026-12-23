import assert from 'node:assert/strict';

const base = 'https://raw.githubusercontent.com/Aides-Project/components/main/schemas/v1/';
const required = ['component.json', 'connector.json', 'shape.json', 'ui.json', 'locale.json'];

// Accept the original five-file v1 snapshot and the host extension as complete sets.
// Resolve references against these reviewed blobs only, never over the network.
export function verifySchemas(files, read) {
  const names = files.includes('host.json') ? [...required, 'host.json'] : required;
  assert.deepEqual(files.toSorted(), names.toSorted(), 'Unexpected v1 schema inventory');
  const schemas = new Map();
  for (const name of names) {
    const schema = JSON.parse(read(name));
    assert.equal(schema.$id, base + name);
    schemas.set(schema.$id, schema);
  }

  let referencesHost = false;
  function checkRefs(value, id) {
    if (!value || typeof value !== 'object') return;
    if (Object.hasOwn(value, '$ref')) {
      assert.equal(typeof value.$ref, 'string');
      const [root, pointer] = new URL(value.$ref, id).href.split('#');
      if (id === base + 'connector.json' && root === base + 'host.json') referencesHost = true;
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
  for (const [id, schema] of schemas) checkRefs(schema, id);
  assert.equal(files.includes('host.json'), referencesHost, 'Unexpected host schema for this connector');
  return schemas.size;
}
