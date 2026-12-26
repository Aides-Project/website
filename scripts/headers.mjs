import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync, renameSync } from 'node:fs';
import { immutable, revalidate } from './asset-headers.mjs';
import { parseHTML } from 'linkedom';
import { upcoming } from '../src/lib/upcoming.ts';

// Auto HTML handling serves /zh/ from a directory and other URLs from .html objects.
if (existsSync('dist/zh.html')) {
  mkdirSync('dist/zh', { recursive: true });
  renameSync('dist/zh.html', 'dist/zh/index.html');
}
if (existsSync('dist/sitemap-0.xml')) {
  const path = 'dist/sitemap-0.xml';
  const draft = upcoming(JSON.parse(readFileSync('src/data/releases.json', 'utf8')).notes);
  writeFileSync(
    path,
    readFileSync(path, 'utf8')
      .replaceAll(/https:\/\/aides\.dev\/zh(?=[<"])/g, 'https://aides.dev/zh/')
      .replace(
        /<url><loc>https:\/\/aides\.dev\/(?:zh\/)?changelog\/([0-9.]+)<\/loc>.*?<\/url>/g,
        (row, version) => (version === draft?.version ? '' : row),
      )
      .replace(/<url><loc>https:\/\/aides\.dev\/(?:zh\/)?404<\/loc>.*?<\/url>/g, ''),
  );
}
const files = readdirSync('dist', { recursive: true }).filter((x) => x.endsWith('.html'));
const anchors = new Map(),
  hashes = new Set();
for (const file of files) {
  const html = readFileSync('dist/' + file, 'utf8');
  const { document } = parseHTML(html);
  anchors.set(
    file,
    [...document.querySelectorAll('main h2[id],main h3[id]')].map((h) => h.id),
  );
  for (const script of document.querySelectorAll('script:not([src]):not([type="application/ld+json"])')) {
    hashes.add("'sha256-" + createHash('sha256').update(script.textContent).digest('base64') + "'");
  }
}
for (const file of files) {
  const target = file.startsWith('zh/') ? file.slice(3) : 'zh/' + file;
  const ids = anchors.get(file),
    alts = anchors.get(target);
  let html = readFileSync('dist/' + file, 'utf8').replace(
    /(href|content)="((?:https:\/\/aides\.dev)?\/[^"]*?)\.html"/g,
    '$1="$2"',
  );
  if (ids.length && alts?.length === ids.length) {
    const map = Object.fromEntries(ids.map((id, i) => [id, alts[i]]));
    const json = JSON.stringify(map)
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;');
    html = html.replace(/<a (?=[^>]*\bdata-locale(?:[ =>]))/g, '<a data-anchors="' + json + '" ');
  }
  writeFileSync('dist/' + file, html);
}
const csp =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' " +
  [...hashes].sort().join(' ') +
  "; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; connect-src 'self'";
if (csp.length > 1900) throw new Error('Split per-page script hashes before deployment');
writeFileSync(
  'dist/_headers',
  `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  Cache-Control: ${revalidate}
${process.env.AIDES_PREVIEW === '1' ? '  X-Robots-Tag: noindex, nofollow\n' : ''}/_astro/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/icon-previews/*
  ! Cache-Control
  Cache-Control: ${immutable}
/component-center/v1/assets/*
  ! Cache-Control
  Cache-Control: ${immutable}
/component-artwork/v1/assets/*
  ! Cache-Control
  Cache-Control: ${immutable}
/component-center/v1/details/*
  ! Cache-Control
  Cache-Control: ${immutable}
`,
);
if (process.env.AIDES_PREVIEW === '1') writeFileSync('dist/robots.txt', 'User-agent: *\nDisallow: /\n');
