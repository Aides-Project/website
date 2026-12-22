---
title: 'Your first Skill'
description: 'Create a plain-language editing Skill, run its tests and inspect the final ZIP.'
---

Install Git and Node.js 24.12 or later. For the final preview use an isolated Aides workspace that supports Component v1. The exercise uses the Writing template and a synthetic paragraph.

## Start from the template

Choose **Use this template** on [template-comp-repo](https://github.com/Aides-Project/template-comp-repo) and clone your repository. To practice locally without creating a repository, use a fresh directory and run the following instead.

```sh
git clone https://github.com/Aides-Project/template-comp-repo.git writing-demo
cd writing-demo
```

Run these commands from the repository root. The checkout follows the revision pinned in the template’s validation workflow.

```sh
git clone https://github.com/Aides-Project/components.git .aides-tools
git -C .aides-tools checkout --detach "$(awk -F@ '/uses: Aides-Project/{print $2}' .github/workflows/check.yml)"
```

## Make the Skill your own

Read `AGENTS.md` and `component/component.json`. Keep the example ID while running its tests. In `component/skills/example/SKILL.md`, add a line asking the model to flag unexplained abbreviations. Preserve the existing front matter, request for missing input and rule protecting names and numbers. You can ask a coding agent to make just this edit and run the checks below.

```sh
node .aides-tools/cli/index.mts inspect
node .aides-tools/cli/index.mts validate
node .aides-tools/cli/index.mts test
node --test test/*.test.mjs
node .aides-tools/cli/index.mts package
node .aides-tools/cli/index.mts verify dist/writing-1.0.0.zip dist/writing-1.0.0.zip.sha256
```

Expect a single Skill and a verified archive. If a reference fails, check its path relative to `component/` and its case. Inspect failures before changing a test.

## Preview and check

In a disposable debug host, import the verified ZIP, enable **Edit prose** in one Area, choose it under **Skills and references**, select a model and supply the input in `test/fixtures/edit.json`. Include one abbreviation. Compare the names, numbers and abbreviation note with your input. Model output can vary. For a public project, replace the ID, sample, tests and documentation before [publishing](/developers/publishing).

## Isolated checks (development preview)

Use a debug build supporting the 0.8 component contract. Set `AIDES_DEBUG_SERVER` to the absolute AidesServer executable path with AidesComponentRunner beside it. The following command verifies the digest, starts a temporary workspace, installs and binds the Skill, then uninstalls and cleans up. Production Aides accepts only its signed official catalog.

```sh
node .aides-tools/cli/isolated.mts dist/writing-1.0.0.zip
```
