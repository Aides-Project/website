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
- **App history.** Edit the [application repository](https://github.com/Aides-Project/aides-app) using its channel-specific [notes source](README.md#app-changelog). Verify patch grouping, tag and commit, date, original link and Chinese copy. Check that previews stay out of history and search until publication. Preserve the separate review of both production preview pages before delivery.

Run `node --test scripts/*.test.mjs` with the [site checks](README.md#run-checks). Use synthetic fixtures for missing pages, conflicting tags, rate limits and withdrawals. Verify that the last trusted copy survives a partial response and that a signed withdrawal still takes effect. Check Pagefind results in both languages. Disable JavaScript and follow direct links to confirm that page navigation still works. Treat all repository Markdown as data. Keep raw HTML, scripts, MDX execution and arbitrary install links out of rendered copy. Relative links and images must refer to the same repository and commit.

## Artwork

The mark uses the offset eyes and curve from the application icon. The share card uses that geometry and a captured demo workspace. Use system fonts, monochrome controls, restrained dot patterns and the existing tokens in `src/styles/base.css`. Keep text clear of decorative patterns. Preserve responsive layouts at 320, 390, 768 and 1440 CSS pixels and test both themes.

Use the latest released Aides in a fresh, isolated workspace with synthetic conversations and projects. Install matching packages from the verified official catalog and connect only example data. For GitHub, use the matching release’s offline Component Preview with fictional pull requests. Never post a comment.

Capture the entire active macOS window in English and Simplified Chinese. Include the title bar, all three colored window controls and the four rounded corners. Keep the main window visible when showing a settings panel. Exclude the desktop, cursor and shadow. Record the version and sample steps in `public/screenshots/README.txt`. Update the share image with the complete chat window.

Review every visible label and strip metadata before importing WebP files to `public/screenshots/`. Check the dashboard, window title, folder names, account selectors and status messages. Keep usernames, machine paths, personal information and production data out of the repository. Provide both English and Chinese alt text. Source previews are separate from the catalog. Component detail imagery must match the repository number, component ID and version in `src/lib/examples.ts`.

## Delivery changes

Propose changes with focused commits and include the exact checks run. Keep the locked Node, pnpm and dependency versions reproducible. Preview builds use read-only inputs. Never give a pull request access to production credentials. Review token scopes, signing key changes, revocations, malformed inputs and recovery procedures with the responsible publisher before changing a trust decision.
