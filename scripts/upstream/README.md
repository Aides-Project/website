# Public inputs

The v1 schemas, Markdown reference, catalog verifier, ZIP reader, JSON reader and both sets of catalog test vectors mirror the reviewed
components Git commit `1e0dbc31301348e69835eaa5a08df7d876e994f8`.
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
(`drive.json`) extensions. Native map, slider, plot and formula controls
remain in `ui.json`. These declarations specify a contract. Check actual host
capabilities and the signed catalog for availability. Keep
the links in both developer guides and `public/llms.txt` aligned with the
snapshot. Run `pnpm test`, `AIDES_PREVIEW=1 pnpm build` and `pnpm validate`
before submitting. If a reference fails, fix the source and import again.
Recover an older snapshot by re-running the same command with its reviewed
commit and restoring the matching guide links.
Release test vectors come from the app's distribution directory.

mac.mjs mirrors the app publisher's reviewed artifacts.mjs in scripts/macos/deliver.
The updater key matches the verified 0.5.0 client. New release notes come from
distribution/notes.json in the public application repository.
