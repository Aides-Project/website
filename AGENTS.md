# Working on the Aides website

Read README.md and CONTRIBUTING.md before editing. Build from a standalone checkout. The site owns presentation and bilingual guides. The application owns release facts and notes. The component repository owns public schemas, verification logic and the signed registry. Keep those boundaries when updating a page.

1. Check existing routes, both languages, data sources and the relevant upstream revision. Preserve the active URL, stable anchors, navigation, language links and no-script path.
2. Use Astro, Starlight and Pagefind with the existing monochrome design tokens. Keep public explanations accurate to the released software. Show unavailable and withdrawn states honestly. Never fabricate versions, signatures, abilities, account information or download totals.
3. Use synthetic demo data and reviewed native captures only. Keep private workspaces, internal documents, environment files and local paths out of all artifacts, commits and search indexes. Serve only validated current entries for installation. The website cannot grant access or inspect a host.
4. Run pnpm format:check, pnpm lint, pnpm check, pnpm test, node --test scripts/sync-content.test.mjs, pnpm build, pnpm validate and pnpm test:e2e. Use the README setup for browser dependencies. Verify affected layouts at desktop and mobile sizes, dark and light themes, keyboard navigation and both languages.
5. Keep third-party actions pinned to reviewed commits. Pull requests and previews must remain isolated from production. Never publish a test fixture or move a release pointer from this repository. Keep deployment, signing and storage credentials separate.
6. Report changed inputs, tests, remaining limitations and recovery steps. Verify deployed pages before describing them as live.
