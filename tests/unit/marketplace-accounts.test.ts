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
    expect(note).toContain(locale === 'zh' ? '暂时无法登录' : 'unavailable');
    expect(note).not.toContain('SMTP');
  }
});

it.each(['onedrive', 'vercel'])('states the OAuth requirement for %s', (connection) => {
  expect(accountNote([{ connection }], 'en')).toMatch(/unavailable pending OAuth registration/);
  expect(accountNote([{ connection }], 'zh')).toMatch(/OAuth 登记，暂时无法登录/);
});

it('distinguishes limited Cloudflare tokens from OAuth-only accounts', () => {
  expect(accountNote([{ connection: 'cloudflare' }], 'en')).toContain('token limited');
  expect(accountNote([{ connection: 'cloudflare' }], 'zh')).toContain('仅能访问所选资源');
  expect(accountNote([{}, { connection: 'imap' }, { connection: 'account' }], 'en')).toBe('');
  expect(accountNote([], 'zh')).toBe('');
});
