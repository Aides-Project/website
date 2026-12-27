import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { setTimeout as sleep } from 'node:timers/promises';
import { idPattern, ownerID } from './upstream/registry.mts';
import lock from './center-art-lock.json' with { type: 'json' };

// Source paths are fixed here, never read from a manifest or remote response.
// Only a verified recommendation can select a pin. Art follows the repository
// across releases, independently of its package commit and published history.
const specs = {
  color: { file: 'icon-color.svg', width: 72, height: 72, cap: 16384, output: 128 * 1024 },
  mono: { file: 'icon-mono.svg', width: 24, height: 24, cap: 16384, output: 128 * 1024 },
  illustration: {
    file: 'illustration.png',
    width: 128,
    height: 128,
    cap: 2 * 1024 * 1024,
    output: 384 * 1024,
  },
  banner: { file: 'banner.png', width: 896, height: 256, cap: 3 * 1024 * 1024, output: 3 * 1024 * 1024 },
};
const kinds = Object.keys(specs);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const directory = '/component-center/v1/assets/';

function eligible(entry, repositories) {
  if (
    lock.ownerID !== ownerID ||
    entry.ownerID !== ownerID ||
    !idPattern.test(entry.id) ||
    entry.repository !== 'Aides-Project/comp-' + entry.id
  )
    return;
  const pins = lock.components.filter((p) => p.id === entry.id || p.repositoryID === entry.repositoryID);
  const [pin] = pins;
  if (
    pins.length !== 1 ||
    pin.id !== entry.id ||
    pin.repositoryID !== entry.repositoryID ||
    !Number.isSafeInteger(pin.repositoryID) ||
    pin.repositoryID <= 0 ||
    !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(pin.commit) ||
    !kinds.every((kind) => /^[a-f0-9]{64}$/.test(pin.sha256?.[kind]))
  )
    return;
  // If the org listing failed, only re-use the exact previously pinned bytes.
  // A positive identity conflict (rename, transfer or fork) also excludes cache.
  if (repositories == null) return pin;
  const matches = repositories.filter(
    (repo) => repo.id === pin.repositoryID || repo.full_name === entry.repository,
  );
  const [repo] = matches;
  if (
    matches.length === 1 &&
    repo.id === pin.repositoryID &&
    repo.full_name === entry.repository &&
    repo.name === 'comp-' + pin.id &&
    repo.owner?.id === ownerID &&
    repo.owner.login === 'Aides-Project' &&
    repo.private === false &&
    !repo.archived &&
    !repo.disabled &&
    !repo.fork &&
    !repo.is_template
  )
    return pin;
}

// Only report controlled diagnostics. Never print response bodies, headers or
// exception messages from the network, filesystem or image decoder.
class SourceError extends Error {}

async function download(url, { request, deadline, cap, mime }) {
  for (let attempt = 1; ; attempt++) {
    deadline.throwIfAborted();
    let delay = 500 * 2 ** (attempt - 1);
    let reason = 'transport failure';
    try {
      const response = await request(url, {
        redirect: 'error',
        credentials: 'omit',
        signal: AbortSignal.any([deadline, AbortSignal.timeout(15000)]),
      });
      const { status, headers } = response;
      if (response.redirected || status !== 200) {
        await response.body?.cancel();
        reason = 'HTTP ' + status;
        const retry = headers.get('retry-after');
        if (response.redirected || ![408, 429, 500, 502, 503, 504].includes(status))
          throw new SourceError(reason);
        if (retry !== null) {
          const wait = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
          if (!Number.isFinite(wait) || wait > 10000) throw new SourceError(reason);
          delay = Math.max(delay, wait);
        } else if (status === 429) throw new SourceError(reason);
      } else {
        if (
          headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== mime ||
          !(Number(headers.get('content-length')) <= cap) ||
          !response.body
        ) {
          await response.body?.cancel();
          throw new SourceError('invalid image response');
        }
        let size = 0;
        const chunks = [];
        for await (const part of response.body) {
          size += part.byteLength;
          if (size > cap) throw new SourceError('oversized image');
          chunks.push(part);
        }
        return Buffer.concat(chunks);
      }
    } catch (error) {
      if (error instanceof SourceError) throw error;
    }
    if (attempt === 3) throw new SourceError(reason + ' after 3 attempts');
    await sleep(delay, undefined, { signal: deadline });
  }
}

