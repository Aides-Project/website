# Contributing to aides.dev

Use the [local setup and checks](README.md). Start with one user task, make the change in both languages and check it in a production build. For sensitive issues, follow [Security](https://aides.dev/security). Keep private information out of public submissions.

## Pages and translations

- Put product pages under `src/pages/[...lang]`. Shared labels live beside the relevant Astro components. Helpers in `src/lib/i18n.ts` preserve the path and resolve the language.
- Put guides under `src/content/docs/docs` or `src/content/docs/developers`. Add the corresponding file under `src/content/docs/zh/`. Keep route stems and section order aligned so switching language can preserve the active section. Use a distinct title, short description, prerequisites, steps, expected outcome and recovery advice.
- Use Markdown for prose. Reserve reviewed MDX for site components, such as a native screenshot. Never execute downloaded documentation, third-party scripts or component code to build the website.
- Keep text readable without JavaScript. Check keyboard navigation, visible focus and the table of contents on narrow screens. Open search with Command+K or Control+K. Test both “Operation receipts” and “操作回执”.
- For machine-readable content, update `public/llms.txt`. Import schema and specification changes only from a reviewed public commit using [the snapshot procedure](scripts/upstream/README.md). Publish contract fixes upstream first.

## Synchronized content

Correct public copy in the repository that owns it. Keep generated histories, snapshots and search indexes out of source edits.

- **Component summaries.** Check the numeric owner and repository IDs and the manifest ID. Compare the live GitHub About description with the verified package summary and Chinese translation. Preserve human edits. The website never writes to component repositories.
- **Component guides and history.** Follow [Publish a component](src/content/docs/developers/publishing.md). Test a changed About description with the same signed package and a changed development README with the same published commit. Only the summary should change. Check `#changelog`, each `#vX.Y.Z`, the original README and any real GitHub Release link in both languages. A missing translation falls back to English per section or version. Keep account limits visible.
- **App history.** Edit the [GitHub Release](https://github.com/Aides-Project/aides-app/releases) and keep the [reviewed translations](README.md#app-changelog) paired with the English source. Use a version heading, then Added, Improved and Fixed as level-three headings. Use one bullet per change. Verify patch grouping, tag, commit, date, original link and both languages on the list and details. Test a body-only edit with an unchanged tag and an older translation file. Check that previews stay out of history and search until publication. Preserve the separate review of both production preview pages before delivery.

Run `node --test scripts/*.test.mjs` with the [site checks](README.md#run-checks). Use synthetic fixtures for missing pages, conflicting tags, rate limits and withdrawals. Verify that the last trusted copy survives a partial response and that a signed withdrawal still takes effect. Check Pagefind results in both languages. Disable JavaScript and follow direct links to confirm that page navigation still works. Treat all repository Markdown as data. Keep raw HTML, scripts, MDX execution and arbitrary install links out of rendered copy. Relative links and images must refer to the same repository and commit.

## Artwork

The mark uses the offset eyes and curve from the application icon. The share card uses that geometry and a captured demo workspace. Use system fonts, monochrome controls, restrained dot patterns and the existing tokens in `src/styles/base.css`. Keep text clear of decorative patterns. Preserve responsive layouts at 320, 390, 768 and 1440 CSS pixels and test both themes.

Use the latest released Aides in a fresh, isolated workspace with synthetic conversations and projects. Install matching packages from the verified official catalog and connect only example data. For GitHub, use the matching release’s offline Component Preview with fictional pull requests. Never post a comment.

Capture the entire active macOS window in English and Simplified Chinese. Include the title bar, all three colored window controls and the four rounded corners. Keep the main window visible when showing a settings panel. Exclude the desktop, cursor and shadow. Record the version and sample steps in `public/screenshots/README.txt`. Update the share image with the complete chat window.

Review every visible label and strip metadata before importing WebP files to `public/screenshots/`. Check the dashboard, window title, folder names, account selectors and status messages. Keep usernames, machine paths, personal information and production data out of the repository. Provide both English and Chinese alt text. Source previews are separate from the catalog. Component detail imagery must match the repository number, component ID and version in `src/lib/examples.ts`.

### Adding public images

Route every new icon, illustration, banner, cover, preview and thumbnail through [PublicImage.astro](src/components/PublicImage.astro). Keep vector controls and the fixed brand mark as vectors. For a zoomable screenshot use [Shot.astro](src/components/Shot.astro), which selects the localized file and loads the full image on demand. For a simple preview in `src/components/`, use the same reviewed source directly.

```astro
---
import Picture from './PublicImage.astro';
import { localeOf, translate } from '../lib/i18n';
import { screenshot } from '../lib/public-image';

const locale = localeOf(Astro.url.pathname);
const t = translate(locale);
const image = await screenshot(locale === 'zh' ? 'chat-zh' : 'chat', import.meta.env.DEV);
---

{image && (
  <Picture image={image} sizes="min(46rem, 90vw)" alt={t('A conversation in Aides', 'Aides 中的对话')} />
)}
```

For Marketplace entries, take `story?.images.icon`, `.banner` or `.illustration` from [centerFor(locale)(item)](src/lib/component-center.ts) after checking the current signed recommendation. Follow the [artwork review](scripts/component-center.md#approving-image-changes) for source changes. Keep text and actions usable if the reference is absent.

For a new source, add a build-time adapter beside [screenshot](src/lib/public-image.ts). Verify ownership, public visibility, validity period and permitted use **before** reading cached bytes. Validate the path, byte limit, SHA-256, static format and pixel dimensions. Call `publicImage({ scope: 'public', kind, cache, width, height, variants })` with the 1× dimensions and the checked candidates. Each variant supplies `src`, `format`, input digest `source`, pixel dimensions and `scale`. Only attach a verified `webp` alternate to a PNG. Pass the returned reference unchanged. The factory checks shape and paths. The adapter must establish trust.

Keep restricted, expiring and temporary material out of static builds, previews, logs and browser storage. Leave personal attachments in their existing permission-scoped flows with no persistence by default. After expiry, revocation or a change of account or workspace, discard stale results and check access again. Public copies can survive withdrawal in a browser cache.

1. Reuse decoded images and DOM nodes when filtering or changing layout. Reserve the display area. Match `sizes` to the CSS width or omit it for density selection. Localize informative alt text and use `alt=""` for decoration. Show a fallback only for a missing reference or final failure.
2. Let the browser manage the HTTP cache and eviction. Choose `revalidate` for mutable paths such as screenshots. Reserve `immutable` for content-addressed files and check the actual [header rules](scripts/headers.mjs). The reference alone cannot set HTTP headers. Enable `preview` only for measured first-paint gains on reviewed immutable images.
3. Let the browser fetch one same-origin candidate when needed. Default to lazy loading. Give high priority only to a measured first-screen bottleneck. Avoid direct requests, CSS image duplicates, service workers and manual image stores.

Run the [site checks](README.md#run-checks). [Source checks](scripts/public-image-routing.test.mjs) report common bypasses by file and line. Extend [adapter tests](tests/unit/public-image.test.ts) with bad paths, expired access and changed digests for each new source. Check cold and repeat visits, offline fallback, delayed decoding, keyboard navigation, reduced motion and disabled scripts in both languages. Verify the chosen URL, transfer count and stable layout in Chromium and WebKit.

## Delivery changes

Propose changes with focused commits and include the exact checks run. Keep the locked Node, pnpm and dependency versions reproducible. Preview builds use read-only inputs. Never give a pull request access to production credentials. Review token scopes, signing key changes, revocations, malformed inputs and recovery procedures with the responsible publisher before changing a trust decision.
