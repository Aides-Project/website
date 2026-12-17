import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

const root = resolve('dist');
const headers = () =>
  Object.fromEntries(
    readFileSync('dist/_headers', 'utf8')
      .split('/_astro/*')[0]
      .trim()
      .split('\n')
      .slice(1)
      .map((line) => {
        const offset = line.indexOf(':');
        return [line.slice(0, offset).trim(), line.slice(offset + 1).trim()];
      }),
  );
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
  '.avif': 'image/avif',
};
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
  const match = [file, file + '.html', resolve(file, 'index.html')].find(
    (x) => x.startsWith(root + sep) && existsSync(x) && statSync(x).isFile(),
  );
  const result = match || resolve(root, path.startsWith('/zh/') ? 'zh/404.html' : '404.html');
  res.writeHead(match ? 200 : 404, {
    ...headers(),
    'X-Robots-Tag': 'noindex, nofollow',
    'Content-Type': mime[extname(result)] || 'application/octet-stream',
  });
  res.end(readFileSync(result));
}).listen(port, '127.0.0.1', () => console.log('Preview at http://127.0.0.1:' + port));
