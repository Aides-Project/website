---
title: '创建第一个技能'
description: '创建一个编辑文本的技能，运行测试并检查最终 ZIP。'
---

准备 Git 和 Node.js 24.12 或更高版本。检出模板和工具后，即可离线构建并校验 Writing 技能。最后一步需要单独构建 Aides 调试版。

## 从模板开始

在空目录检出 [template-comp-repo](https://github.com/Aides-Project/template-comp-repo) 的以下示例版本。这份练习保留了早期工作流，便于复现测试。创建正式项目时请使用含发布检查的新模板。

```sh
git clone https://github.com/Aides-Project/template-comp-repo.git writing-demo
cd writing-demo
git checkout --detach 571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039
```

在仓库根目录运行以下命令。工具版本跟随模板校验工作流锁定的提交。

```sh
git clone https://github.com/Aides-Project/components.git .aides-tools
git -C .aides-tools checkout --detach "$(awk -F@ '/uses: Aides-Project/{print $2}' .github/workflows/check.yml)"
export AIDES_COMPONENT_CLI="$PWD/.aides-tools/cli/index.mts"
```

阅读 `AGENTS.md` 和 `component/component.json`。先运行测试再编辑，其中一项测试会核对模板原包的精确摘要。保留上一步导出的环境变量，确保模板也会测试原生页面和宿主操作。

```sh
node "$AIDES_COMPONENT_CLI" inspect
node "$AIDES_COMPONENT_CLI" locales
node "$AIDES_COMPONENT_CLI" validate
node "$AIDES_COMPONENT_CLI" test
node --test 'test/**/*.test.{js,mjs,cjs,ts,mts,cts}'
node "$AIDES_COMPONENT_CLI" package
node "$AIDES_COMPONENT_CLI" verify dist/writing-1.0.0.zip dist/writing-1.0.0.zip.sha256
```

预期结果是一个技能、没有申请任何能力，且 ZIP 通过校验。若有测试跳过，请检查导出的 CLI 路径。若入口文件缺失，请核对相对 `component/` 的路径和大小写。

## 定制技能

在刚检出的仓库里复制一次组件包，给副本加一条标记未解释缩写的指令，把新包输出到单独的目录。

```sh
cp -R component exercise
printf '\nFlag unexplained abbreviations.\n' >> exercise/skills/example/SKILL.md
node "$AIDES_COMPONENT_CLI" test exercise
node "$AIDES_COMPONENT_CLI" package exercise dist/exercise
node "$AIDES_COMPONENT_CLI" verify dist/exercise/writing-1.0.0.zip dist/exercise/writing-1.0.0.zip.sha256
```

## 预览并核对

两个 ZIP 的 SHA-256 摘要应当不同。给 `test/fixtures/edit.json` 中的示例段落加一个缩写，对照修改后的技能，确认指令仍要求保留姓名与数字。这些检查不会调用模型。

`exercise/` 仅供练习。新建仓库时，在已复核的新版模板上选择 **Use this template**，或使用下方命令在本机生成项目。

## 隔离验收（开发预览）

将 `AIDES_DEBUG_SERVER` 设为支持 0.8 组件契约的 [AidesServer 调试程序](https://github.com/Aides-Project/aides-app#build-and-test)绝对路径。将 AidesComponentRunner 放在程序旁边，配套的 `.zip.sha256` 放在 ZIP 旁边。

```sh
node .aides-tools/cli/isolated.mts dist/exercise/writing-1.0.0.zip
```

确认结果含 `"verified":true` 和 `"uninstalled":true`。工具会创建临时工作区，配对临时客户端，安装并绑定技能，然后卸载并清理。整个过程不会打开已安装的应用。导入失败时，请检查是否使用了调试版，以及校验文件是否匹配。正式版 Aides 仅接受官方签名目录。

## 创建新仓库

另行检出已复核的 [components](https://github.com/Aides-Project/components) 和模板，将两个目录并排放置。从工具仓库根目录开始。确认 `--help` 列出 `create` 和 `publication`，并选用尚不存在的目标目录。此操作只在本机写入文件。

```sh
export AIDES_COMPONENT_CLI="$PWD/cli/index.mts"
node "$AIDES_COMPONENT_CLI" --help
node "$AIDES_COMPONENT_CLI" create ../comp-minute-notes minute-notes \
  --template ../template-comp-repo \
  --description "Condense meeting notes into action items."
cd ../comp-minute-notes
node "$AIDES_COMPONENT_CLI" publication check
```

生成的仓库包含示例技能、测试、README 和空的 `Unreleased` 节。替换示例，检查清单中的短 ID、名称和英文简介。使用 GitHub 模板时，按模板的 `CONTRIBUTING.md` 清理模板示例、测试和示例历史。保留已有项目的真实历史。按[发布组件](/zh/developers/publishing)核对 About、工作流、文档和版本，再测试最终 ZIP。
