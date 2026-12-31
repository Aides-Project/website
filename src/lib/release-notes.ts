import type { Locale } from './i18n';

export const categories = ['added', 'improved', 'fixed'] as const;
export type Category = (typeof categories)[number];
export type Changes = Record<Category, string[]>;
export type ReleaseCopy = Record<Locale, Changes> & {
  title?: string;
  headings?: { key: string; text: string }[];
  original?: string;
};

const chinese: Record<Category, string> = { added: '新增', improved: '改进', fixed: '修复' };

export function noteTitle(note: { version: string; title?: string }, locale: Locale) {
  const name = 'Aides ' + note.version;
  if (locale === 'zh' && note.title === name + ' release notes') return name + ' 更新日志';
  return note.title || name;
}

// Only previews, verified feed-only entries and older offline snapshots need
// default labels. For a GitHub release the headings carry its spelling and order.
export function noteSections(note: ReleaseCopy, locale: Locale) {
  const headings =
    note.headings ?? categories.map((key) => ({ key, text: key[0].toUpperCase() + key.slice(1) }));
  return headings
    .map(({ key, text }) => {
      const translated = locale === 'zh' && Object.hasOwn(chinese, key);
      const lines: Record<string, string[]> = note[locale];
      return { title: translated ? chinese[key as Category] : text, lines: lines[key] };
    })
    .filter((group) => group.lines?.length);
}
