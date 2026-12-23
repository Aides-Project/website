import type { Component } from './delivery';
import { translate, type Locale } from './i18n';
import data from '../data/registry.json';

type Copy = Partial<Pick<Component, 'name' | 'description'>>;
const translations = (data as { chinese?: Record<string, Copy> }).chinese;

export function presentation(item: Component, locale: Locale) {
  const zh = locale === 'zh' ? translations?.[item.digest] : undefined;
  return {
    name: zh?.name && zh.name !== item.name ? zh.name + ' · ' + item.name : item.name,
    description: zh?.description ?? item.description,
    accountNote: accountNote(item.capabilities, locale),
  };
}

const labels = new Map([
  ['connector', '连接器'],
  ['skill', '技能'],
  ['view', '视图'],
  ['widget', '小组件'],
]);
export function entryLabel(kind: string, locale: Locale) {
  return locale === 'zh' ? (labels.get(kind) ?? kind) : kind[0].toUpperCase() + kind.slice(1);
}

// These notes explain host-side prerequisites. A catalog entry only
// declares connections. It cannot enable a provider or grant access.
export function accountNote(
  operations: Pick<Component['capabilities'][number], 'connection'>[],
  locale: Locale,
) {
  const t = translate(locale);
  const connections = new Set(operations.map((op) => op.connection));
  const services = [
    [connections.has('gmail') || connections.has('gmailagent'), 'Gmail'],
    [connections.has('outlook'), 'Outlook'],
    [connections.has('onedrive'), 'OneDrive'],
    [connections.has('vercel'), 'Vercel'],
  ] as const;
  const pending = services.filter(([required]) => required).map(([, name]) => name);
  const notes = [];
  if (pending.length) {
    const names = new Intl.ListFormat(locale).format(pending);
    notes.push(
      t(
        `Sign-in for ${names} is unavailable pending OAuth registration.`,
        `Aides 尚未完成 ${names} 的 OAuth 登记，暂时无法登录。`,
      ),
    );
  }
  if (connections.has('fastmail'))
    notes.push(
      t('Fastmail requires provider registration and authorization.', 'Fastmail 需完成服务商登记与授权。'),
    );
  if (connections.has('cloudflare'))
    notes.push(
      t(
        'Use a token limited to the resources you select. OAuth sign-in is unavailable.',
        '请使用仅能访问所选资源的令牌。暂不支持 OAuth 登录。',
      ),
    );
  return notes.join(t(' ', ''));
}
