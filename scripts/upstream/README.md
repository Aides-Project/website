# Public inputs

The v1 schemas, Markdown reference, catalog verifier, ZIP reader, JSON reader and both sets of catalog test vectors mirror the reviewed
components Git commit `e1337eb75ffa3eab055106543100abb69d5bdae2`.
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
`public/schemas/v1/` against the same revision. The original five-file
snapshot and the six-file snapshot with `host.json` are supported. Keep
the links in both developer guides and `public/llms.txt` aligned with the
snapshot. Run `pnpm test`, `AIDES_PREVIEW=1 pnpm build` and `pnpm validate`
before submitting. If a reference fails, fix the source and import again.
Recover an older snapshot by re-running the same command with its reviewed
commit and restoring the matching guide links.
Release test vectors come from the app's distribution directory.

mac.mjs mirrors the app publisher's reviewed artifacts.mjs in scripts/macos/deliver.
The updater key matches the verified 0.5.0 client. New release notes come from
distribution/notes.json in the public application repository.
