---
title: 'Examples'
description: 'Run a local Skill, exercise mock handlers and inspect working components.'
---

## Writing and Observations

Use Node.js 24.12 or later. From the [template checkout](/developers/getting-started), change into `.aides-tools/` to use the pinned [components](https://github.com/Aides-Project/components) examples.

```sh
node cli/index.mts validate examples/writing
node cli/index.mts inspect examples/observations
node cli/index.mts test examples/observations docs/cases.json
node --test cli/test/sdk.test.mts
```

[Writing](https://github.com/Aides-Project/components/tree/f1d1bbafa0307138d68067121f5e02eb0ff8376d/examples/writing) contains a single Skill. [Observations](https://github.com/Aides-Project/components/tree/f1d1bbafa0307138d68067121f5e02eb0ff8376d/examples/observations) combines a dataset, synthetic HTTP and a script. Contract tests use fixed data. Do not run untrusted scripts in Node.

Set `AIDES_DESKTOP` to the absolute path of a locally built AidesDesktop debug executable. Preview a native page in an isolated session.

```sh
node cli/index.mts preview examples/observations views/history.json normal docs/preview.json
```

Close the preview and repeat with empty, error and denied in place of normal. If preview fails, verify the executable and paths.

## Read a local dataset

Set `AIDES_DEBUG_SERVER` as in [Your first Skill](/developers/getting-started). In the same tools directory, package Observations and request only the local history operation.

```sh
node cli/index.mts package examples/observations
printf '%s\n' '{"connector":"station","kind":"view","page":"history","operation":"history","input":{"limit":20}}' > dist/history.json
node cli/isolated.mts dist/observations-1.0.1.zip dist/history.json
```

Check for `"read":"history"`, `"retained":true` and `"uninstalled":true`. The helper checks that the dataset survives removal before deleting the temporary workspace. To rehearse an upgrade, pass the previous verified ZIP as the third argument to `isolated.mts`. Keep both checksum files beside their ZIPs.

## Check a host v1 operation

Use the [template revision](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039) and its pinned CLI as in [the setup guide](/developers/getting-started). The host example requires Aides 0.8.0 or later for installation. Run these checks offline at the template root.

```sh
node "$AIDES_COMPONENT_CLI" inspect examples/host/component
node "$AIDES_COMPONENT_CLI" test examples/host/component examples/host/contracts.json
node "$AIDES_COMPONENT_CLI" package examples/host/component dist/host
node "$AIDES_COMPONENT_CLI" verify dist/host/*.zip dist/host/*.sha256
```

Expect one `file.read` operation under `hostOperations` and 12 cases. A View or local Agent can request metadata, including a digest. The example uses a synthetic handle and transfers no file contents. For a live check, authorize a list operation separately and use its handle with the same caller, binding and device. [Review permissions](/developers/reference), revoke access and verify that a new request fails.

## Library and Finance

Use the checkout and package commands in each repository’s README. Test the ZIP only in an isolated debug host.

- [Library](https://github.com/Aides-Project/comp-library) connects a document collection to a search view. Import a synthetic text file and find a distinctive phrase. Verify the source location.
- [Finance](https://github.com/Aides-Project/comp-finance) previews CSV rows before approval. Use the sample from the README. Import twice and check the duplicate count before saving anything else.
