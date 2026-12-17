# Permissions and operations

## Operations

Provide input, output, effects and availability. Choose only necessary callers from agent, view, widget, automation and script. Effects are read, create, update, delete, execute and outbound. All operation IDs and script references stay in this connector. The host can deny any call. A local query must never silently turn into a remote one. An uncertain delivery is unresolved until the host verifies it. Never resubmit it under another operation ID.

| execution.adapter | Required behavior |
| --- | --- |
| http | Supply method and an HTTPS url with a fixed origin. A single path segment such as {repo} reads the bound value first, then the named input. query and body are arrays of field names. Specify outbound plus the actual effect. GET is read-only. Use select and resultKey for result mapping. |
| storage | Choose list, summary, get, commit, delete or documents via action. Use collection except for documents. summary also needs field. Provide a revision and records for commit. delete uses id, version and revision. list accepts bounded pagination, filters and sort. |
| files | Use action read with a fixed leaf name. The host resolves the authorized directory and returns text and digest. |
| javascript | Supply a connector/scripts/ source path and a reads list of non-script operations enabled for the script caller. Implement synchronous main(input, sdk) returning a JSON value. |
| cli | Declare program and a fixed arguments array. Supported options are /bin/pwd with optional -P or /bin/ls with -1. Require read and execute. The host controls the directory, environment, isolation and time limit. |
| mcp | Specify a fixed HTTPS url or one approved local program leaf name under a bound directory with execute permission, a tool and its schemaDigest. Only explicitly mapped arguments may be sent. Changes in discovery cannot increase privileges. |
| browser | Supply a fixed-origin HTTPS url and navigate or submit action. Navigate requires read and outbound. Submit requires create or update plus outbound, and uses explicitly selected body fields. Sessions belong to the host. Never rely on client JavaScript or redirects. |

The host grants each script invocation a new restricted environment. Use sdk.operations.read or sdk.storage.query for a declared read. The host checks every page and call against the remaining budget. Return sdk.proposals.create(collection, records, revision) for an uncommitted proposal. Only a host-authorized operation can commit it. Use config, resources and context only for their designated purpose. Keep logs free of user data. [The sample script](https://github.com/Aides-Project/components/blob/85825e0a2c09f1f55bbec3be90db24d296250c60/examples/observations/connector/scripts/compare.js) uses two typed reads.

## Native presentation and scheduling

[Page and widget schemas](https://github.com/Aides-Project/components/blob/85825e0a2c09f1f55bbec3be90db24d296250c60/schemas/v1/ui.json) use the same native controls. Include a title and nonempty layout. A control's source selects a dataSources item. A control's action selects an actions item. Both reference the operation ID and optional input map. A value such as $state.name references current form state. $row.id selects a row field. Use $data.rows.revision for a known source revision and $result.records for a prior action's reviewed result. Declare emptyState and errorState. Do not embed scripts, HTML or remote images. Each page instance needs explicit binding. Selecting a record does not automatically attach it to a Chat.

Events and automation declarations name possible triggers and operations. They cannot schedule work or pay for model usage by themselves. Users must confirm a host rule specifying the binding, time zone, event or schedule, allowed arguments, budget and destination. Background work cannot reuse a Chat approval. Revocation applies to future attempts. Persisted receipts and stable trigger IDs allow the host to detect redelivery.


[Component Schema v1](https://github.com/Aides-Project/components/blob/85825e0a2c09f1f55bbec3be90db24d296250c60/specifications/v1/README.md) · [MIT license](https://github.com/Aides-Project/components/blob/85825e0a2c09f1f55bbec3be90db24d296250c60/LICENSE)
