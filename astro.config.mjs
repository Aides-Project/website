import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { favicon } from './src/lib/favicon.mjs';
import { publicFiles } from './scripts/public-files.mjs';

// Check even unreferenced files before Astro copies or serves public/.
publicFiles('public');

export default defineConfig({
  site: 'https://aides.dev',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'never' },
  integrations: [
    starlight({
      title: 'Aides',
      locales: { root: { label: 'English', lang: 'en' }, zh: { label: '简体中文', lang: 'zh-Hans' } },
      defaultLocale: 'root',
      sidebar: [
        {
          label: 'Docs',
          translations: { 'zh-Hans': '用户文档' },
          items: [
            'docs',
            'docs/getting-started',
            'docs/concepts',
            'docs/models',
            'docs/areas',
            'docs/components',
            'docs/permissions',
            'docs/sources',
            'docs/devices',
            'docs/troubleshooting',
          ],
        },
        {
          label: 'Developers',
          translations: { 'zh-Hans': '开发者' },
          items: [
            'developers',
            'developers/getting-started',
            'developers/components',
            'developers/reference',
            'developers/oauth',
            'developers/sources',
            'developers/examples',
            'developers/publishing',
          ],
        },
      ],
      components: {
        Sidebar: './src/components/DocSidebar.astro',
        Header: './src/components/Header.astro',
        Footer: './src/components/DocsFooter.astro',
        ThemeProvider: './src/components/Theme.astro',
        MobileMenuFooter: './src/components/Empty.astro',
      },
      customCss: ['./src/styles/base.css', './src/styles/docs.css'],
      editLink: { baseUrl: 'https://github.com/Aides-Project/website/edit/main/' },
      head: [{ tag: 'meta', attrs: { property: 'og:image', content: 'https://aides.dev/brand/share.png' } }],
      favicon: favicon.light,
      disable404Route: true,
      pagefind: false,
      credits: false,
      expressiveCode: false,
    }),
  ],
});
