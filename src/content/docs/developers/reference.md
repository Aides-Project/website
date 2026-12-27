---
title: 'Host reference'
description: 'Define operations, account bindings, datasets and native views.'
---

## Operations and permissions

Use the [connector schema](/schemas/v1/connector.json) for input, output, availability and effects. Select callers from agent, view, widget, automation and script. Declare read, create, update, delete, execute and outbound as needed. A binding selects a connection, allowed operations and specific resources. The host checks each call. See the [permissions reference](/developers/components/permissions.md).

| Adapter    | Boundary                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Host v1    | Choose a fixed action and capability from the [host schema](/schemas/v1/host.json). Each operation requires a matching handler and grant. |
| HTTP       | Fixed HTTPS origin, explicit method, path arguments, query and body. Declare outbound and the actual effect.                              |
| Files      | Read a fixed leaf under a bound directory.                                                                                                |
| Storage    | List, get, summarize or query documents. Commits require the observed revision.                                                           |
| JavaScript | Synchronous main(input, sdk) in a fresh environment with declared reads.                                                                  |
| CLI        | Fixed /bin/pwd or /bin/ls invocation in a host-controlled folder.                                                                         |
| MCP        | A fixed HTTPS origin or approved local program, named tool, schema digest and mapped arguments.                                           |
| Browser    | Host-controlled static navigation or submission. No page scripts or redirect chains.                                                      |

For a View that reads a single field from an account, try the [OAuth v1 example](/developers/oauth) (development preview).

See [Apple and Drive (0.8.1 host contracts)](/developers/sources) and check connectors against [Apple operations](/schemas/v1/apple.json), the [operation matrix](/schemas/v1/apple-matrix.json) and [Google Drive declarations](/schemas/v1/drive.json). Both host and client must support the added capabilities.

## Data and SDK

