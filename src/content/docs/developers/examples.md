---
title: 'Examples'
description: 'Run a local Skill, exercise mock handlers and inspect working components.'
---

## Writing and Observations

Clone [components](https://github.com/Aides-Project/components) and run these commands in its root with Node.js 24.12 or later.

```sh
node cli/index.mts validate examples/writing
node cli/index.mts inspect examples/observations
node cli/index.mts test examples/observations docs/cases.json
node --test cli/test/sdk.test.mts
```

[Writing](https://github.com/Aides-Project/components/tree/main/examples/writing) contains a single Skill. [Observations](https://github.com/Aides-Project/components/tree/main/examples/observations) combines a dataset, synthetic HTTP and a script. Contract tests use fixed data. Do not run untrusted scripts in Node.

Set `AIDES_DESKTOP` to the absolute path of a locally built AidesDesktop debug executable. Preview a native page in an isolated session.

```sh
node cli/index.mts preview examples/observations views/history.json normal docs/preview.json
```

Close the preview and repeat with empty, error and denied in place of normal. If preview fails, verify the executable and paths.

## Library and Finance

Use the checkout and package commands in each repository’s README. Import the verified ZIP in an isolated workspace.

- [Library](https://github.com/Aides-Project/comp-library) connects a document collection to a search view. Import a synthetic text file and find a distinctive phrase. Verify the source location.
- [Finance](https://github.com/Aides-Project/comp-finance) previews CSV rows before approval. Use the sample from the README. Import twice and check the duplicate count before saving anything else.
