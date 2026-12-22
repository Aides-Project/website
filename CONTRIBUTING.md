# Contributing to aides.dev

Use the [local setup and checks](README.md). Start with one user task, make the change in both languages and check it in a production build. For sensitive issues, follow [Security](https://aides.dev/security). Keep private information out of public submissions.

## Pages and translations

- Put product pages under `src/pages/[...lang]`. Shared labels live beside the relevant Astro components. Helpers in `src/lib/i18n.ts` preserve the path and resolve the language.
- Put guides under `src/content/docs/docs` or `src/content/docs/developers`. Add the corresponding file under `src/content/docs/zh/`. Keep route stems and section order aligned so switching language can preserve the active section. Use a distinct title, short description, prerequisites, steps, expected outcome and recovery advice.
- Use Markdown for prose. Reserve reviewed MDX for site components, such as a native screenshot. Never execute downloaded documentation, third-party scripts or component code to build the website.
- Keep text readable without JavaScript. Check keyboard navigation, visible focus and the table of contents on narrow screens. Open search with Command+K or Control+K. Test both “Operation receipts” and “操作回执”.
- For machine-readable content, update `public/llms.txt`. Import schema and specification changes only from a reviewed public commit using [the snapshot procedure](scripts/upstream/README.md). Publish contract fixes upstream first.

## Artwork

The mark uses the offset eyes and curve from the application icon. The share card uses that geometry and a captured demo workspace. Use system fonts, monochrome controls, restrained dot patterns and the existing tokens in `src/styles/base.css`. Keep text clear of decorative patterns. Preserve responsive layouts at 320, 390, 768 and 1440 CSS pixels and test both themes.

Use the latest released Aides in a fresh, isolated workspace with synthetic conversations and projects. Install matching packages from the verified official catalog and connect only example data. For GitHub, use the matching release’s offline Component Preview with fictional pull requests. Never post a comment.

Capture the entire active macOS window in English and Simplified Chinese. Include the title bar, all three colored window controls and the four rounded corners. Keep the main window visible when showing a settings panel. Exclude the desktop, cursor and shadow. Record the version and sample steps in `public/screenshots/README.txt`. Update the share image with the complete chat window.

Review every visible label and strip metadata before importing WebP files to `public/screenshots/`. Check the dashboard, window title, folder names, account selectors and status messages. Keep usernames, machine paths, personal information and production data out of the repository. Provide both English and Chinese alt text. Source previews are separate from the catalog. Component detail imagery must match the repository number, component ID and version in `src/lib/examples.ts`.

## Delivery changes

Propose changes with focused commits and include the exact checks run. Keep the locked Node, pnpm and dependency versions reproducible. Preview builds use read-only inputs. Never give a pull request access to production credentials. Review token scopes, signing key changes, revocations, malformed inputs and recovery procedures with the responsible publisher before changing a trust decision.
