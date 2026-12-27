import type { Component } from './delivery';
import { translate, type Locale } from './i18n';
import { serviceCopy } from '../../scripts/service-copy.mjs';
import data from '../data/registry.json';
import { publishedCopy, type MarketplaceCopy } from './publication';

export function presentation(item: Component, locale: Locale, source = data as MarketplaceCopy) {
  const published = publishedCopy(item, locale, source);
  const scope = !published.historyConflict && serviceCopy(item, locale)?.scope;
  return {
    ...published,
    accountNote: [scope, accountNote(item.capabilities, locale, item.id)]
      .filter(Boolean)
      .join(locale === 'zh' ? '' : ' '),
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
        `The public Aides app cannot sign in to ${names} yet. The workspace host needs an approved OAuth client. Installing the component alone does not enable sign-in.`,
        `公开版 Aides 暂时无法登录 ${names}。工作区主机需要内置获批的 OAuth 客户端。仅安装组件无法开通登录。`,
      ),
    );
  }
  if (connections.has('fastmail'))
    notes.push(
      t(
        'Fastmail requires native registration and account consent. Sending needs a verified sender.',
        'Fastmail 需要原生注册及账户授权。发信需核对发件身份。',
      ),
    );
  if (connections.has('notion'))
    notes.push(
      t(
        'Use a Notion internal connection. Check the workspace and share only the pages or databases you need, including any child pages they expose.',
        '请使用 Notion 内部连接。核对工作区，仅共享所需页面或数据库，并检查随之开放的子页面。',
      ),
    );
  if (connections.has('webdav'))
    notes.push(
      t(
        'WebDAV needs a trusted HTTPS server, a limited root and a dedicated password. Private network access requires separate permission.',
        'WebDAV 需要可信的 HTTPS 服务器、限定的根目录和专用密码。访问私网需单独授权。',
      ),
    );
  if (connections.has('cloudflare'))
    notes.push(
      t(
        'Use a token limited to the resources you select. OAuth sign-in requires separate approval.',
        '请使用仅能访问所选资源的令牌。OAuth 登录需要另行批准。',
      ),
    );
  if (component === 'github' && connections.has('account'))
    notes.push(
      t(
        'Limit the token to selected repositories. Fine-grained tokens cannot provide private Checks. GitHub App access requires a newer build than 0.8.1 and an approved installation.',
        '请限定令牌可用的仓库。细粒度令牌无法提供私有仓库的 Checks。GitHub App 需要比 0.8.1 更新的兼容版本及对应仓库的安装授权。',
      ),
    );
  if (connections.has('gmailagent'))
    notes.push(
      t(
        'Mail Agent requires separate sign-in and a private task with a local MLX model.',
        '邮件智能体需要单独登录，仅可使用本地 MLX 模型执行私密任务。',
      ),
    );
  if (connections.has('googledriveagent'))
    notes.push(
      t(
        'Agent access requires separate approval. It is read-only and limited to eligible files in private tasks with a local MLX model.',
        '智能体需单独授权，仅可在使用本地 MLX 模型的私密任务中读取符合条件的文件。',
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
