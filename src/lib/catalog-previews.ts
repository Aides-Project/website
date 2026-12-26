import { centerFor } from './component-center';
import { registry } from './delivery';
import type { Locale } from './i18n';
import { iconPreviewSheet } from './public-image';

export const inlineIcons = 4;

export function catalogPreviews(locale: Locale) {
  const project = centerFor(locale);
  const icons = registry?.entries.slice(inlineIcons).map((item) => project(item)?.images.icon);
  return iconPreviewSheet(icons ?? []);
}