async function source(pin, kind, { cacheDir, repositories, fetch: request, deadline }) {
  const { file, cap } = specs[kind];
  const hash = pin.sha256[kind];
  const path = join(cacheDir, hash);
  try {
    const info = await stat(path);
    if (info.isFile() && info.size <= cap) {
      const bytes = await readFile(path);
      if (digest(bytes) === hash) return bytes;
    }
  } catch {
    // Cache contents are optional and never establish trust.
  }
  if (!repositories) throw new SourceError('repository listing unavailable and cache miss');
  const url =
    'https://raw.githubusercontent.com/Aides-Project/comp-' + pin.id + '/' + pin.commit + '/artwork/' + file;
  const mime = file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  const bytes = await download(url, { request, deadline, cap, mime });
  if (digest(bytes) !== hash) throw new SourceError('digest mismatch');
  const temp = path + '.' + randomUUID();
  try {
    await mkdir(cacheDir, { recursive: true });
    await writeFile(temp, bytes, { flag: 'wx' });
    await rename(temp, path);
  } catch {
    // A read-only cache must not prevent a valid build.
    await rm(temp, { force: true }).catch(() => {});
  }
  return bytes;
}

// The icon vocabulary is deliberately smaller than XML or SVG. Consume every
// byte before invoking librsvg. No entities, namespaces other than the default,
// comments, CSS, text, href, events, animations or URL-valued attributes.
function staticIcon(bytes, mono) {
  const text = new TextDecoder('utf8', { fatal: true }).decode(bytes).trim();
  const tag = /<(\/?)(svg|g|path|rect|circle)((?:\s+[a-zA-Z-]+="[^"<>&]*")*)\s*(\/?)>\s*/y;
  const stack = [];
  let pos = 0;
  while (pos < text.length) {
    tag.lastIndex = pos;
    const [, closing, name, attrs, selfClosing] = tag.exec(text) ?? [];
    assert(name && stack.length < 16);
    if (closing) {
      assert(!attrs && !selfClosing && stack.pop() === name);
    } else {
      assert(pos === 0 ? name === 'svg' : name !== 'svg' && stack.length > 0);
      const values = new Map();
      for (const [, key, value] of attrs.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) {
        assert(!values.has(key));
        values.set(key, value);
        if (key === 'xmlns') assert(name === 'svg' && value === 'http://www.w3.org/2000/svg');
        else if (key === 'viewBox') assert(name === 'svg' && /^[-0-9. ]+$/.test(value));
        else if (key === 'd') assert(name === 'path' && /^[MmLlTtHhVvQqSsCcAaZz0-9 .,\-]+$/.test(value));
        else if (key === 'fill' || key === 'stroke') {
          assert(/^(none|#[a-fA-F0-9]{6})$/.test(value));
          if (mono) assert(value === 'none' || value === '#000000');
        } else if (key === 'fill-rule') assert(value === 'evenodd');
        else if (key === 'stroke-linecap' || key === 'stroke-linejoin') assert(value === 'round');
        else
          assert(
            /^(x|y|cx|cy|r|rx|width|height|stroke-width)$/.test(key) && /^\d{1,3}(?:\.\d+)?$/.test(value),
          );
      }
      if (name === 'svg') {
        const width = Number(values.get('width'));
        const box = values.get('viewBox')?.trim().split(/ +/).map(Number);
        assert(box?.length === 4 && box.every(Number.isFinite) && box[2] === width && box[3] === width);
        assert(values.has('xmlns') && width === Number(values.get('height')) && width >= 16 && width <= 128);
      }
      if (!selfClosing) stack.push(name);
    }
    pos = tag.lastIndex;
  }
  assert(pos && !stack.length);
}

function staticRaster(bytes, kind) {
  assert(bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')));
  const banner = kind === 'banner';
  assert(
    bytes.readUInt32BE(16) === (banner ? 1792 : 1024) &&
      bytes.readUInt32BE(20) === (banner ? 512 : 1024) &&
      bytes[24] === 8 &&
      bytes[25] === (banner ? 2 : 6),
  );
  // Reject animations, embedded text and trailing data before decoding.
  for (let offset = 8; offset < bytes.length;) {
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    const length = bytes.readUInt32BE(offset);
    assert(offset === 8 ? type === 'IHDR' && length === 13 : ['IDAT', 'IEND', 'iCCP', 'pHYs'].includes(type));
    offset += length + 12;
    if (type === 'IEND') {
      assert(length === 0 && offset === bytes.length);
      return;
    }
  }
  throw Error('Incomplete PNG');
}

export async function renderCenterArt(kind, bytes) {
  const { file, width, height, cap, output } = specs[kind];
  assert(bytes.length > 0 && bytes.length <= cap);
  const icon = file.endsWith('.svg');
  if (icon) staticIcon(bytes, kind === 'mono');
  else staticRaster(bytes, kind);
  const input = sharp(bytes, {
    limitInputPixels: 1024 * 1024,
    failOn: 'warning',
    ...(icon && { density: 216 }),
  });
  const variants = [];
  for (const scale of [1, 2]) {
    const { data, info } = await input
      .clone()
      .resize(width * scale, height * scale, { fit: 'fill' })
      .png()
      .toBuffer({ resolveWithObject: true });
    assert(info.channels === (kind === 'banner' ? 3 : 4) && data.byteLength <= output);
    const sha256 = digest(data);
    variants.push({
      data,
      asset: {
        path: directory + sha256 + '.png',
        sha256,
        bytes: data.byteLength,
        width: info.width,
        height: info.height,
        scale,
      },
    });
  }
  return variants;
}

export async function buildCenterArt(
  entries,
  outputDir,
  {
    repositories,
    cacheDir = '.center-art-cache',
    fetch: request = globalThis.fetch,
    onWarning = console.warn,
  } = {},
) {
  const output = new Map();
  const jobs = [];
  const options = { repositories, cacheDir, fetch: request, deadline: AbortSignal.timeout(90000) };
  for (const entry of entries) {
    const pin = eligible(entry, repositories);
    if (!pin) continue;
    const assets = {};
    output.set(pin.id, assets);
    for (const kind of kinds) {
      assets[kind] = [];
      jobs.push({ pin, kind, assets });
    }
  }
  // Preserve deterministic key order even with a mix of cache hits and failures.
  const queue = jobs.values();
  await Promise.all(
    Array.from({ length: Math.min(4, jobs.length) }, async () => {
      for (const { pin, kind, assets } of queue) {
        let stage = 'source';
        try {
          const bytes = await source(pin, kind, options);
          stage = 'render';
          const rendered = await renderCenterArt(kind, bytes);
          stage = 'write';
          await mkdir(join(outputDir, directory), { recursive: true });
          for (const { data, asset } of rendered) await writeFile(join(outputDir, asset.path), data);
          assets[kind] = rendered.map(({ asset }) => asset);
        } catch (error) {
          const reason =
            error instanceof SourceError
              ? error.message
              : options.deadline.aborted && stage === 'source'
                ? 'deadline exceeded'
                : 'failed';
          onWarning(pin.id + ': unavailable ' + kind + ' artwork (' + stage + ': ' + reason + ')');
        }
      }
    }),
  );
  return output;
}
