import { describe, it, expect } from 'vitest';
import { localeOf, local } from '../../src/lib/i18n';
import { installLink, size, type Component } from '../../src/lib/delivery';
describe('public URLs', () => {
  it.each(['/', '/docs', '/developers/getting-started', '/marketplace/library', '/changelog/1.2.3'])(
    'keeps the resource for %s',
    (path) => {
      const zh = local(path, 'zh');
      expect(zh).toBe('/zh' + path);
      expect(localeOf(zh)).toBe('zh');
      expect(local(zh, 'en')).toBe(path);
      expect(local(zh, 'zh')).toBe(zh);
    },
  );
  it('recognizes emitted HTML names before clean URL generation', () => {
    expect(localeOf('/zh.html')).toBe('zh');
    expect(local('/zh/docs.html', 'en')).toBe('/docs');
    expect(local('/index.html', 'zh')).toBe('/zh/');
  });
  it('displays binary sizes in MiB', () => expect(size(1572864)).toBe('1.5 MiB'));
});
describe('installation candidates', () => {
  const catalog = { revision: 1, issuedAt: '', expiresAt: '', entries: [{ id: 'library' } as Component] };
  it('uses exactly one known ID when a compatible client is available', () => {
    expect(installLink('library', { catalog, installEnabled: true })).toBe('aides://install/library');
    expect(installLink('library', { catalog, installEnabled: false })).toBeUndefined();
    expect(installLink('unlisted', { catalog, installEnabled: true })).toBeUndefined();
    expect(installLink('library', { catalog: null, installEnabled: true })).toBeUndefined();
  });
  it.each([
    '',
    'library/other',
    'library?grant=all',
    'Library',
    'library#frag',
    'a'.repeat(65),
    'library%2fother',
    '9',
  ])('rejects malformed IDs such as %s', (id) => {
    expect(
      installLink(id, { catalog: { ...catalog, entries: [{ id } as Component] }, installEnabled: true }),
    ).toBeUndefined();
  });
});
