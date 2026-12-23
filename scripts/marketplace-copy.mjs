import assert from 'node:assert/strict';
import { unzip } from './upstream/archive.mts';
import { json } from './upstream/fields.mts';

// The caller has already verified the signed entry, size and ZIP digest.
// Read two presentation fields in memory. Never extract or execute the package.
export function chineseCopy(zip, entry) {
  const files = unzip(zip);
  const read = (path) => json(files, path, path);
  const manifest = read('component.json');
  for (const field of ['id', 'name', 'version', 'minAidesVersion']) {
    assert.equal(manifest[field], entry[field], 'Catalog and package disagree on ' + field);
  }
  assert.equal(manifest.description ?? '', entry.description, 'Catalog and package descriptions differ');
  if (!files.has('locales/zh-Hans.json') || !files.has('locales/en.json')) return {};
  const en = read('locales/en.json');
  const zh = read('locales/zh-Hans.json');
  const result = {};
  for (const field of ['name', 'description']) {
    const key = 'component.' + field;
    const value = zh[key];
    if (
      en[key] === entry[field] &&
      typeof value === 'string' &&
      value.trim() &&
      value.isWellFormed() &&
      Buffer.byteLength(value) <= 8192 &&
      !/[{}\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)
    )
      result[field] = value.trim();
  }
  return result;
}
