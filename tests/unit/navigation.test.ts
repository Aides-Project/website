import { describe, it, expect } from 'vitest';
import { localeOf, local } from '../../src/lib/i18n';
import { installLink, requiresPreview, size, type Component } from '../../src/lib/delivery';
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
  const catalog = {
    schemaVersion: 1,
    revision: 1,
    issuedAt: '',
    expiresAt: '',
    entries: [{ id: 'library', minAidesVersion: '0.6.0' } as Component],
  };
  it('uses exactly one known ID when a compatible client is available', () => {
    expect(installLink('library', { catalog, installEnabled: true }, '0.7.3')).toBe(
      'aides://install/library',
    );
    expect(installLink('library', { catalog, installEnabled: false }, '0.7.3')).toBeUndefined();
    expect(installLink('unlisted', { catalog, installEnabled: true }, '0.7.3')).toBeUndefined();
    expect(installLink('library', { catalog: null, installEnabled: true }, '0.7.3')).toBeUndefined();
  });
  it('keeps previews distinct from both release history and installable downloads', () => {
    const v2 = {
      catalog: {
        ...catalog,
        schemaVersion: 2,
        entries: [{ id: 'library', minAidesVersion: '0.8.1' } as Component],
      },
      installEnabled: true,
    };
    expect(requiresPreview('0.8.1', [])).toBe(true);
    expect(requiresPreview('0.8.1', [{ version: '0.8.0' }])).toBe(true);
    expect(requiresPreview('0.8.1', [{ version: '0.8.1' }])).toBe(false);
    expect(requiresPreview('0.8.1', [{ version: '0.10.0' }, { version: '0.8.0' }])).toBe(false);
    expect(installLink('library', v2, null)).toBeUndefined();
    expect(installLink('library', v2, '0.8.0')).toBeUndefined();
    expect(installLink('library', v2, '0.8.1')).toBe('aides://install/library');
  });
  it('requires the released catalog channel and the per-component minimum', () => {
    const v2 = { catalog: { ...catalog, schemaVersion: 2 }, installEnabled: true };
    expect(installLink('library', v2, null)).toBeUndefined();
    expect(installLink('library', v2, '0.7.3')).toBeUndefined();
    expect(installLink('library', { catalog, installEnabled: true }, '0.8.0')).toBeUndefined();
    expect(installLink('library', v2, '0.8.0')).toBe('aides://install/library');
    const newer = {
      ...v2,
      catalog: { ...v2.catalog, entries: [{ id: 'library', minAidesVersion: '0.10.0' } as Component] },
    };
    expect(installLink('library', newer, '0.9.9')).toBeUndefined();
    expect(installLink('library', newer, '0.10.0')).toBe('aides://install/library');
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
      installLink(
        id,
        {
          catalog: { ...catalog, entries: [{ id, minAidesVersion: '0.6.0' } as Component] },
          installEnabled: true,
        },
        '0.7.3',
      ),
    ).toBeUndefined();
  });
});
