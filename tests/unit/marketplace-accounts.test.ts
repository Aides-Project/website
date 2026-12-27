import { expect, it } from 'vitest';
import { accountNote } from '../../src/lib/marketplace';

it('explains account limits once per service in both languages', () => {
  const ops = ['gmail', 'gmailagent', 'outlook', 'fastmail', 'gmail', 'smtp'].map((connection) => ({
    connection,
  }));
  for (const locale of ['en', 'zh'] as const) {
    const note = accountNote(ops, locale);
    expect(note.match(/Gmail/g)).toHaveLength(1);
    expect(note).toContain('Outlook');
    expect(note).toContain('Fastmail');
    expect(note).toContain('OAuth');
    expect(note).toContain(locale === 'zh' ? '暂时无法登录' : 'cannot sign in');
    expect(note).not.toContain('SMTP');
  }
});

it.each(['gmail', 'outlook', 'googledrive', 'onedrive', 'vercel'])(
  'states the OAuth requirement for %s',
  (connection) => {
    expect(accountNote([{ connection }], 'en')).toMatch(
      /cannot sign in.*workspace host.*approved OAuth client.*Installing the component alone/,
    );
    expect(accountNote([{ connection }], 'zh')).toMatch(
      /暂时无法登录.*工作区主机.*获批的 OAuth 客户端.*仅安装组件/,
    );
  },
);

it('distinguishes limited Cloudflare tokens from OAuth-only accounts', () => {
  expect(accountNote([{ connection: 'cloudflare' }], 'en')).toContain('token limited');
  expect(accountNote([{ connection: 'cloudflare' }], 'zh')).toContain('仅能访问所选资源');
  expect(accountNote([{}, { connection: 'imap' }, { connection: 'account' }], 'en')).toBe('');
  expect(accountNote([], 'zh')).toBe('');
});

it('separates Drive sign-in from agent access', () => {
  const drive = { connection: 'googledrive' };
  const agent = { connection: 'googledriveagent' };
  expect(accountNote([drive], 'en')).not.toContain('Agent');
  for (const locale of ['en', 'zh'] as const) {
    const note = accountNote([drive, agent, agent], locale);
    expect(note.match(/Google Drive/g)).toHaveLength(1);
    expect(note).toContain('OAuth');
    expect(note).toContain(locale === 'zh' ? '单独授权' : 'separate approval');
  }
});

it('explains Apple service requirements only on packages declaring those host connectors', () => {
  const weather = [{ connector: 'apple', adapter: 'host' }];
  const music = [{ connector: 'music', adapter: 'host' }];
  for (const locale of ['en', 'zh'] as const) {
    expect(accountNote(weather, locale, 'weather')).toContain('Open-Meteo');
    expect(accountNote(music, locale, 'music')).toContain(locale === 'zh' ? '不播放' : 'No audio');
    expect(accountNote(weather, locale, 'unrelated')).toBe('');
    expect(accountNote([{ connector: 'apple', adapter: 'http' }], locale, 'weather')).toBe('');
    expect(accountNote([], locale, 'music')).toBe('');
  }
});

it.each(['en', 'zh'] as const)(
  'keeps GitHub and Agent conditions tied to their declared connections in %s',
  (lang) => {
    const en = lang === 'en';
    const github = [{ connection: 'account' }];
    expect(accountNote(github, lang, 'github')).toContain('Checks');
    expect(accountNote(github, lang, 'unrelated')).toBe('');
    expect(accountNote([], lang, 'github')).toBe('');
    const agent = en ? 'Agent' : '智能体';
    expect(accountNote([{ connection: 'gmail' }], lang)).not.toContain(agent);
    for (const connection of ['gmailagent', 'googledriveagent']) {
      const notice = accountNote([{ connection }], lang);
      expect(notice).toContain(agent);
      expect(notice).not.toMatch(/\b\d+\.\d+\.\d+\b/);
      expect(notice).toContain(en ? 'local MLX model' : '本地 MLX 模型');
      expect(notice).toContain(en ? 'private task' : '私密任务');
    }
    const drive = accountNote([{ connection: 'googledriveagent' }], lang);
    expect(drive).toContain(en ? 'read-only' : '仅可');
  },
);

it.each(['en', 'zh'] as const)('explains user-managed source boundaries in %s', (lang) => {
  const notion = accountNote([{ connection: 'notion' }], lang);
  expect(notion).toContain(lang === 'en' ? 'child pages' : '子页面');
  const dav = accountNote([{ connection: 'webdav' }], lang);
  expect(dav).toContain('HTTPS');
  expect(dav).toContain(lang === 'en' ? 'Private network' : '私网');
  for (const note of [notion, dav]) expect(note).not.toContain('OAuth');
});
