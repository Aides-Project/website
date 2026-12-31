# Aides website

[Aides](https://aides.dev/) is a personal AI workspace for macOS. This repository builds the [English](https://aides.dev/) and [Simplified Chinese](https://aides.dev/zh/) website, guides, component catalog and release notes. [Aides for Mac](https://github.com/Aides-Project/aides-app) owns software updates. [Aides components](https://github.com/Aides-Project/components) owns the package format and official catalog.

## Run locally

Use Node.js 24.24.0 and pnpm 11.25.0. A clean checkout contains the public inputs for an offline build after dependencies have been installed. Development and validation require no service accounts or application data.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

For full-text search, the security headers and responsive images, build first. Preview listens on [127.0.0.1:4321](http://127.0.0.1:4321). Set `PORT` if you need another port.

```sh
pnpm build
pnpm validate
pnpm preview
```

## Run checks

```sh
pnpm format:check
pnpm lint
pnpm check
pnpm test
node --test scripts/*.test.mjs
AIDES_PREVIEW=1 pnpm build
pnpm validate
pnpm exec playwright install chromium webkit
pnpm test:e2e
pnpm exec cf deploy dist --dry-run
```

On Linux, add `--with-deps` to the Playwright install command if the system lacks browser dependencies. Stop any preview on port 4321 before running the browser suite. The suite starts and stops its own server.

## Policy review

The public build and the downloadable preview contain the same policy pages. `AIDES_PREVIEW=1` changes indexing headers and robots instructions. It does not enable access to unpublished content. Run `pnpm build && pnpm validate` for the public output, then `AIDES_PREVIEW=1 pnpm build && pnpm validate` for the preview.

Keep pending policy text, unconfirmed contact details and review artifacts outside this checkout and its Git history. Use a separate private, loopback-only review environment. Never upload its output as a branch preview. Validation rejects an unpublished terms route, unverified domain mailboxes and changes to the visible English or Chinese privacy text. When updated notices are approved for publication, review the identity, contact channels and effective dates in both languages first. Update the corresponding checks in `scripts/validate.mjs` and browser tests with the approved changes. The privacy checks use SHA-256 of each page’s rendered `main` text with whitespace collapsed and trimmed.

## Where content comes from

| Input                                                              | Owner                      | How the site uses it                                                                                                                                                     |
| ------------------------------------------------------------------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Product and policy pages                                           | This repository            | Astro routes, shared navigation, translations and screenshots                                                                                                            |
| User and developer guides                                          | This repository            | Starlight renders reviewed Markdown and MDX from `src/content/docs`                                                                                                      |
| [Component contracts](https://github.com/Aides-Project/components) | Component maintainers      | Reviewed specification, parser and schema snapshots. See [public inputs](scripts/upstream/README.md)                                                                     |
| Official catalog                                                   | Central registry publisher | Verify the signed index, matching snapshot and package bytes. Only current recommendations create Marketplace pages                                                      |
| Component documentation                                            | Component maintainers      | Match repository identities, refresh GitHub About and read README and CHANGELOG sections at verified release commits                                                     |
| App history                                                        | Application maintainers    | Combine public stable [GitHub Releases](https://github.com/Aides-Project/aides-app/releases) and verified distribution records. Group patches by major and minor version |
| App delivery                                                       | Application publisher      | Verify the release feed, DMG and checksums separately. Only a compatible verified app release enables links that open Aides                                              |

The production build reads validated public metadata. A clean development checkout can show empty states while the live deployment is populated. The site never connects to a workspace. A link to Aides carries only a short component ID. The host verifies the release and requires native confirmation. See [Contributing](CONTRIBUTING.md) before changing content, trust boundaries or screenshots.

### Marketplace

[Component authors](https://aides.dev/developers/publishing) maintain one English **About → Description** on GitHub. Editing it can refresh the summary between releases. The Chinese listing prefers the verified package translation. A missing About description falls back to the signed summary.

[Marketplace history](scripts/market-history.mjs) reads the user sections of `README.md` at the current catalog commit. Each verified version gets its own `CHANGELOG.md` section at that version’s commit. A change on a development branch waits for the next normal release. The protected GitHub Release job reads the same section after public catalog verification. It uses the existing tag and uploads no package. The site can show the change before the GitHub Release link exists. Use `/marketplace/<id>#changelog` or `/zh/marketplace/<id>#vX.Y.Z` to check a listing. Installation always uses the current signed catalog.

[Component Center display files](scripts/component-center.md) share the Marketplace’s verified release copy and reviewed artwork with native clients. The bilingual indexes support local search and link to content-addressed details and images. Only the signed catalog determines which components can appear.

### Public images

Use the [shared image component](CONTRIBUTING.md#adding-public-images) for icons, illustrations, banners, covers, previews and thumbnails. Review [new component artwork](scripts/component-center.md#approving-image-changes) at both display scales before updating the source or encoding approvals. The [optional WebP index](scripts/component-artwork-v1.md) leaves the original PNGs available to older clients.

### Native review links during GitHub delivery

While the Mac app ships on GitHub, the [client check](scripts/github-client.mjs) confirms a single reviewed build on every live v2 sync. It checks the public repository and tag, the latest stable release, the signed Sparkle feed, the DMG signature and the published checksums. It repeats the tag and release checks after download. An exact match records `githubClient` in `publication.json`. The catalog generation and each package’s minimum version still apply. A link opens a native review for one short ID. Aides checks the workspace and requests confirmation.

A failed check or a new release removes these links on the next sync. Users can still search the official catalog in Aides. To update the pin, independently review the app’s tag, build number, public assets, signatures, catalog support and native URL handler. Change the pin in a reviewed commit and verify both languages after deployment. Keep `SYNC_RELEASES` unchanged. Once the dedicated software feed is enabled or has a recorded watermark, only that feed can supply the compatible client. The GitHub check never writes download metadata or rescues a failed software verification.

### App changelog

[App history](scripts/app-history.mjs) reads the full list of public, stable [GitHub Releases](https://github.com/Aides-Project/aides-app/releases) and tags on every sync. The English changelog and its version pages use the release body’s title, section headings and bullets in their published order. The parser reads Markdown as text, discards the publisher’s hidden marker and skips retired upgrade instructions. Drafts, prereleases and previews stay outside the history.

Edit a published entry on GitHub, even for an older patch. The existing production workflow checks at minutes 7 and 37 of every hour (UTC) and can also run manually. GitHub may delay scheduled jobs. A body edit changes the publication digest without a new tag, app build or site commit. Identical inputs skip deployment. If GitHub returns an incomplete history or changes a pinned identity, the site retains the previous verified snapshot and checks again on the next run.

For Chinese, the publisher maintains corresponding lines in `distribution/notes.json`. A translation must match the same version, section and English line. While a translation is pending, readers see the new original for that line. An updated translation can publish in a later sync. A verified software-feed version without a GitHub Release uses its reviewed bilingual copy. Neither release text nor translations can change the download channel.

## Deploy and recover

The [validation workflow](.github/workflows/validate.yml) builds a separate no-index preview for branches and pull requests. Download the static preview artifact to inspect its contents. Keep preview output separate from production. The [publication workflow](.github/workflows/deploy.yml) validates changes on protected `main` and accepts manual runs and release notifications. It checks for changes twice an hour. The `registry-published` and `macos-published` notifications trigger independent verification of public inputs.

The workflow sets `SYNC_PRESENTATION=true` for [content reconciliation](scripts/sync-content.mjs). Its GitHub token has read access only. The digest in `/publication.json` covers the source revision, verified inputs and the display content in `/publication-content.json`. Identical inputs skip deployment. A failed refresh can reuse matching copy from a verified snapshot. Only the signed catalog decides which components remain listed. An optional documentation fetch must never delay a verified withdrawal.

The dedicated Cloudflare Worker is `aides-website`. Static output lives in `dist/`. Only the production environment needs the site deployment token and account ID. DNS, software publishing and registry signing use separate permissions. Operators enable the matching `SYNC_NOTES`, `SYNC_REGISTRY` and `SYNC_RELEASES` variables when those endpoints are verified. Set `DEPLOY_ENABLED` only for the intended Worker. After the first verified deployment, `SITE_LIVE` enables comparison against the previous publication record.

### Marketplace catalog transition

Keep `SITE_LIVE=true` on an existing site. The original `SYNC_REGISTRY` setting selects the signed v1 index. To transition, verify the reviewed [public inputs](scripts/upstream/README.md), then confirm the publisher is serving both channels. Check the v2 index, matching immutable snapshot and package hashes in isolation before enabling `SYNC_REGISTRY_V2=true` in the protected production environment. A notification only triggers reconciliation. It cannot select a channel, URL, key or revision.

On the first successful switch, `publication.json` retains the last v1 `registry` watermark and records a separate `registryV2` watermark. An empty v2 index cannot replace an existing v1 catalog during this step. Subsequent runs always verify v2 against its own watermark, including when the switch is unset. Only a newer signed revision can withdraw entries. Expiry, a missing object, a conflicting revision or a failed verification blocks publication. Keep v1 available upstream for older clients. Restore v2 upstream and rerun instead of clearing watermarks. Marketplace details stay readable without a matching verified Mac release. Installation links require a matching catalog generation and the component’s minimum Aides version.

### Missing marketplace assets

[Workers Static Assets headers](https://developers.cloudflare.com/workers/static-assets/headers/) match request paths, including missing files, and support at most 100 rules. A directory wildcard alone can therefore give a 404 the immutable policy intended for a successful download. The preview serves a revalidating 404 locally. It cannot verify the edge configuration.

The [disabled response header rule](scripts/asset-404-rule.json) is a proposal for the zone owner. It uses one [Transform Rule](https://developers.cloudflare.com/rules/transform/) slot. It targets only 404 responses on `aides.dev` under the Center image and detail paths, artwork images and icon previews. Set replaces the entire Cache-Control value so conflicting directives cannot survive. This [response change](https://developers.cloudflare.com/rules/transform/response-header-modification/) affects browser caching. It cannot change Cloudflare’s internal cache or evict an existing browser entry.

Publishing this site does not install or activate the rule. Any zone change requires separate approval. Review quota, route coverage and rule order in the zone’s [response header phase](https://developers.cloudflare.com/rules/transform/response-header-modification/create-api/), preserving other rules and keeping zone permissions outside this repository’s deployment workflow. Roll back by disabling only that rule.

Run `node scripts/check-asset-404.mjs` separately against the public site. It checks four missing digest URLs without credentials or redirects. Expect real 404s with zero lifetime, mandatory revalidation and no transformation. A failure is an open edge issue. Confirm successful image and JSON downloads still carry a one-year immutable policy, the indexes revalidate and security headers match the staged site. Use a fresh browser profile for retests.

### Static deployment

For the live site the pinned CLI prepares the static build output. The publication job [stages a version](scripts/static-version.mjs) using [Cloudflare Direct Uploads](https://developers.cloudflare.com/workers/static-assets/direct-upload/) before assigning traffic. Deployment and version messages must match the previous publication digest. An unrecognized revision, a traffic split, an unexpected binding or a newer build stops publication. If staging succeeds but activation fails, inspect the staged version and the active publication before retrying. Keep production traffic on the last verified version until the discrepancy is resolved.

1. For a missing update, inspect the latest workflow, compare both live publication files with the corresponding release artifact and inspect reconciliation warnings. Run `node scripts/check-publication.mjs dist` with `GITHUB_SHA` set to the actual 40-character site commit and the extracted files in `dist/`. Rerun the publication workflow from current main. A repeated notification for identical data should leave the Worker unchanged.
2. For an upstream failure, keep the last good deployment. Verify public signatures, checksums, revision and timestamps before retrying. A withdrawn item must stay withdrawn. Resolve a damaged catalog by publishing a higher signed revision upstream.
3. For a layout regression, revert the site change through a new commit and rebuild against current trusted inputs. If immediate rollback is needed, pause deployment and select a previously verified Worker version only after confirming that its active links and recorded revisions remain safe. Preserve the highest accepted software and catalog records. Recheck both languages, download links, component status and real 404 responses before resuming.
4. Never replace historical DMGs, ZIPs or catalog snapshots to fix a site issue. Escalate release problems to the corresponding publisher.

## Licensing

MIT. See [LICENSE](LICENSE). Branding follows the [application artwork](https://github.com/Aides-Project/aides-app/blob/main/scripts/macos/Resources/AppIcon.svg). [Lucide](https://lucide.dev/) icon notices are in [THIRD-PARTY.txt](THIRD-PARTY.txt). The mirrored public contracts and verification tools retain their [upstream license](scripts/upstream/LICENSE).
