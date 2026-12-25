---
title: 'Publish a component'
description: 'Test an archive, publish an independent release or prepare an official catalog update.'
---

## Check the release

Prepare your project using the last section of [Your first Skill](/developers/getting-started). Check all four shared workflow references in the updated template. Under `.github/workflows/`, `check.yml` and `showcase.yml` each have one and `release.yml` has two. Pin all four together to the same reviewed, public [components](https://github.com/Aides-Project/components) commit using its full hash. Confirm that it supplies `check.yml`, `release.yml` and `showcase-component.yml`. For older projects, keep the pinned package checks. If the CLI lacks `publication`, use a separate reviewed checkout for [documentation checks](https://github.com/Aides-Project/components/blob/7f572f9af62db0b28d5b83626b24f58c70e2714a/docs/publication.md).

## Write for users

Set **About → Description** on GitHub to one English sentence explaining what people can do and with what. Mention any pending availability. With read access through the GitHub CLI, run this from the project root using your actual repository. Confirm the numeric owner and repository IDs. Preserve existing human wording. If the description is blank, fill it in and read it back.

```sh
node "$AIDES_COMPONENT_CLI" publication about OWNER/comp-minute-notes --json
```

Write `README.md` in English at the repository root. Use each of these level-two headings once, in order.

- **Overview, Features** describe the audience, results and limits.
- **Getting started, Examples** show the shortest path to a result in Aides and a concrete example.
- **Requirements, Permissions** explain device, account and service requirements and the purpose of each grant. Say when none are needed.
- **Development, Contributing, License** stay on GitHub for contributors. Marketplace reads the first six sections.

Collect changes in the optional `## Unreleased` section of the root `CHANGELOG.md`. Before tagging, move them into one `## X.Y.Z` section matching the manifest, newest version first. Choose level-three headings from Added, Improved, Fixed, Changed, Removed, Security and Upgrade. Explain visible changes, migrations, permissions and required steps. The signed catalog supplies the minimum Aides version. Omit dates, downloads and installation buttons.

An optional `README.zh-Hans.md` uses stable section IDs such as `## 使用入门 {#getting-started}`. In `CHANGELOG.zh-Hans.md`, keep the same version headings. Missing sections or versions fall back to English. Limit each file to 256 KiB. Use plain Markdown with HTTPS or repository-relative links. Relative links and images resolve at the same commit. Avoid HTML, scripts and MDX. Keep these documents outside `component/`.

## Check version and archive

Run the first command at the project root during development. When the notes are ready, read the unprefixed manifest version and run the stricter release check.

```sh
node "$AIDES_COMPONENT_CLI" publication check
version=$(node -p "require('./component/component.json').version")
node "$AIDES_COMPONENT_CLI" publication check --version "$version" --json
```

The shared workflow reports documentation issues during development. A stable tag must match the manifest and the first numbered section, which must contain release notes. Review the license, minimum Aides version and new permissions. Include at least one project test such as `test/component.test.mjs`. The workflow also runs each `test/fixtures/contracts*.json` file against the package. Include accepted and denied callers.

Run the tests, package the directory and verify the ZIP against its SHA-256 sidecar. Install that same ZIP in an isolated debug workspace. Test approval, revocation, uninstall and reinstall. For a structure change, migrate a copy of the dataset, verify record IDs and revisions and test interruption, conflict and rollback. Keep the original until verification succeeds.

## Community releases

Outside the Aides-Project organization, the template uses the independent GitHub release workflow. Protect the release environment and tags. Once authorized, push a stable tag such as `v1.0.0` matching the manifest. Check that CI passes and the published GitHub Release contains the ZIP and checksum. Download both and verify again. Investigate a failed draft before retrying. Never overwrite an existing release.

Production Aides installs only verified recommendations from its signed official catalog. Independent GitHub releases and ZIPs are development artifacts. A fork with the same short ID is a separate source and requires its own bindings.

## Official distribution

1. Use a public, original `Aides-Project/comp-<id>` repository. Check the [discovery report](https://github.com/Aides-Project/components/blob/7f572f9af62db0b28d5b83626b24f58c70e2714a/registry/discovery.md) for the short manifest ID, numeric identities and description. Propose a category for first registration. Candidates and pending projects stay off Marketplace.
2. Protect `main` and `v*` tags and review bypass rights. Check that the push to main passed the approved shared workflow. Once authorized, tag that commit with the matching stable `vX.Y.Z`. The official tag workflow runs read-only checks.
3. For a first listing, the reviewer runs `node registry/review.mts ID` in the tools repository using the short ID. Verify the tag, full commit, CI, documents and final ZIP before moving the approved registration from `registry/pending/` to `registry/entries/`.
4. The central publisher builds the canonical ZIP from `component/` at the verified commit and signs the catalog. Read back the public catalog pointer and corresponding signed snapshot. Check the recommendation and package digest.

## Check the public record

Choose one [automated release workflow](https://github.com/Aides-Project/components/blob/7f572f9af62db0b28d5b83626b24f58c70e2714a/registry/showcase.md) per repository. With the template’s `showcase.yml`, restrict the `component-showcase` environment to protected `main` and stagger scheduled checks as described in the template. Preview manually with `apply=false` and review the report. Only after public catalog verification can the separate job automatically create a GitHub Release on the existing tag for subscribers. Check the tag, commit, Latest and empty uploaded asset list. GitHub’s source archives cannot be installed in production.

Marketplace and the GitHub Release read the same changelog section at that version’s commit. Marketplace can show changes before a Release link exists. Check `#changelog` and `#vX.Y.Z` on both `/marketplace/<id>` and `/zh/marketplace/<id>`. About can refresh independently. README edits on a development branch take effect with the next normal release.

For a missing record, read GitHub again before retrying only the display job. Preserve manual text and drafts. Never move a tag, overwrite a package or issue a new version just to refresh documentation. Skip paused and withdrawn versions during backfill. Preserve withdrawal history and ship a fix under a higher version.

## Check both catalog channels

- [Catalog v1](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/registry/v1/README.md) serves earlier hosts such as Aides 0.7.4. A package must require less than 0.8.0 and omit the `host` adapter. If its newest tag requires 0.8.0, the publisher rechecks the previous compatible signed recommendation. With no previous recommendation, the component stays off v1.
- [Catalog v2](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/registry/v2/README.md) supports host v1 operations and can also list older packages. A version common to both channels must have identical ZIP bytes and SHA-256. Each channel has its own signature, cache and revision history. A v2 server cannot switch to v1 during an outage.

The [Marketplace](/marketplace) can show details before a compatible app is available. The workspace App Server checks the current signed recommendation again before installing, updating or repairing. If verification fails, keep the existing installation and retry when the correct channel is available. A cached listing cannot authorize delivery.
