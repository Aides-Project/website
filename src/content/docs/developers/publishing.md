---
title: 'Publish a component'
description: 'Test an archive, publish an independent release or prepare an official catalog update.'
---

## Check the release

Follow [Your first Skill](/developers/getting-started) to check out the pinned CLI. Read the changelog and check the manifest version, license, minimum Aides version and new permissions. Run the tests, package the directory and verify the ZIP against its SHA-256 sidecar.

Pin the shared workflows in `.github/workflows/check.yml` and `release.yml` to the same reviewed full commit. Include at least one project test such as `test/component.test.mjs`. The workflow also runs each `test/fixtures/contracts*.json` file against the package. Include accepted and denied callers.

Install that same ZIP in an isolated debug workspace. Test approval, revocation, uninstall and reinstall. For a structure change, migrate a copy of the dataset, verify record IDs and revisions and test interruption, conflict and rollback. Keep the original until verification succeeds.

## Community releases

Outside the Aides-Project organization, the template uses the independent GitHub release workflow. Protect the release environment and tags. Once authorized, push a stable tag such as `v1.0.0` matching the manifest. Check that CI passes and the published GitHub Release contains the ZIP and checksum. Download both and verify again. Investigate a failed draft before retrying. Never overwrite an existing release.

Production Aides installs only verified recommendations from its signed official catalog. Independent GitHub releases and ZIPs are development artifacts. A fork with the same short ID is a separate source and requires its own bindings.

## Official distribution

1. For an official package, use the template in an `Aides-Project/comp-<id>` repository. Confirm that the registered component ID, category and numeric repository identity match the project. Registration alone does not publish a package.
2. Check that the push to protected `main` passed the approved shared workflow. After release approval, tag that commit with the stable manifest version prefixed by `v`. The organization’s tag workflow runs read-only checks. It creates no GitHub Release.
3. The central publisher verifies the repository, commit history, tag, tests and tracked files. It builds a canonical ZIP from `component/` and signs the catalog. Check the selected channel’s recommendation against the tested version and SHA-256 digest. If a version is withdrawn, retain its history and ship the fix under a higher version.

## Check both catalog channels

- [Catalog v1](https://github.com/Aides-Project/components/blob/1e0dbc31301348e69835eaa5a08df7d876e994f8/specifications/registry/v1/README.md) serves earlier hosts such as Aides 0.7.4. A package must require less than 0.8.0 and omit the `host` adapter. If its newest tag requires 0.8.0, the publisher rechecks the previous compatible signed recommendation. With no previous recommendation, the component stays off v1.
- [Catalog v2](https://github.com/Aides-Project/components/blob/1e0dbc31301348e69835eaa5a08df7d876e994f8/specifications/registry/v2/README.md) supports host v1 operations and can also list older packages. A version common to both channels must have identical ZIP bytes and SHA-256. Each channel has its own signature, cache and revision history. A v2 server cannot switch to v1 during an outage.

The [Marketplace](/marketplace) can show details before a compatible app is available. The workspace App Server checks the current signed recommendation again before installing, updating or repairing. If verification fails, keep the existing installation and retry when the correct channel is available. A cached listing cannot authorize delivery.
