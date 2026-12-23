---
title: '创建第一个技能'
description: '创建一个编辑文本的技能，运行测试并检查最终 ZIP。'
---

准备 Git 和 Node.js 24.12 或更高版本。检出模板和工具后，即可离线构建并校验 Writing 技能。最后一步需要单独构建 Aides 调试版。

## 从模板开始

打开 [template-comp-repo](https://github.com/Aides-Project/template-comp-repo)，选择 **Use this template**，然后克隆生成的仓库。只在本机练习时，请在空目录检出以下已核对的示例版本。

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

`exercise/` 仅供练习。创建自己的项目时，请编辑 `component/`，选择新 ID，并在[发布](/zh/developers/publishing)前替换模板自带的测试、示例和文档。

## 隔离验收（开发预览）

将 `AIDES_DEBUG_SERVER` 设为支持 0.8 组件契约的 [AidesServer 调试程序](https://github.com/Aides-Project/aides-app#build-and-test)绝对路径。将 AidesComponentRunner 放在程序旁边，配套的 `.zip.sha256` 放在 ZIP 旁边。

```sh
node .aides-tools/cli/isolated.mts dist/exercise/writing-1.0.0.zip
```

确认结果含 `"verified":true` 和 `"uninstalled":true`。工具会创建临时工作区，配对临时客户端，安装并绑定技能，然后卸载并清理。整个过程不会打开已安装的应用。导入失败时，请检查是否使用了调试版，以及校验文件是否匹配。正式版 Aides 仅接受官方签名目录。
