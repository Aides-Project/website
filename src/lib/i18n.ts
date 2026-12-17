export const site = 'https://aides.dev';
export const org = 'https://github.com/Aides-Project';
export const locales = ['en', 'zh'] as const;
export type Locale = (typeof locales)[number];
export function localeOf(path: string): Locale {
  return /^\/zh(?:\/|$)/.test(path.replace(/\.html$/, '')) ? 'zh' : 'en';
}
export function local(path: string, locale: Locale) {
  const resource =
    path
      .replace(/\.html$/, '')
      .replace(/^\/index$/, '/')
      .replace(/^\/zh(?=\/|$)/, '')
      .replace(/\/$/, '') || '/';
  return locale === 'zh' ? '/zh' + resource : resource;
}
export function language(locale: Locale) {
  return locale === 'zh' ? 'zh-Hans' : 'en';
}
export function translate(locale: Locale) {
  return (en: string, zh: string) => (locale === 'zh' ? zh : en);
}
export function formatDate(date: string, locale: Locale) {
  return new Date(date).toLocaleDateString(language(locale), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
export function bothPages() {
  return locales.map((locale) => ({
    params: { lang: locale === 'en' ? undefined : locale },
    props: { locale },
  }));
}
