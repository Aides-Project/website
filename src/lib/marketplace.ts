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
    accountNote: accountNote(item.capabilities, locale, item.id),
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
  operations: Partial<Pick<Component['capabilities'][number], 'connection' | 'adapter' | 'connector'>>[],
  locale: Locale,
  component?: string,
) {
  const t = translate(locale);
  const connections = new Set(operations.map((op) => op.connection));
  const services = [
    [connections.has('gmail') || connections.has('gmailagent'), 'Gmail'],
    [connections.has('outlook'), 'Outlook'],
    [connections.has('googledrive') || connections.has('googledriveagent'), 'Google Drive'],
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
  if (connections.has('googledriveagent'))
    notes.push(
      t(
        'Agent access requires separate approval and only covers eligible files.',
        '智能体访问需单独授权，仅限符合条件的文件。',
      ),
    );
  // The v2 catalog identifies host operations by connector, without the
  // package's service profile. Scope shared connector names to their component.
  const usesHost = (connector: string) =>
    operations.some((op) => op.adapter === 'host' && op.connector === connector);
  if (component === 'weather' && usesHost('apple'))
    notes.push(
      t(
        'Apple Weather is unavailable without an eligible build and service access. Open-Meteo is a separate option.',
        '当前构建或服务许可不符合要求时，Apple 天气不可用。可另选 Open-Meteo。',
      ),
    );
  if (component === 'music' && usesHost('music'))
    notes.push(
      t(
        'Apple Music requires an eligible build, service access, a subscription and a cloud library. Library and playlist management only. No audio playback.',
        'Apple Music 需要符合条件的构建、服务许可、订阅和云端资料库。仅管理资料库和歌单，不播放音频。',
      ),
    );
  return notes.join(t(' ', ''));
}
