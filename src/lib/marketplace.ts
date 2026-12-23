import type { Component } from './delivery';
import type { Locale } from './i18n';
import data from '../data/registry.json';

type Copy = Partial<Pick<Component, 'name' | 'description'>>;
const translations = (data as { chinese?: Record<string, Copy> }).chinese;

export function presentation(item: Component, locale: Locale) {
  const zh = locale === 'zh' ? translations?.[item.digest] : undefined;
  return {
    name: zh?.name && zh.name !== item.name ? zh.name + ' · ' + item.name : item.name,
    description: zh?.description ?? item.description,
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
