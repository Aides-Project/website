---
title: 'Package format'
description: 'Map each entry in component.json to the file the host reads.'
---

## Start with the manifest

Place [component.json](/schemas/v1/component.json) directly inside `component/`. Declare schemaVersion 1, a stable short ID, display name, description, semantic version, minimum Aides version and at least one entry. A package ID is unique within a source. The host assigns each installation its own UUID.

| Entry     | File                   | Purpose                                                    |
| --------- | ---------------------- | ---------------------------------------------------------- |
| Connector | `connectors/*.json`    | Declare typed operations, resources and connections        |
| Skill     | `skills/<id>/SKILL.md` | Describe a task in Markdown with YAML name and description |
| View      | `views/*.json`         | Define a page with native controls                         |
| Widget    | `widgets/*.json`       | Render a smaller dashboard surface                         |

Keep stable entry IDs per kind. References such as `connector:docs` resolve inside this installation. Declare optional dependencies explicitly. An entry reference cannot grant access.

## Move a connector directory (development preview)

Use a CLI, client and workspace host that support plural paths. If the released tools or the linked manifest reference still require the singular directory, test locally with a matching development build and wait to publish. Move the whole source directory to `component/connectors/`. Paths in the archive start inside `component/`. Omit that prefix in declarations.

1. Update each `connectors[].entry` to its new path, such as `connectors/station.json`. Update each `execution.script` too, for example `connectors/scripts/compare.js`. Multiple operations can share a script.
2. Keep dependencies such as `connector:station`, operation IDs, bindings and permissions. Set `minAidesVersion` to at least `0.8.6` and preserve any higher requirement. Packages without connectors need no version change for this move.
3. Run the CLI’s `validate`, `package` and `verify` commands. For mixed directories, missing files or collisions, check case and every reference. Avoid overwrites, links and fallback paths.

Read and verify legacy packages at their original `connector/` paths. Keep installed copies, signed archives and published versions intact. Submit the migrated source for review as a new version.

## Choose compatible versions

Set `minAidesVersion` to the earliest stable version that supports **all** your entries. Keep the version fields separate.

| Field                                        | Use                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `schemaVersion` in the manifest              | Keep `1` even when distributing through catalog v2.                                                    |
| `version` in the manifest                    | Version the package. Publish changed bytes under a new version.                                        |
| `presentationVersion` on each View or Widget | Version 3 requires Aides 0.7.0. Use 4 for new pages targeting 0.8.0 or later.                          |
| `execution.version` for the `host` adapter   | Use `1` and require at least Aides 0.8.0. Check [host capabilities](/developers/reference) separately. |
| `version` on a dataset                       | Track structural changes and test migrations on a copy.                                                |

For presentation 3 and 4, keep the complete English source in `component/locales/en.json`. Use stable keys such as `@l10n:view.overview.title`. Add one [dictionary](/schemas/v1/locale.json) per optional language, such as `zh-Hans.json`. Keep argument names identical. Missing translations fall back to English. A Skill without UI references needs no dictionary.

## Keep the archive small

Use UTF-8, regular files and relative paths. Keep credentials, tests and development instructions outside the package. Explicitly reference scripts under `connectors/scripts/`. Store optional Skill material in its own `references/` folder.

The canonical ZIP is uncompressed. Limits are 128 files, 512 KiB per file, 4 MiB of content and 5 MiB for the archive. A Skill file is limited to 32 KiB. Run the CLI packager to preserve ordering and headers. The [manifest reference](/developers/components/manifest.md) and [examples](/developers/examples) show the details.
