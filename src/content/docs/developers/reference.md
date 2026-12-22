---
title: 'Host reference'
description: 'Define operations, account bindings, datasets and native views.'
---

## Operations and permissions

Use the [connector schema](/schemas/v1/connector.json) for input, output, availability and effects. Select callers from agent, view, widget, automation and script. Declare read, create, update, delete, execute and outbound as needed. A binding selects a connection, allowed operations and specific resources. The host checks each call. See the [permissions reference](/developers/components/permissions.md).

| Adapter    | Boundary                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------ |
| HTTP       | Fixed HTTPS origin, explicit method, path arguments, query and body. Declare outbound and the actual effect. |
| Files      | Read a fixed leaf under a bound directory.                                                                   |
| Storage    | List, get, summarize or query documents. Commits require the observed revision.                              |
| JavaScript | Synchronous main(input, sdk) in a fresh environment with declared reads.                                     |
| CLI        | Fixed /bin/pwd or /bin/ls invocation in a host-controlled folder.                                            |
| MCP        | A fixed HTTPS origin or approved local program, named tool, schema digest and mapped arguments.              |
| Browser    | Host-controlled static navigation or submission. No page scripts or redirect chains.                         |

## Data and SDK

Use [bounded value shapes](/schemas/v1/shape.json). Give datasets a positive structure version. Each collection record needs a stable ID. Preserve versions, re-read on a revision conflict and use decimal strings for money. Test with the [mock SDK](https://github.com/Aides-Project/components/tree/main/sdk/testing).

Scripts can read through `sdk.operations.read` or `sdk.storage.query`. Return a proposal via `sdk.proposals.create` for a separate host-authorized commit. [SDK types](https://github.com/Aides-Project/components/blob/main/sdk/typescript/index.d.ts) describe supported inputs.

## Native UI and errors

Use [ui.json](/schemas/v1/ui.json) for layouts, data sources and actions. Explicitly bind each instance. Include empty and error states. Reference fields with `$state.name` or `$row.id`. Verify denied access and stale references.

Run CLI commands with `--json`. Exit status 0 means success. For status 1 inspect `code`, `field` and `message`. Pause on an uncertain external delivery and reconcile against the exact target before proceeding. [Review the full contract](https://github.com/Aides-Project/components/tree/main/specifications/v1).

## 0.8 component contract (development preview)

Keep manifest v1. Native presentation 4 requires a minimum host of 0.8.0. Use the [locale schema](/schemas/v1/locale.json) with complete English messages in `locales/en.json` and Simplified Chinese in `locales/zh-Hans.json`. Missing keys fall back to English. Preview normal, empty, error and denied states.

Review the [caller matrix](/developers/components/permissions.md). Automatic page sources can only read. Scripts may request declared child reads within their connector and propose changes for host review. Authorize external reads and cloud disclosure separately. Explicitly imported document copies have their own lifetime. Original files require separate access. Bind each reader to named resource slots and check revisions on every page of a query. Authorize scheduled reads and record notifications with their own device, zone and budget.
