---
title: 'Apple and Drive (0.8.1)'
description: 'Test an offline Apple lookup and review host permissions, attribution and Drive service requirements.'
---

**0.8.1 host contracts.** Aides 0.8.0 supports the base [host v1 contract](/developers/reference). These examples target the [0.8.1 release](/changelog/0.8.1) and compatible packages. Its public build lacks Google Drive sign-in, Apple Weather and Apple Music access. A template, signed package or successful test alone cannot enable a service. Check actual releases and the [official catalog](/marketplace) separately.

## Test a View offline

Use Node.js 24.12 or later. Start with a fresh checkout of [this template revision](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039). Run the [tools setup](/developers/getting-started) at its root to set `AIDES_COMPONENT_CLI` to the template’s pinned CLI. The [lookup example](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039/examples/apple) needs no account or system permission.

```sh
demo=examples/apple/component
node "$AIDES_COMPONENT_CLI" inspect "$demo"
node "$AIDES_COMPONENT_CLI" validate "$demo"
node "$AIDES_COMPONENT_CLI" locales "$demo"
node "$AIDES_COMPONENT_CLI" test "$demo" examples/apple/contracts.json
node "$AIDES_COMPONENT_CLI" package "$demo" dist/apple
zip=dist/apple/lookup-example-1.0.1.zip
node "$AIDES_COMPONENT_CLI" verify "$zip" "$zip.sha256"
node --test test/apple.test.mjs
```

Expect `hostRequirements` of `{"apple":1}`, one View-only read, 20 cases and complete English and Simplified Chinese strings. The View sends `text` only when a user clicks **Look up**. To select a term inside the text, the adapter also accepts a zero-based UTF-16 `offset`. Check all five result fields, `source`, `term`, `found`, `definition` and `truncated`. Treat a missing match as an empty definition. Keep system definitions local and out of storage. Remove `examples/apple/` and `test/apple.test.mjs` together when unused.

## Declare a device operation

Keep manifest `schemaVersion` and execution `version` at 1. Set `minAidesVersion` to at least `0.8.1`. Require matching client and server capabilities. Preserve the last compatible signed version on older installations. Never edit signed archives or switch catalog channels to force an update.

1. Declare a resource `{"id":"apple","type":"resource"}`. Use one Apple profile per connector. Choose the profile and operation together from the [route table](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/v1/apple-routes.json). For `lookup`, declare `resources: ["apple"]`, `effects: ["read"]` and `availability: ["view"]`. Omit `connection` and `verification`. Use this `execution` object.

   ```json
   {
     "adapter": "host",
     "capability": "apple",
     "version": 1,
     "profile": { "id": "apple.dictionary" },
     "action": "read"
   }
   ```

2. Match every declared effect exactly. Restrict callers to an allowed subset. Apple operations exclude scripts and automations. A selected shortcut requires an explicit View action with `execute` and `outbound`. Keep commands, event descriptors, device IDs and paths out of package inputs. The host owns the [device and resource selection](/docs/sources).
3. In an isolated workspace with synthetic data, test a denied action, a narrow grant and a revoked grant. Opening a page or switching languages must leave the term unsent. Stop if the target is locked, offline or has lost permission. Recheck the actual device, binding, version and destination before a write and verify its result. Reconcile uncertain delivery before trying again.

Use the [SDK examples](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/docs/development.md#exercise-native-controls-offline) to check native controls offline. A map needs `apple:1`. A plot needs `plotView:1`. Supply bounded data and a table alternative. Offline previews cannot grant location access.

## Check Apple services and attribution

Test system access in the signed desktop app on the selected Mac. Check localized usage descriptions, entitlements, installed applications, service eligibility and the user’s decision. A Terminal grant does not transfer. Keep a service disabled when its prerequisites are missing.

- **[WeatherKit](https://developer.apple.com/weatherkit/).** Check [distribution eligibility](https://developer.apple.com/help/account/reference/supported-capabilities-macos/), App ID, provisioning profile, region and quota. Developer ID alone cannot establish eligibility. Use a dedicated `apple.weather` connector with `forecast`, `read` and `outbound`. Only a View or Widget may render the native panel. Keep the Apple Weather mark and legal link visible. Preserve the full issuing agency, original alert text and linked details. Hide stale or unattributed data. Never send these forecasts to models or store them in a component.
- **[MapKit](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/).** Display Apple results on the corresponding Apple map. Preserve legal links and marks. No independent export, bulk collection or persistent map cache. Request location only for an explicit current-location action.
- **[MusicKit](https://developer.apple.com/help/account/services/musickit/).** Verify the App ID service, authorization, subscription and library availability separately. Limit the feature to metadata, navigation and playlist management. Never retrieve audio or start playback.

## Separate service grants

An identity can help select an account. Each installation, service and purpose still needs a separate connection and grant. Bind a single connection and selected root per use in an Area. Recheck the verified subject on sign-in and renewal. A matching email is insufficient. Pausing, revocation or a changed root must block stale reads, approvals and background tasks.

Use the [dedicated Drive declarations](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/v1/README.md#google-drive-services) for Google Drive. Generic [OAuth profiles](/developers/oauth) and sync folders cannot replace these routes. Negotiate `service:1` and `driveView:1`, plus `file:1` for local transfer. The paged OneDrive View also requires `driveView:1`. Older OneDrive declarations keep their original requirements.

- **Manual View.** Use `googledrive` for explicitly authorized items. Check the selected root, revision and export format. A file selection alone cannot authorize uploads. Verify the destination after creating a copy.
- **Agent.** Use `googledriveagent` for `find`, `details` and separately approved `extract` through the [Drive MCP server](https://developers.google.com/workspace/drive/api/guides/configure-mcp-server). Check [file eligibility](https://developers.google.com/workspace/drive/api/guides/drive-mcp-server-file-eligibility) and server confirmation. Restrict excerpts to a private task with a local MLX model on the host. No training, shared cache, retrieval index, ordinary conversation history or cloud fallback.

Require separate approved Google projects, clients and grants with `openid` and `drive.file`. The Agent needs an AI client, Drive API and Drive MCP API. Review administrator policy, distribution, region, quotas and [retention terms](https://workspace.google.com/terms/ai-tools/). Keep technical information only for the task and at most 30 days from first receipt. Clear covered data and derivatives on disconnection or revocation. Leave unapproved routes unavailable.

## Localize WebDAV results

Link the native View or Widget to a `webdav` service connector. Include the matching caller (`view` or `widget`) in the operation’s `availability`. For example, add `ui.kind.folder` and `ui.status.offline` to `component/locales/en.json` before translating them. Use only [supported labels](/developers/components/permissions.md) without arguments. A missing label leaves the original value visible. Keep filenames, identifiers and submitted values unchanged.

The template above pins an earlier CLI. To check WebDAV labels separately, use the [reviewed tools revision](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/cli/test/drive-locales.test.mts). Run `node --test cli/test/drive-locales.test.mts` from that checkout. The WebDAV test checks caller restrictions and rejects placeholders.
