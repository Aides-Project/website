# Component Center display files

The [production reconciler](sync-content.mjs) projects the Marketplace’s verified recommendations and publication history into static JSON and PNG files. Browsing does not contact a workspace. Readers never send search terms, installed IDs, user paths or credentials to the website.

## Reading version 1

Fetch `/component-center/v1/en/index.json` or `/component-center/v1/zh/index.json` from the fixed origin `https://aides.dev`. Accept JSON up to 2 MiB with `schemaVersion` equal to 1 and the requested `locale`. Render strings as plain text. Never follow redirects or interpret returned paths as arbitrary URLs.

- Each item in `entries` must match an independently verified, current recommendation on **all seven fields**. These are the short `id`, positive integer `repositoryID` and `ownerID`, stable `version`, full release `commit` (40 or 64 lowercase hex digits), package SHA-256 `digest` and `minAidesVersion`. The repository is `Aides-Project/comp-<id>`. Ignore duplicate or conflicting identities. An installed instance also requires the workspace’s own verified provenance.
- `name`, `englishName`, `summary` and the `keywords` string array support local search. `features` is an ordered list of objects containing `id`, `title` and `subtitle`. `daily` holds ordered IDs. Each of the `topics` supplies `id`, `title`, `tint` (blue, purple or sand), `imageID` and `members`. Intersect each group with verified choices before displaying it. Hide empty groups.
- `detail` supplies `path`, `sha256` and `bytes`. The only permitted path is `/component-center/v1/details/<sha256>.json`. Verify length, digest, schema, locale and all seven fields again. Limit each detail to 512 KiB. The fields `usage`, `question` and `result` are text. The optional example data in `samples` uses a label, a value and a symbol from `cloud.sun`, `sun.max` or `cloud.rain`. Clearly label examples. Opening one never executes a component.
- `history` lists formal releases by descending semantic version, including patches, with `version`, `minAidesVersion`, `changes`, `language` and `releaseURL`. Display the language of fallback notes. A nonempty release link must exactly equal `https://github.com/Aides-Project/comp-<id>/releases/tag/v<version>`. A missing body or link is an empty string. History never supplies a selectable package.
- `assets` holds arrays named `color`, `mono`, `illustration` and `banner`. Missing variants are omitted. Each reference contains `path`, `sha256`, `bytes`, pixel `width` and `height`, and integer `scale` 1 or 2. Accept only `/component-center/v1/assets/<sha256>.png`, with a matching lowercase SHA-256 and byte count. The 1× sizes are 72 × 72, 24 × 24, 128 × 128 and 896 × 256 respectively. Double both dimensions at 2×. Limit icons to 128 KiB, illustrations to 384 KiB and banners to 3 MiB. Request only visible images and the selected detail.

A missing file, stale identity, malformed response or failed check discards the affected display data. Use verified catalog copy and a local icon. Availability, withdrawals, package verification, workspaces, permissions, approvals and updates are decisions for the host. Display hashes check consistency and cannot establish official status.

## Reviewing changes

[Marketplace history](market-history.mjs) checks the repository identity, release tag, manifest, published README sections and changelog. The [shared projection](../src/lib/publication.ts) applies the same matching and language fallback for Astro and native readers. [Plain Markdown](published-markdown.mjs) omits code blocks, image requests, raw HTML and link targets. About text can refresh a summary. Only the corresponding release commit supplies a guide or history body.

For old releases without a structured guide, review both language versions against that release’s README before adding a [short description, example and usage note](center-copy.mjs). Index these by `copyKey(entry)` from the verified recommendation. The key is SHA-256 over compact JSON of the ordered array `[id, ownerID, repositoryID, version, commit, digest, minAidesVersion]`. Missing copy falls back to package translations, English or the signed summary. Future releases require a new review for curated examples.

Artwork has an independent lifecycle. Verify the numeric owner and repository, inspect the four files under `artwork/` at a full immutable commit and record their byte digests in [the artwork lock](center-art-lock.json). Use release-neutral artwork. A change that depicts a version-specific capability needs an explicit version constraint before inclusion. Keep the lock separate from discovery and eligibility. No lock entry, branch, tag or example can add a recommendation. The [renderer](center-art.mjs) checks every cached or downloaded file and rasterizes only its restricted static icon vocabulary. Public builds need no neighboring repositories.

## Preventing incomplete publications

After the bilingual projection, [the coverage check](require-artwork.mjs) starts from the active signed recommendations and their matching reviewed pins. Each needs color, mono, illustration and banner PNGs at both scales. A current WebP approval also requires the exact approved output unless the operator explicitly selected PNG-only recovery. A missing record, missing scale or failed render stops ordinary reconciliation before it can announce a new publication. [Marketplace verification](verify-marketplace.mjs) compares the rendered PNG candidates with the indexes in both languages before deployment and after activation.

When a check fails, inspect the component, kind, scale and source, render or write stage. Transient downloads have up to three attempts within the shared deadline. The build cache is only a hint. Its key advances with the reviewed inputs and the prior catalog so a newly admitted component can populate the next cache. Never satisfy a missing pin by fetching a branch or substituting an earlier component identity.

A newly restricted release or catalog removal still takes precedence. When the previous membership cannot be recovered during a verified catalog change, allow for a removal as well. Inspect any coverage warning from these transitions and rerun reconciliation once the approved sources are available. Never restore withdrawn records from cached artwork.

## Reviewing service examples and access limits

