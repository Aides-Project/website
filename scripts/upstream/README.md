# Public inputs

The catalog verifier, ZIP reader, JSON reader and both sets of catalog test vectors mirror the reviewed
components Git commit `31283025ddd907d0c7510c5b713408d984bdc6e0`.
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
Release test vectors come from the app's distribution directory.

mac.mjs mirrors the app publisher's reviewed artifacts.mjs in scripts/macos/deliver.
The updater key matches the verified 0.5.0 client. New release notes come from
distribution/notes.json in the public application repository.