Use [bounded value shapes](/schemas/v1/shape.json). Give datasets a positive structure version. Each collection record needs a stable ID. Preserve versions, re-read on a revision conflict and use decimal strings for money. Test with the [mock SDK](https://github.com/Aides-Project/components/tree/cf142bb6c7416e5f115cbe1527864da27f04f035/sdk/testing).

Scripts can read through `sdk.operations.read` or `sdk.storage.query`. Return a proposal via `sdk.proposals.create` for a separate host-authorized commit. [SDK types](https://github.com/Aides-Project/components/blob/cf142bb6c7416e5f115cbe1527864da27f04f035/sdk/typescript/index.d.ts) describe supported inputs.

## Native UI and errors

Use [ui.json](/schemas/v1/ui.json) for layouts, data sources and actions. Explicitly bind each instance. Include empty and error states. Reference fields with `$state.name` or `$row.id`. Verify denied access and stale references.

Run CLI commands with `--json`. Exit status 0 means success. For status 1 inspect `code`, `field` and `message`. Pause on an uncertain external delivery and reconcile against the exact target before proceeding. [Review the full contract](https://github.com/Aides-Project/components/tree/cf142bb6c7416e5f115cbe1527864da27f04f035/specifications/v1).

## 0.8 component contract (development preview)

Native presentation 4 requires Aides 0.8.0 or later. Start with the `exercise/` copy from [Your first Skill](/developers/getting-started) in the same shell. Set `AIDES_DESKTOP` to the absolute path of a compatible debug AidesDesktop executable. Close each preview before starting the next.

```sh
node "$AIDES_COMPONENT_CLI" add exercise view overview
node "$AIDES_COMPONENT_CLI" add exercise widget summary
cp examples/locales/zh-Hans.json exercise/locales/
node "$AIDES_COMPONENT_CLI" locales exercise
node "$AIDES_COMPONENT_CLI" preview exercise views/overview.json normal - zh-Hans
node "$AIDES_COMPONENT_CLI" preview exercise widgets/summary.json empty - en
```

The CLI pinned by that template adds English messages and raises the example’s minimum Aides version to 0.8.0. Check the [dictionary](/schemas/v1/locale.json) coverage for both pages. Repeat in both languages with `normal`, `empty`, `error` and `denied`. The dash omits the fixture. Preview renders the page offline without granting access.

Review the [caller matrix](/developers/components/permissions.md). Automatic page sources can only read. Scripts may request declared child reads within their connector and propose changes for host review. Authorize external reads and cloud disclosure separately. Explicitly imported document copies have their own lifetime. Original files require separate access. Bind each reader to named resource slots and check revisions on every page of a query. Authorize scheduled reads and record notifications with their own device, zone and budget.

## Three Widget sizes (development preview)

Use a separate development CLI whose `--help` lists `--size`. Point `AIDES_COMPONENT_CLI` at that CLI and `AIDES_DESKTOP` at a matching isolated debug build. The earlier exercise uses pinned tools. Start in an empty working directory.

```sh
node "$AIDES_COMPONENT_CLI" init widget-demo agenda
node "$AIDES_COMPONENT_CLI" add widget-demo widget summary
```

Keep manifest `schemaVersion` at 1 and set `minAidesVersion` to stable `0.8.6` or later. Both host and client need `widgetPresentation:1` for this display contract. It grants no access. Only Widgets can declare `widgetPresentation`. Use page `presentationVersion` 3 or 4. Check the generated `widget-demo/widgets/summary.json` against this example.

```json
{
  "presentationVersion": 4,
  "title": "@l10n:widget.summary.title",
  "layout": [{ "type": "text", "text": "@l10n:widget.summary.welcome" }],
  "size": "medium",
  "widgetPresentation": {
    "version": 1,
    "variants": {
      "small": { "maxRows": 1 },
      "medium": { "maxRows": 3 },
      "large": { "maxRows": 6 }
    },
    "sample": {
      "rows": [{ "title": "@l10n:widget.summary.title", "value": "@l10n:widget.summary.welcome" }]
    }
  }
}
```

| Size     | Square cells | Maximum rows | Show first                        |
| -------- | ------------ | ------------ | --------------------------------- |
| `small`  | 1 × 1        | 1            | Key value with sign, unit or time |
| `medium` | 2 × 1        | 3            | Comparison or trend               |
| `large`  | 2 × 2        | 6            | Summary and supporting rows       |

Declare all three variants. Each takes just a positive integer `maxRows` up to the limit above. The host chooses positions, spacing and fonts. It uses the saved layout size first, then the existing binding, the recommended `size` and finally `medium`. Older packages can omit the declaration. Keep the original files intact.

In `widget-demo/locales/en.json`, change the generated title to “Design review” and the welcome value to “09:30–10:00”. Add the same keys to `zh-Hans.json` with “设计评审” and “09:30–10:00”. Use 1–6 synthetic rows with `title`, `value` and optional `detail`. Each field takes a parameter-free `@l10n:` key. Keep each translation within 256 UTF-8 bytes of plain text and the compact `sample` within 4,096 bytes.

```sh
node "$AIDES_COMPONENT_CLI" validate widget-demo
node "$AIDES_COMPONENT_CLI" locales widget-demo
node "$AIDES_COMPONENT_CLI" preview widget-demo widgets/summary.json normal - en --size small
node "$AIDES_COMPONENT_CLI" preview widget-demo widgets/summary.json denied - zh-Hans --size large
```

Repeat in both languages at each size with `normal`, `empty`, `error` and `denied`. Close each preview before opening the next. The gallery uses the same native layout with static examples. Exclude real records, caches, file references, URLs, scripts and actions. Never use sample values in place of an unavailable live reading. Choosing a template from another Area transfers no data or permission.

## Host operations (development preview)

Keep `schemaVersion` at 1 and set `minAidesVersion` to 0.8.0 or later. The connector schema applies [`host.json`](/schemas/v1/host.json) to operations that use the `host` adapter. Both the client and server must advertise matching `hostCapabilities` for every entry in the installation’s `hostRequirements`. If either side lacks a capability, request an upgrade and keep the selected device.

Use the [host v1 table](/developers/components/permissions.md) to match each action’s exact effects, authorized callers and resource or connection scope. A host operation cannot be a script child. Only an explicit View action can request model generation. Background refresh requires a separate grant. Use host-issued references bound to the device, item and version. Never substitute file contents or a path for a reference.

For example, give a Widget its own operation to read a summary of a repository the user has selected. Put this object in the operation’s `execution` field.

```json
{
  "adapter": "host",
  "version": 1,
  "capability": "command",
  "profile": { "id": "git" },
  "action": "summary"
}
```

1. Declare a directory resource, name it in the operation’s `resources`, and set `availability` to `["widget"]` and `effects` to `["read"]`. Declare object input and output. The summary returns the repository alias, branch and change count.
2. Require that connector in the Widget entry and select the operation in `dataSources`. The profile selects a fixed host configuration. Keep commands, paths and credentials out of the descriptor. Bind the Widget to a disposable repository in an isolated workspace.
3. Run `node .aides-tools/cli/index.mts inspect component` from the [template checkout](/developers/getting-started). Check `hostOperations`, validate the package and test the Widget. Revoke directory access and confirm the next read fails.

A Widget can only request the Git summary. Stage and commit require separate reviewed operations. A file transform also needs a separate save operation. Stop on revocation. If delivery is uncertain, check the receipt against the selected destination before retrying.

For a View with an `items` array, show a top-level status field in a separate text control so it remains visible with zero rows. Use distinct names for status and row fields. Only row fields belong in record references.
