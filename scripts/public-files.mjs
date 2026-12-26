// Build-time reads and static copies share the same boundary. Check each
// directory before entering it, including the public or staging root itself.
// A matching digest alone cannot authorize following a link out of the build.
import assert from 'node:assert/strict';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

function directory(folder, parts) {
  // Also check intermediate directories of a nested Worker staging root.
  // External absolute roots (e.g. system temp dirs) are supplied by the caller.
  const root = resolve(folder);
  const local = relative(process.cwd(), root);
  let path = root;
  if (local && !local.startsWith('..' + sep) && local !== '..') {
    path = process.cwd();
    parts = [...local.split(sep), ...parts];
  }
  assert(lstatSync(path).isDirectory(), 'Invalid public root');
  for (const part of parts) {
    assert(part && part !== '.' && part !== '..' && !part.includes('\\'), 'Invalid public path');
    path = join(path, part);
    assert(lstatSync(path).isDirectory(), 'Invalid public directory');
  }
  return path;
}

export function readPublicFile(folder, name, limit) {
  const parts = name.split('/');
  const file = parts.pop();
  assert(file && file !== '.' && file !== '..' && !file.includes('\\'), 'Invalid public file');
  const path = join(directory(folder, parts), file);
  assert(lstatSync(path).isFile(), 'Invalid public file');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    assert(stat.isFile() && stat.size > 0 && stat.size <= limit, 'Invalid public file size');
    const data = readFileSync(fd);
    assert.equal(data.length, stat.size, 'Public file changed during read');
    return data;
  } finally {
    closeSync(fd);
  }
}

// Explicit descent prevents a recursive directory reader from following
// unreferenced links before they have been checked.
export function publicFiles(folder, subtree = '') {
  const root = directory(folder, subtree ? subtree.split('/') : []);
  const files = [];
  function visit(path, prefix) {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const name = prefix + entry.name;
      if (entry.isDirectory()) visit(join(path, entry.name), name + '/');
      else {
        assert(entry.isFile(), 'Invalid public entry ' + name);
        files.push(name);
      }
    }
  }
  visit(root, '');
  return files;
}
