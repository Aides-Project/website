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
node --test scripts/sync-content.test.mjs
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

| Input                                                              | Owner                      | How the site uses it                                                                                                                                                         |
| ------------------------------------------------------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product and policy pages                                           | This repository            | Astro routes, shared navigation, translations and screenshots                                                                                                                |
| User and developer guides                                          | This repository            | Starlight renders reviewed Markdown and MDX from `src/content/docs`                                                                                                          |
| [Component contracts](https://github.com/Aides-Project/components) | Component maintainers      | Reviewed specification and schema snapshots. See [public inputs](scripts/upstream/README.md)                                                                                 |
| macOS releases                                                     | Application maintainers    | Verify the release feed, DMG and checksums. Associate each version with bilingual notes. Historical GitHub notes can exist without a verified current download               |
| Official components                                                | Central registry publisher | Verify the Ed25519 signature, snapshot, repository identities and package bytes before generating pages. Only a compatible application release enables links that open Aides |

The production build reads validated public metadata. A clean development checkout can show empty states while the live deployment is populated. The site never connects to a workspace. A link to Aides carries only a short component ID. The host verifies the release and requires native confirmation. See [Contributing](CONTRIBUTING.md) before changing content, trust boundaries or screenshots.

## Deploy and recover

The [validation workflow](.github/workflows/validate.yml) builds a separate no-index preview for branches and pull requests. Download the static preview artifact to inspect its contents. Keep preview output separate from production. The [publication workflow](.github/workflows/deploy.yml) validates changes on protected `main` and accepts manual runs and release notifications. It checks for changes twice an hour. Notifications trigger independent verification of public inputs.

The dedicated Cloudflare Worker is `aides-website`. Static output lives in `dist/`. Only the production environment needs the site deployment token and account ID. DNS, software publishing and registry signing use separate permissions. Operators enable the matching `SYNC_NOTES`, `SYNC_REGISTRY` and `SYNC_RELEASES` variables when those endpoints are verified. Set `DEPLOY_ENABLED` only for the intended Worker. After the first verified deployment, `SITE_LIVE` enables comparison against the previous publication record.

### Marketplace catalog transition

Keep `SITE_LIVE=true` on an existing site. The original `SYNC_REGISTRY` setting selects the signed v1 index. To transition, verify the reviewed [public inputs](scripts/upstream/README.md), then confirm the publisher is serving both channels. Check the v2 index, matching immutable snapshot and package hashes in isolation before enabling `SYNC_REGISTRY_V2=true` in the protected production environment. A notification only triggers reconciliation. It cannot select a channel, URL, key or revision.

On the first successful switch, `publication.json` retains the last v1 `registry` watermark and records a separate `registryV2` watermark. An empty v2 index cannot replace an existing v1 catalog during this step. Subsequent runs always verify v2 against its own watermark, including when the switch is unset. Only a newer signed revision can withdraw entries. Expiry, a missing object, a conflicting revision or a failed verification blocks publication. Keep v1 available upstream for older clients. Restore v2 upstream and rerun instead of clearing watermarks. Marketplace details stay readable without a matching verified Mac release. Installation links require a matching catalog generation and the component’s minimum Aides version.

### Static deployment

For the live site the pinned CLI prepares the static build output. The publication job [stages a version](scripts/static-version.mjs) using [Cloudflare Direct Uploads](https://developers.cloudflare.com/workers/static-assets/direct-upload/) before assigning traffic. Deployment and version messages must match the previous publication digest. An unrecognized revision, a traffic split, an unexpected binding or a newer build stops publication. If staging succeeds but activation fails, inspect the staged version and the active publication before retrying. Keep production traffic on the last verified version until the discrepancy is resolved.

1. For a missing update, inspect the latest workflow, compare the live `/publication.json` and the release artifact, and rerun the publication workflow from current main. A repeated notification for identical data should leave the Worker unchanged.
2. For an upstream failure, keep the last good deployment. Verify public signatures, checksums, revision and timestamps before retrying. A withdrawn item must stay withdrawn. Resolve a damaged catalog by publishing a higher signed revision upstream.
3. For a layout regression, revert the site change through a new commit and rebuild against current trusted inputs. If immediate rollback is needed, pause deployment and select a previously verified Worker version only after confirming that its active links and recorded revisions remain safe. Preserve the highest accepted software and catalog records. Recheck both languages, download links, component status and real 404 responses before resuming.
4. Never replace historical DMGs, ZIPs or catalog snapshots to fix a site issue. Escalate release problems to the corresponding publisher.

## Licensing

MIT. See [LICENSE](LICENSE). Branding follows the [application artwork](https://github.com/Aides-Project/aides-app/blob/main/scripts/macos/Resources/AppIcon.svg). [Lucide](https://lucide.dev/) icon notices are in [THIRD-PARTY.txt](THIRD-PARTY.txt). The mirrored public contracts and verification tools retain their [upstream license](scripts/upstream/LICENSE).
