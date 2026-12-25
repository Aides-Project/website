import type { Component } from './delivery';
import type { Locale } from './i18n';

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
export type MarketplaceCopy = {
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
export function publishedCopy(item: Component, locale: Locale, source: MarketplaceCopy) {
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
    sections: readmeSections(published?.readme, locale),
    historyConflict: !!candidate && !published,
    history,
  };
}
