import { createHash } from 'node:crypto';
import { assetHeaders } from './asset-headers.mjs';
import { createServer } from 'node:http';
import { readPublicFile } from './public-files.mjs';
import { extname, resolve, sep } from 'node:path';

const root = resolve('dist');
const headers = assetHeaders(readPublicFile(root, '_headers', 1024 * 1024).toString('utf8'));
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
};
function previewFile(file) {
  if (!file.startsWith(root + sep)) return;
  try {
    return readPublicFile(root, file.slice(root.length + 1), Number.MAX_SAFE_INTEGER);
  } catch {
    // Missing files and links are both unavailable in the preview.
  }
}

const port = Number(process.env.PORT || 4321);
createServer((req, res) => {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  if (!/^\/[a-zA-Z0-9\-._/]+$/.test(path) && path !== '/') {
    res.writeHead(400);
    res.end();
    return;
  }
  const file = resolve(root, '.' + path);
  let bytes;
  const match = [file, file + '.html', resolve(file, 'index.html')].find((candidate) => {
    bytes = previewFile(candidate);
    return !!bytes;
  });
  const result = match || resolve(root, path.startsWith('/zh/') ? 'zh/404.html' : '404.html');
  bytes ??= previewFile(result);
  if (!bytes) {
    res.writeHead(404);
    res.end();
    return;
  }
  const etag = '"' + createHash('sha256').update(bytes).digest('hex') + '"';
  const cached = match && req.headers['if-none-match'] === etag;
  res.writeHead(cached ? 304 : match ? 200 : 404, {
    ...Object.fromEntries(headers(match ? path : '/404')),
    ETag: etag,
    'X-Robots-Tag': 'noindex, nofollow',
    'Content-Type': mime[extname(result)] || 'application/octet-stream',
  });
  res.end(cached || req.method === 'HEAD' ? undefined : bytes);
}).listen(port, '127.0.0.1', () => console.log('Preview at http://127.0.0.1:' + port));
