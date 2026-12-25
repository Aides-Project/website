import { localeOf, translate, local } from './i18n';
const t = translate(localeOf(location.pathname));
const theme = document.querySelector<HTMLSelectElement>('#theme')!;
const os = matchMedia('(prefers-color-scheme:dark)');
try {
  theme.value = localStorage.getItem('aides-theme') || 'auto';
} catch {
  /* Storage is optional. */
}
function applyTheme() {
  const selected =
    theme.value === 'dark' || theme.value === 'light' ? theme.value : os.matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = selected;
}
theme.onchange = () => {
  applyTheme();
  try {
    localStorage.setItem('aides-theme', theme.value);
  } catch {
    /* The selection lasts for this page. */
  }
};
os.addEventListener('change', applyTheme);
function alignLocale() {
  document.querySelectorAll<HTMLAnchorElement>('a[data-locale]').forEach((a) => {
    if (
      location.pathname.includes('/marketplace/') &&
      document.querySelector('meta[name="robots"][content="noindex"]')
    ) {
      a.pathname = local('/marketplace', a.hreflang === 'en' ? 'en' : 'zh');
    }
    a.search = location.search;
    const anchors = JSON.parse(a.dataset.anchors || '{}');
    const id = location.hash.slice(1);
    try {
      a.hash = anchors[decodeURIComponent(id)] || id;
    } catch {
      a.hash = '';
    }
  });
}
alignLocale();
addEventListener('hashchange', alignLocale);
addEventListener('aides-filter', alignLocale);
const menu = document.querySelector<HTMLDetailsElement>('.mobile-menu');
document.addEventListener('click', (e) => {
  if (menu?.open && !menu.contains(e.target as Node)) menu.open = false;
});
const dialog = document.querySelector<HTMLDialogElement>('#search')!;
const input = dialog.querySelector('input')!;
const status = dialog.querySelector('p')!;
const results = dialog.querySelector<HTMLElement>('#results')!;
let request = 0;
let opener: HTMLElement | null;
function openSearch() {
  if (dialog.open) return;
  opener = document.activeElement as HTMLElement;
  if (menu) menu.open = false;
  dialog.showModal();
  input.focus();
  input.select();
  showResults();
}
document.querySelectorAll<HTMLElement>('[data-search]').forEach((btn) => (btn.onclick = openSearch));
dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => dialog.close();
dialog.addEventListener('click', (e) => {
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  if (e.target === dialog && (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom))
    dialog.close();
});
dialog.onclose = () => {
  // A queued close can arrive after the shortcut has already reopened search.
  if (dialog.open) return;
  request++;
  opener?.focus();
};
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openSearch();
  } else if (e.key === 'Escape' && dialog.open && !e.isComposing) {
    e.preventDefault();
    dialog.close();
  } else if (e.key === 'Escape' && menu?.open) {
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }
});
type Result = {
  url: string;
  meta: { title?: string };
  excerpt: string;
  sub_results?: { anchor?: { id: string }; excerpt: string }[];
};
type Engine = { search: (query: string) => Promise<{ results: { data: () => Promise<Result> }[] }> };
async function showResults() {
  const n = ++request,
    query = input.value.trim();
  results.replaceChildren();
  if (!query) {
    status.textContent = t('Search guides, components and release notes.', '搜索指南、组件和更新日志。');
    return;
  }
  status.textContent = t('Searching…', '正在搜索…');
  try {
    const engine = '/pagefind/pagefind.js';
    const index: Engine = await import(/* @vite-ignore */ engine);
    const hits = (await index.search(query)).results;
    if (n !== request) return;
    const data = await Promise.all(hits.slice(0, 12).map((item) => item.data()));
    if (n !== request) return;
    status.textContent = data.length
      ? t('Top results', '相关结果')
      : t('No matches. Try fewer words.', '未找到结果，请尝试更短的关键词。');
    for (const item of data) {
      const url = new URL(item.url, location.origin);
      if (url.origin !== location.origin) continue;
      const a = document.createElement('a'),
        title = document.createElement('strong'),
        excerpt = document.createElement('span');
      // Pagefind's best match may be inside a folded version. Use only a
      // known heading ID on this page, never a URL supplied by the content.
      const best = item.sub_results?.[0];
      const id = best?.anchor?.id;
      const section =
        url.pathname.includes('/marketplace/') && id && /^(?:v\d+\.\d+\.\d+|readme-[a-z-]+)$/.test(id);
      if (section) url.hash = id;
      a.href = local(url.pathname, localeOf(url.pathname)) + url.hash;
      title.textContent = item.meta.title || url.pathname;
      excerpt.textContent = (section && best ? best.excerpt : item.excerpt).replace(/<\/?mark>/g, '');
      a.append(title, excerpt);
      results.append(a);
    }
  } catch {
    if (n === request)
      status.textContent = t(
        'Search unavailable. Browse the guides or try again later.',
        '暂时无法搜索，请浏览文档或稍后重试。',
      );
  }
}
input.oninput = showResults;
dialog.addEventListener('keydown', (e) => {
  const links = Array.from(results.querySelectorAll('a'));
  if (!links.length) return;
  const i = links.findIndex((a) => a === document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const j = e.key === 'ArrowDown' ? i + 1 : i - 1;
    (links[j] || input).focus();
  }
  if (e.key === 'Enter' && e.target === input && !e.isComposing) links[0].click();
});
async function copyFrom(button: HTMLButtonElement, value: string) {
  const previous = button.textContent;
  button.disabled = true;
  try {
    await navigator.clipboard.writeText(value);
    button.textContent = t('Copied', '已复制');
  } catch {
    button.textContent = t('Select and copy manually', '请手动选择并复制');
  } finally {
    setTimeout(() => {
      button.disabled = false;
      button.textContent = previous;
    }, 1800);
  }
}
// Keep site-owned copy controls off untrusted repository examples.
document.querySelectorAll('pre:not(.published-markdown pre)').forEach((pre) => {
  const block = document.createElement('div'),
    copy = document.createElement('button');
  block.className = 'code-block';
  copy.textContent = t('Copy', '复制');
  copy.onclick = () => copyFrom(copy, pre.textContent || '');
  pre.replaceWith(block);
  block.append(pre, copy);
});
document.querySelectorAll<HTMLButtonElement>('button[data-copy]').forEach((btn) => {
  btn.onclick = () => copyFrom(btn, btn.dataset.copy!);
});
