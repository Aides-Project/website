---
title: 'Publish a component'
description: 'Prepare an archive, test the upgrade path and distribute it to users.'
---

## Check the release

Follow [Your first Skill](/developers/getting-started) to check out the pinned CLI. Read the changelog and check the manifest version, license, minimum Aides version and new permissions. Run the tests, package the directory and verify the ZIP against its SHA-256 sidecar.

Install that same file in an isolated workspace. Test approval, revocation, uninstall and reinstall. For a structure change, migrate a copy of the dataset, verify record IDs and revisions and test interruption, conflict and rollback. Keep the original until verification succeeds.

## Community releases

Keep the template’s reusable workflows pinned to the same reviewed commit. Protect the release environment and tags. Once authorized, push a stable tag such as `v1.0.0` matching the manifest. Check that CI passes and the published GitHub Release contains the ZIP and checksum. Download both and verify again. Investigate a failed draft before retrying. Never overwrite an existing release.

Production Aides installs only verified recommendations from its signed official catalog. Independent GitHub releases and ZIPs are development artifacts. A fork with the same short ID is a separate source and requires its own bindings.

## Official distribution

The Aides project verifies the source repository, tag, checks and final archive before signing its official catalog. Only the currently recommended version appears in the [Marketplace](/marketplace). If a package is withdrawn, publish a corrected higher version and retain the history.
