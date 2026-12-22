---
title: '创建第一个技能'
description: '创建一个编辑文本的技能，运行测试并检查最终 ZIP。'
---

准备 Git、Node.js 24.12 或更高版本，以及一个支持组件 v1 的隔离 Aides 工作区。本练习使用 Writing 模板和合成文本。

## 从模板开始

打开 [template-comp-repo](https://github.com/Aides-Project/template-comp-repo)，选择 **Use this template**，然后克隆生成的仓库。只在本机练习时，无需创建仓库，在空目录执行以下命令即可。

```sh
git clone https://github.com/Aides-Project/template-comp-repo.git writing-demo
cd writing-demo
```

在仓库根目录运行以下命令。工具版本跟随模板校验工作流锁定的提交。

```sh
git clone https://github.com/Aides-Project/components.git .aides-tools
git -C .aides-tools checkout --detach "$(awk -F@ '/uses: Aides-Project/{print $2}' .github/workflows/check.yml)"
```

## 定制技能

先读 `AGENTS.md` 和 `component/component.json`。为了运行原测试，暂时保留示例 ID。在 `component/skills/example/SKILL.md` 中增加一行，要求模型标记未解释的缩写。保留原有的文件头、缺少输入时的提示和保护姓名与数字的规则。也可以请编程 Agent 只做这个改动并执行下面的检查。

```sh
node .aides-tools/cli/index.mts inspect
node .aides-tools/cli/index.mts validate
node .aides-tools/cli/index.mts test
node --test test/*.test.mjs
node .aides-tools/cli/index.mts package
node .aides-tools/cli/index.mts verify dist/writing-1.0.0.zip dist/writing-1.0.0.zip.sha256
```

预期应看到一个技能和通过校验的压缩包。引用错误时，检查相对 `component/` 的路径及大小写。修改测试前先定位失败原因。

## 预览并核对

在隔离调试宿主内导入校验通过的 ZIP，在一个领域启用 **Edit prose**，从「技能与参考资料」选择它，再选择模型，输入 `test/fixtures/edit.json` 中的示例文本并加入一个缩写。对照原文检查姓名、数字和缩写提示。模型回答可能变化。准备[公开发布](/zh/developers/publishing)时，再替换 ID、示例、测试和文档。

## 隔离验收（开发预览）

使用支持 0.8 组件契约的调试构建。将 `AIDES_DEBUG_SERVER` 设为调试版 AidesServer 的绝对路径，并将 AidesComponentRunner 放在它旁边。运行以下命令可校验摘要、启动临时工作区、安装、绑定、卸载并清理。正式版只接受官方签名目录。

```sh
node .aides-tools/cli/isolated.mts dist/writing-1.0.0.zip
```
