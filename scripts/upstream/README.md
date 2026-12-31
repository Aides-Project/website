# Public inputs

The v1 schemas, Markdown reference, catalog verifier, ZIP reader, JSON reader and both sets of catalog test vectors mirror the reviewed
components Git commit `cf142bb6c7416e5f115cbe1527864da27f04f035`.
Before publishing, verify this revision is available in Aides-Project/components
and compare `registry/verify.mts`, `conformance/registry/vectors.json`,
`conformance/registry/channels.json`, `cli/lib/archive.mts` and `cli/lib/fields.mts`
byte for byte. Update these mirrors together.
The MIT license is from [components at 85825e0](https://github.com/Aides-Project/components/tree/85825e0a2c09f1f55bbec3be90db24d296250c60).
Review new signing keys independently before changing keys.json. The signing service lives in components.

To regenerate schema and Markdown mirrors run
`node scripts/sync-specifications.mjs /path/to/components <reviewed-full-commit>`.
The script reads specific Git blobs. It never evaluates upstream content.
The source URLs inside the JSON schemas preserve their original identities.
Use a public, reviewed components commit. Check the recorded SHA in
`src/data/specifications.json`, the Markdown links and the exact bytes of
`public/schemas/v1/` against the same revision. Use
`node scripts/sync-specifications.mjs /path/to/components <reviewed-full-commit> --check`
to compare the generated files, executable mirrors, vectors and registry keys
without writing. Review changes to code or keys separately. The importer
does not install them. It accepts the original five schemas, the host extension
and the referenced Apple (`apple.json`, `apple-matrix.json`) and Drive
(`drive.json`) extensions. Check the paired service-group schemas
(`service-groups.json` and `service-group-routes.json`) together. Snapshots
that reference OAuth also require `schemas/oauth/v1/payload.json`,
`schemas/oauth/v2/payload.json` and `schemas/oauth/v2/reference.json` from
the same revision. The importer resolves the entire graph offline. Native map, slider, plot and formula controls
remain in `ui.json`. These declarations specify a contract. Check actual host
capabilities and the signed catalog for availability. Keep
the links in both developer guides and `public/llms.txt` aligned with the
snapshot. Run `pnpm test`, `AIDES_PREVIEW=1 pnpm build` and `pnpm validate`
before submitting. If a reference fails, fix the source and import again.
Recover an older snapshot by re-running the same command with its reviewed
commit and restoring the matching guide links.
Release test vectors come from the app's distribution directory.

mac.mjs mirrors the app publisher's reviewed artifacts.mjs in scripts/macos/deliver.
The updater key matches the verified 0.5.0 client. The public GitHub Releases API
supplies the published English headings and text. The site matches Chinese lines
from `distribution/notes.json` in the application repository to that text. A production
preview uses `distribution/upcoming/<version>.json` from the reviewed release
commit. Only a verified public release can move it into the archive.

## Component publication text

The reviewed text parser, activation receipts and workflow reader are pinned to
[components b570c8d](https://github.com/Aides-Project/components/tree/b570c8d74403b75b8962aed645f58053bfca5efe).
Compare `registry/publications.json` and `registry/publication-runs.mjs` with the
same files here. They identify historical publications. The signed catalog
continues to determine availability.

`publication.mjs` mirrors the reviewed `cli/lib/publication.mjs` from
Aides-Project/components, independently of the catalog verifier. Its SHA-256
is `eb50acdcc5e131058d48b124f2f22a1bd78b4936e6f80ba51bd81ad3c6f8ad37`.
Verify the file against a reviewed public components revision before deploying.
From a checkout of the website, set `COMPONENTS` to a clean checkout of the
public components repository and `REV` to the full reviewed Git commit.

```sh
git -C "$COMPONENTS" show "$REV:cli/lib/publication.mjs" | cmp - scripts/upstream/publication.mjs
node --test scripts/market-history.test.mjs
```

Review parser changes separately before updating the mirror and digest. Keep
the CommonMark and link restrictions in the website. Invalidate cached excerpts
when changing the extraction rules. Never fetch or execute upstream modules
during a site build.
