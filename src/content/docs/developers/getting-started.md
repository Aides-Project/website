---
title: 'Your first Skill'
description: 'Create a plain-language editing Skill, run its tests and inspect the final ZIP.'
---

Install Git and Node.js 24.12 or later. You can build and verify the Writing Skill offline after checking out the template and tools. The last step needs a separate debug build of Aides.

## Start from the template

Choose **Use this template** on [template-comp-repo](https://github.com/Aides-Project/template-comp-repo) and clone your repository. To practice locally, check out the reviewed example revision in a fresh directory.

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

Use `exercise/` only for practice. For a new project, edit `component/`, choose a new ID and replace the starter tests, sample and documentation before [publishing](/developers/publishing).

## Isolated checks (development preview)

Set `AIDES_DEBUG_SERVER` to the absolute path of a [debug AidesServer executable](https://github.com/Aides-Project/aides-app#build-and-test) supporting the 0.8 contract. Keep AidesComponentRunner beside it and leave the matching `.zip.sha256` beside the ZIP.

```sh
node .aides-tools/cli/isolated.mts dist/exercise/writing-1.0.0.zip
```

Look for `"verified":true` and `"uninstalled":true`. The helper creates a temporary workspace, pairs a disposable client, installs and binds the Skill, then removes it and cleans up. It never opens your installed app. If import fails, check the debug build and checksum. Production Aides accepts only the signed official catalog.
