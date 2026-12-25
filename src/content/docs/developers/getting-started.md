---
title: 'Your first Skill'
description: 'Create a plain-language editing Skill, run its tests and inspect the final ZIP.'
---

Install Git and Node.js 24.12 or later. You can build and verify the Writing Skill offline after checking out the template and tools. The last step needs a separate debug build of Aides.

## Start from the template

In a fresh directory, check out this reviewed example from [template-comp-repo](https://github.com/Aides-Project/template-comp-repo). This exercise uses an earlier workflow for reproducible tests. Use the updated template with publication checks for a new project.

```sh
git clone https://github.com/Aides-Project/template-comp-repo.git writing-demo
cd writing-demo
git checkout --detach 571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039
```

Run these commands from the repository root. The checkout follows the revision pinned in the template’s validation workflow.

```sh
git clone https://github.com/Aides-Project/components.git .aides-tools
git -C .aides-tools checkout --detach "$(awk -F@ '/uses: Aides-Project/{print $2}' .github/workflows/check.yml)"
export AIDES_COMPONENT_CLI="$PWD/.aides-tools/cli/index.mts"
```

Read `AGENTS.md` and `component/component.json`. Run the tests before editing. One test compares the exact bytes of the starter archive. Keep the exported variable set so the template also tests native pages and host operations.

```sh
node "$AIDES_COMPONENT_CLI" inspect
node "$AIDES_COMPONENT_CLI" locales
node "$AIDES_COMPONENT_CLI" validate
node "$AIDES_COMPONENT_CLI" test
node --test 'test/**/*.test.{js,mjs,cjs,ts,mts,cts}'
node "$AIDES_COMPONENT_CLI" package
node "$AIDES_COMPONENT_CLI" verify dist/writing-1.0.0.zip dist/writing-1.0.0.zip.sha256
```

Expect one Skill, no requested capabilities and a verified ZIP. If a test is skipped, check the exported CLI path. For a missing entry, check the path and case relative to `component/`.

## Make the Skill your own

In a fresh checkout, copy the package once. Add an instruction to the copy and write its archive to a separate directory.

```sh
cp -R component exercise
printf '\nFlag unexplained abbreviations.\n' >> exercise/skills/example/SKILL.md
node "$AIDES_COMPONENT_CLI" test exercise
node "$AIDES_COMPONENT_CLI" package exercise dist/exercise
node "$AIDES_COMPONENT_CLI" verify dist/exercise/writing-1.0.0.zip dist/exercise/writing-1.0.0.zip.sha256
```

## Preview and check

Compare the two SHA-256 digests. They should differ. Review the edited Skill with the paragraph in `test/fixtures/edit.json` and add an abbreviation. Check that the instructions still protect names and numbers. These checks run without a model.

Use Keep `exercise/` for practice. For a new repository, choose **Use this template** on a reviewed, updated template or generate a local project with the commands below.

## Isolated checks (development preview)

Set `AIDES_DEBUG_SERVER` to the absolute path of a [debug AidesServer executable](https://github.com/Aides-Project/aides-app#build-and-test) supporting the 0.8 contract. Keep AidesComponentRunner beside it and leave the matching `.zip.sha256` beside the ZIP.

```sh
node .aides-tools/cli/isolated.mts dist/exercise/writing-1.0.0.zip
```

Look for `"verified":true` and `"uninstalled":true`. The helper creates a temporary workspace, pairs a disposable client, installs and binds the Skill, then removes it and cleans up. It never opens your installed app. If import fails, check the debug build and checksum. Production Aides accepts only the signed official catalog.

## Create a new repository

Use separate reviewed checkouts of [components](https://github.com/Aides-Project/components) and the template in sibling directories. Start at the tools root. Confirm that `--help` lists `create` and `publication`. Choose an unused destination. These commands write local files only.

```sh
export AIDES_COMPONENT_CLI="$PWD/cli/index.mts"
node "$AIDES_COMPONENT_CLI" --help
node "$AIDES_COMPONENT_CLI" create ../comp-minute-notes minute-notes \
  --template ../template-comp-repo \
  --description "Condense meeting notes into action items."
cd ../comp-minute-notes
node "$AIDES_COMPONENT_CLI" publication check
```

The generated project includes a starter Skill, a test, a README and an empty `Unreleased` section. Replace the sample and review the manifest’s short ID, name and English description. When copying on GitHub, follow the template’s `CONTRIBUTING.md` to remove template-only examples, tests and sample history. Preserve existing projects’ real history. Follow [Publish a component](/developers/publishing) to check About, workflows, documents and version before testing the final ZIP.
