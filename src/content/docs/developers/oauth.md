---
title: 'OAuth service profiles'
description: 'Check a View-only OAuth v1 read offline and test a scoped grant in an isolated workspace.'
---

**Development preview.** The example reads a single title from a simulated service. Aides 0.8.0 is the minimum for the [host v1 format](/developers/reference). It does not guarantee OAuth v1 support. For a live read, both the client and workspace host must support the protocol and the service must have an active, trusted profile. If support is missing, stop and check compatibility. Never substitute a pasted token or a generic HTTP request.

## Declare one read

Use a dedicated connector. In the [optional template example](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039/examples/oauth), the manifest entry and connection both use the service ID `demo`. The connection declares the approved API origin. Set the `items` operation’s `execution` field as follows.

```json
{
  "adapter": "host",
  "version": 1,
  "capability": "service",
  "action": "read",
  "profile": { "id": "oauth.demo" }
}
```

- Use `oauth.<id>` to reference the reviewed profile. Declare one resource with ID `service` and type `resource`. Set `resources` to `["service"]`, `effects` to `["read", "outbound"]` and `availability` to `["view"]`.
- Require `connector:demo` on the View. Send only `{}` when the user chooses **Read title**. The closed output object requires exactly one string, `title`. The profile fixes the HTTPS GET path, scope and allowed response fields. The View cannot supply headers or select another path.
- Keep source strings in `locales/en.json`. Check Simplified Chinese and English fallback. Opening the View or switching languages should send no request.

## Check the example offline

Use Node.js 24.12 or later. In a fresh directory, check out the [template revision](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039) linked here. From its root, follow the [tools setup](/developers/getting-started) to populate `.aides-tools/` at the revision pinned by that template. Run these checks from the same root.

```sh
cli=.aides-tools/cli/index.mts
demo=examples/oauth/component
fixtures=.aides-tools/conformance/oauth
node "$cli" validate "$demo"
node "$cli" test "$demo" examples/oauth/contracts.json
node "$cli" oauth "$fixtures/payload.json" "$demo" "$fixtures/source.json"
node "$cli" package "$demo" dist/oauth
zip=dist/oauth/demo-1.0.0.zip
node "$cli" verify "$zip" "$zip.sha256"
node "$cli" oauth "$fixtures/payload.json" "$zip" "$fixtures/source.json"
```

Expect ten contract cases and `"matches": ["demo"]` for both the directory and ZIP. The `oauth` command checks structure and source agreement offline. It cannot verify a signature, register a provider or grant access. On a mismatch, compare the IDs, origin and declared fields against the independently supplied source record and profile. To omit the demo, remove `examples/oauth/` and `test/oauth.test.mjs` together.

## Check trusted delivery

Keep the profile and source record outside the ZIP. The host checks the signed official installation against a separately signed OAuth snapshot, including its validity period and revision history. It checks the component, repository and owner identities, connector and operation. A v1 host accepts only active profiles with `minimumCapability` set to `1`. A fork, local import or matching domain cannot inherit access. The website cannot register a service.

Review the [OAuth v1 contract](https://github.com/Aides-Project/components/blob/1e0dbc31301348e69835eaa5a08df7d876e994f8/specifications/oauth/v1/README.md) before adapting the example. Use a registered public desktop client with S256 PKCE, a loopback callback, a verified issuer and account identity, one minimal read scope, rotating refresh tokens and revocation. Services requiring a shared secret or custom validation need a separate integration. Keep unregistered services unavailable.

## Test a workspace grant

Use a disposable workspace, a simulated provider and the [isolated signed mirror](https://github.com/Aides-Project/components/blob/1e0dbc31301348e69835eaa5a08df7d876e994f8/registry/README.md#exercise-the-oauth-mirror-offline) with your verified ZIP. The demo has no live registration.

1. Install from the test catalog. Start sign-in on a paired Mac. Complete sign-in in that Mac’s browser. Only the initiating Mac may return the callback. The workspace host exchanges the code and keeps the credentials. Keep callback links and tokens out of components, logs and model inputs.
2. Select a test account for this installation in one Area. Bind `service` to `demo`. Try **Read title** before granting the read, grant it and try again. Only the second attempt should show a title. Check that another Area without a grant still cannot read.
3. From another authorized device in the same workspace, revoke the Area binding. Confirm the next read fails. Disconnecting one service affects all bindings of that connection. Disconnecting an entire account affects all its connections. Removing a device ends its pending sign-ins and leaves completed workspace connections available to other authorized devices.

If the snapshot expires or the profile is withdrawn, stop reads. Check for a newer trusted revision. A changed destination or scope requires fresh authorization. A display name change alone should preserve access.
