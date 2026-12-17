---
title: 'Package format'
description: 'Map each entry in component.json to the file the host reads.'
---

## Start with the manifest

Place [component.json](/schemas/v1/component.json) directly inside `component/`. Declare schemaVersion 1, a stable short ID, display name, description, semantic version, minimum Aides version and at least one entry. A package ID is unique within a source. The host assigns each installation its own UUID.

| Entry     | File                   | Purpose                                                    |
| --------- | ---------------------- | ---------------------------------------------------------- |
| Connector | `connector/*.json`     | Declare typed operations, resources and connections        |
| Skill     | `skills/<id>/SKILL.md` | Describe a task in Markdown with YAML name and description |
| View      | `views/*.json`         | Define a page with native controls                         |
| Widget    | `widgets/*.json`       | Render a smaller dashboard surface                         |

Keep stable entry IDs per kind. References such as `connector:docs` resolve inside this installation. Declare optional dependencies explicitly. An entry reference cannot grant access.

## Keep the archive small

Use UTF-8, regular files and relative paths. Keep credentials, tests and development instructions outside the package. Explicitly reference scripts under `connector/scripts/`. Store optional Skill material in its own `references/` folder.

The canonical ZIP is uncompressed. Limits are 128 files, 512 KiB per file, 4 MiB of content and 5 MiB for the archive. A Skill file is limited to 32 KiB. Run the CLI packager to preserve ordering and headers. The [manifest reference](/developers/components/manifest.md) and [examples](/developers/examples) show the details.
