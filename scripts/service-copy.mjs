// Only enrich an already verified catalog item. The editorial data is never
// a source of listings, software eligibility or service authorization.
import { createHash } from 'node:crypto';
import copy from './service-copy.json' with { type: 'json' };
import bindings from './service-copy-keys.json' with { type: 'json' };

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const copyKey = ({ id, ownerID, repositoryID, version, commit, digest, minAidesVersion }) =>
  hash([id, ownerID, repositoryID, version, commit, digest, minAidesVersion]);

export function serviceBinding(item) {
  const key = item.id + '@' + item.version;
  const row = Object.hasOwn(copy, key) && copy[key];
  if (
    !row ||
    row.minAidesVersion !== item.minAidesVersion ||
    item.ownerID !== 368857922 ||
    item.repository !== 'Aides-Project/comp-' + item.id ||
    item.paused ||
    item.withdrawn
  )
    return;
  return { key, identity: copyKey(item), text: hash(row) };
}

export function serviceCopy(item, locale) {
  const binding = serviceBinding(item);
  if (!binding || !Object.hasOwn(bindings, binding.key)) return;
  const approved = bindings[binding.key];
  if (approved.identity !== binding.identity || approved.text !== binding.text) return;
  return copy[binding.key][locale];
}