[Service copy](service-copy.json) pairs a short example and fallback instructions for Component Center with an access note for both Marketplace pages. Use a separate `id@version` for each reviewed package. Keep the exact minimum host and both translations together. Check each example against the tagged guide and what the shipping host allows. A text-only Skill must explain what the user provides and which external actions remain unavailable. Preserve the verified package summary, GitHub About and published guide.

An entry in this file alone has no effect. To propose bindings after release, use a current verified v2 pointer and its byte-identical immutable snapshot. Independently review the package ZIP, registration and tag. Prepare a private review JSON object with `registryV2` (the exact schemaVersion, revision and payload digest from the verified publication) and `entries` (only the seven identity fields above for each selected recommendation). Do not include credentials, permission records or unreviewed entries.

```sh
node scripts/prepare-service-copy.mjs "$SIGNED_V2" "$SNAPSHOT" "$REVIEW" > "$PROPOSED"
diff -u scripts/service-copy-keys.json "$PROPOSED"
```

Use a separate output path. The command works offline and never edits a source file. It verifies the signature, freshness, snapshot, publication stamp and selected identities, preserving other bindings. Review the resulting identity and text digests before applying the diff to [the copy bindings](service-copy-keys.json). Recheck both languages after any edit. New package identities or changed copy cannot reuse a stale binding. Removing that binding restores the ordinary publication fallback. Binding text cannot list a package, authorize a service or enable an install link.

## Approving image changes

1. Review the pinned `icon-color.svg`, `icon-mono.svg`, `illustration.png` and `banner.png` as a set. Check the subject, rights, absence of personal data and both languages. Keep test-only components in isolated proofs. Stage original bytes by SHA-256 outside the public tree. In an isolated checkout, call [renderCenterArt(kind, bytes)](center-art.mjs) for each kind. Preserve the PNG bytes and digest for both scales. Keep both icons as lossless PNGs.
2. Generate alternatives from **each scale’s PNG** using [encodeArtwork(data, mode)](artwork-codec.mjs). Use `'lossless'` for transparent illustrations and compare every decoded pixel, including alpha. Start banners at quality 98 alongside lossless. Never upscale, recompress a lossy candidate or apply one setting to the entire catalog.
3. Have an independent reviewer compare randomized pairs at rendered size on the site and in the native app at 1× and 2×, in light and dark themes. Check edges on white, black and card backgrounds, shadows, gradients, paper texture and text contrast in wide and narrow layouts. Inspect crops after the blind comparison. Record the reviewer, environment, simulated versus physical scale, source and output hashes, bytes, tool versions, paired captures and decision per ID, kind and scale. Repeat affected reviews after any source or encoder change. If either surface loses detail, try lossless. Keep the PNG when uncertain or when WebP saves no bytes.
4. Prepare a local JSON array of **all retained WebP choices**, including unchanged approvals. Each object has exactly `id`, `kind` (`illustration` or `banner`), numeric `scale` (1 or 2), `mode` (`"lossless"` or a reviewed numeric quality), `png` and `sha256`. The hashes are lowercase SHA-256 of the exact v1 PNG and reviewed WebP respectively. Leave PNG-only decisions out. Identical PNGs of the same kind and scale must agree across uses.

Run from the repository root with `CHOICES` pointing to the reviewed JSON and `SOURCE_CACHE` to the directory of original files named by their digest. The [lock command](lock-artwork.mjs) regenerates the **entire** [decision file](artwork-decisions.json) and checks that both hashes reproduce. Review additions and removals before committing. Keep proofs, test catalogs, caches and generated public files out of Git.

```sh
node scripts/lock-artwork.mjs "$CHOICES" "$SOURCE_CACHE"
git diff -- scripts/center-art-lock.json scripts/artwork-decisions.json
node --test scripts/*.test.mjs
```

On sync, [the optional projection](component-artwork.mjs) selects only current verified references. A missing approval or unreproducible result leaves the PNG intact. For a complete WebP set, the browser chooses one candidate and the enhanced view retries PNG once on failure. A partial set uses PNG throughout. Follow the [format and compatibility rules](component-artwork-v1.md) for new readers.

## Checking a deployment

Run `node --test scripts/*.test.mjs` and the [site checks](../README.md#run-checks). A standalone checkout intentionally has no generated projection. A protected sync stages both locales together and records their exact SHA-256 values in `publication.json` under `center.en` and `center.zh`. Content-addressed paths make an image-only change update the digest. The existing publication workflow checks both indexes, details and PNGs before staging and before activation. The live check compares both index files byte for byte. Older publication records remain readable.

For a populated rehearsal, use the matching verified registry and synchronized public files in an isolated checkout. Run `pnpm build && pnpm validate`, then `AIDES_ARTWORK_E2E=1 pnpm test:e2e` so a missing sample fails. Confirm that the bad-WebP test actually runs when testing banner alternatives. Inspect both locales from first paint to decode on a slow connection, then filter, revisit, switch language and block images or scripts. Check for stable layout, one normal request per selected candidate and no banner requests on the list. Verify revalidation of HTML and indexes and a year of immutable caching with `no-transform` on hashed images. Never upload rehearsal data.

When present, `publication.json` records the optional manifest digest in `artwork`. A broken declared manifest or missing asset must stop activation. Use `GITHUB_SHA` from the build and run `node scripts/check-publication.mjs dist` on its artifact. The [live verifier](verify-artwork.mjs) checks responses against the staged public files after activation. For PNG-only recovery, set `AIDES_DISABLE_ARTWORK=1` during **content sync**, rebuild against current verified inputs and repeat the checks. Confirm that both the optional field and manifest are absent. Keep the highest trusted revisions and all withdrawals. Follow [protected recovery](../README.md#static-deployment) for a live change.
