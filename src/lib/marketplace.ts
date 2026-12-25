import type { Component } from './delivery';
import { translate, type Locale } from './i18n';
import data from '../data/registry.json';

type Copy = Partial<Pick<Component, 'name' | 'description'>>;
type Section = { id: string; title: string; markdown: string };
type Revision = Pick<Component, 'version' | 'commit' | 'minAidesVersion' | 'digest'> &
  Partial<Record<Locale, string>> & {
    publishedAt?: string;
    url?: string;
    withdrawn?: boolean;
    paused?: boolean;
  };
type Publication = {
  description?: string;
  readme?: Partial<Record<Locale, { sections: Section[] }>>;
  history: Revision[];
};
type MarketplaceCopy = {
  chinese?: Record<string, Copy>;
  presentation?: Record<string, Publication>;
};

const userSections = ['overview', 'features', 'getting-started', 'examples', 'requirements', 'permissions'];

function readmeSections(readme: Publication['readme'], locale: Locale) {
  return userSections.flatMap((id) => {
    const find = (lang: Locale) => readme?.[lang]?.sections.find((s) => s.id === id && s.markdown.trim());
    const original = find('en');
    if (!original) return [];
    const translated = locale === 'zh' && find('zh');
    return [{ ...(translated || original), lang: translated ? ('zh' as const) : ('en' as const) }];
  });
}

// Only the verified catalog creates routes. Ignore stale copy if a package
// changed since the last successful fetch. Its signed facts remain readable.
export function presentation(item: Component, locale: Locale, source = data as MarketplaceCopy) {
  const zh = locale === 'zh' ? source.chinese?.[item.digest] : undefined;
  const candidate =
    source.presentation && Object.hasOwn(source.presentation, item.id)
      ? source.presentation[item.id]
      : undefined;
  const { version, commit, minAidesVersion, digest } = item;
  const current: Revision = { version, commit, minAidesVersion, digest };
  const published = candidate?.history.some(
    (r) =>
      r.version === version &&
      r.commit === commit &&
      r.digest === digest &&
      r.minAidesVersion === minAidesVersion &&
      !r.withdrawn &&
      !r.paused,
  )
    ? candidate
    : undefined;
  const history = (published?.history ?? [current]).map((revision) => {
    const translated = locale === 'zh' && !revision.paused && revision.zh?.trim();
    const url = 'https://github.com/' + item.repository + '/releases/tag/v' + revision.version;
    return {
      version: revision.version,
      commit: revision.commit,
      minAidesVersion: revision.minAidesVersion,
      publishedAt: revision.publishedAt,
      url: !revision.paused && revision.url === url ? url : undefined,
      withdrawn: revision.withdrawn,
      paused: revision.paused,
      markdown: revision.paused ? undefined : translated || revision.en?.trim(),
      lang: translated ? ('zh' as const) : ('en' as const),
    };
  });
  return {
    name: zh?.name && zh.name !== item.name ? zh.name + ' · ' + item.name : item.name,
    description: zh?.description || published?.description?.trim() || item.description,
    descriptionLang: zh?.description ? ('zh' as const) : ('en' as const),
    accountNote: accountNote(item.capabilities, locale, item.id),
    sections: readmeSections(published?.readme, locale),
    historyConflict: !!candidate && !published,
    history,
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
        `Aides 0.8.1 lacks sign-in for ${names}. Sign-in is unavailable without an approved OAuth configuration.`,
        `Aides 0.8.1 不支持登录 ${names}。未获准配置相应的 OAuth 客户端时，暂时无法登录。`,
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
