# Public inputs

The verifier and MIT license come from [components at 85825e0](https://github.com/Aides-Project/components/tree/85825e0a2c09f1f55bbec3be90db24d296250c60).
The catalog vectors are from the same commit. Update the reviewed verifier and test vectors together.
Review new signing keys independently before changing keys.json. The signing service lives in components.

To regenerate schema and Markdown mirrors run
`node scripts/sync-specifications.mjs /path/to/components <reviewed-full-commit>`.
The script reads specific Git blobs. It never evaluates upstream content.
The source URLs inside the JSON schemas preserve their original identities.
Release test vectors come from the app's distribution directory.

mac.mjs mirrors the app publisher's reviewed artifacts.mjs in scripts/macos/deliver.
The updater key matches the verified 0.5.0 client. New release notes come from
distribution/notes.json in the public application repository.
