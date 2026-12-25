---
title: '发布组件'
description: '测试压缩包，独立发布项目或准备官方目录更新。'
---

## 发布前检查

按[创建第一个技能](/zh/developers/getting-started)最后一节准备新项目。核对新版模板的四处共享工作流引用。`.github/workflows/check.yml` 和 `showcase.yml` 各一处，`release.yml` 两处。将四处一起固定到同一份已公开、已复核的 [components](https://github.com/Aides-Project/components) 完整提交。确认该提交提供 `check.yml`、`release.yml` 和 `showcase-component.yml`。旧项目可继续用原工具检查组件包。若原工具不含 `publication`，请用另一份已复核的工具[检查文档](https://github.com/Aides-Project/components/blob/7f572f9af62db0b28d5b83626b24f58c70e2714a/docs/publication.md)。

## 准备用户说明

在 GitHub 的 **About → Description** 中用一句英文说明用户可对什么对象做什么。尚待开放的服务要写明状态。使用有读取权限的 GitHub CLI，在项目根目录运行下面的命令，将示例换成实际仓库。核对所有者和仓库数字 ID。保留人工填写的简介。若为空，补齐后再次读取确认。

```sh
node "$AIDES_COMPONENT_CLI" publication about OWNER/comp-minute-notes --json
```

在仓库根目录用英文编写 `README.md`。每个二级标题只出现一次，按顺序填写。

- **Overview、Features** 说明适用对象、操作结果和限制。
- **Getting started、Examples** 展示在 Aides 中取得第一个结果的步骤和具体示例。
- **Requirements、Permissions** 说明设备、账户、服务和授权用途。没有额外要求时也请注明。
- **Development、Contributing、License** 保留在 GitHub，供开发和贡献时查阅。组件市场只读取前六节。

在根目录 `CHANGELOG.md` 的可选 `## Unreleased` 节记录开发中的变化。打标签前将说明移入与清单一致的唯一 `## X.Y.Z` 节，最新版本在前。按需使用 Added、Improved、Fixed、Changed、Removed、Security、Upgrade 三级标题，写明用户可见的变化、迁移、权限和必要步骤。最低 Aides 版本由签名目录提供。省略日期、下载链接和安装按钮。

可选的 `README.zh-Hans.md` 使用稳定章节标识，例如 `## 使用入门 {#getting-started}`。`CHANGELOG.zh-Hans.md` 沿用英文版的版本号标题。缺译时按章节或版本显示英文。每个文件限 256 KiB。使用普通 Markdown 和 HTTPS 或仓库相对链接。链接和图片按同一提交解析。避免 HTML、脚本和 MDX。将这些文档放在 `component/` 之外。

## 核对版本和归档

在项目根目录运行第一条命令检查开发中的文档。准备好正式说明后，再从清单读取不带 `v` 的版本并执行严格检查。

```sh
node "$AIDES_COMPONENT_CLI" publication check
version=$(node -p "require('./component/component.json').version")
node "$AIDES_COMPONENT_CLI" publication check --version "$version" --json
```

共享工作流在开发期间报告文档问题。稳定标签必须与清单版本和首个有实质内容的编号版本节匹配。核对许可、最低 Aides 版本和新增权限。至少提供一份项目测试，例如 `test/component.test.mjs`。工作流还会逐个运行 `test/fixtures/contracts*.json` 契约文件，请覆盖允许和拒绝的调用者。

运行测试，打包并用配套的 SHA-256 文件校验 ZIP。在隔离的调试工作区安装同一个 ZIP。测试审批、撤权、卸载和重装。结构变化时在数据集副本上迁移，核对记录 ID 和修订号，测试中断、冲突和回退。验证成功前保留原件。

## 社区发布

Aides-Project 组织以外的仓库使用模板中的独立 GitHub 发布流程。请保护发布环境和标签。获得发布授权后，推送与清单一致的稳定标签，例如 `v1.0.0`。确认 CI 通过，已发布的 GitHub Release 包含 ZIP 和校验文件。下载两者重新验证。若流程中断，先检查草稿再重试。不要覆盖已有发布。

正式版 Aides 仅允许从官方签名目录安装。独立项目的 GitHub Release 和 ZIP 可供开发与隔离验收。同一短 ID 的 Fork 仍是独立来源，需要自己的绑定。

## 官方分发

1. 使用公开、独立的 `Aides-Project/comp-<id>` 仓库。在[候选报告](https://github.com/Aides-Project/components/blob/7f572f9af62db0b28d5b83626b24f58c70e2714a/registry/discovery.md)中核对清单短 ID、数字身份、简介和分类，提交首次登记审核。候选和待审项目不会在市场上架。
2. 保护 `main` 和 `v*` 标签，检查绕过权限。确认目标提交推送到主分支的指定检查已通过。获准后创建与清单一致的稳定标签 `vX.Y.Z`。官方标签工作流只做只读检查。
3. 首次登记时，审核者在工具仓库运行 `node registry/review.mts ID`，将 ID 换成组件短 ID。核对标签、完整提交、CI、文档和最终 ZIP，再将通过审核的登记从 `registry/pending/` 移入 `registry/entries/`。
4. 中央发布流程从已核验提交的 `component/` 构建标准 ZIP 并签发目录。回读公开目录指针和对应签名快照，核对推荐版本和包摘要。

## 核对公开记录

每个仓库只启用一套[自动生成发布记录的工作流](https://github.com/Aides-Project/components/blob/7f572f9af62db0b28d5b83626b24f58c70e2714a/registry/showcase.md)。使用模板中的 `showcase.yml` 时，将 `component-showcase` 环境限定到受保护的 `main`，按模板说明错开定时检查。先手动运行预览，保持 `apply=false` 并检查报告。签名目录公开回读成功后，独立任务才可在原标签上自动创建供订阅的 GitHub Release。核对标签、提交、Latest 和空附件列表。GitHub 自带的源码归档不能用于正式安装。

组件市场与 GitHub Release 读取该提交中同一版本的更新日志。市场可先显示变更，待记录创建后再补链接。核对 `/marketplace/<id>`、`/zh/marketplace/<id>` 的 `#changelog` 和 `#vX.Y.Z`。About 可单独刷新。开发分支的 README 修改随下一次正常发布生效。

记录缺失时先回读 GitHub，再单独重试展示任务。保留手工内容和草稿。不要移动标签、覆盖安装包或为刷新文档重发版本。暂停或撤回的版本不得补发。保留已撤回版本的历史，修复后发布更高版本。

## 核对两个目录通道

- [v1 目录](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/registry/v1/README.md)供 Aides 0.7.4 等较早的宿主使用。组件的最低版本要求须低于 0.8.0，且不得声明 `host` 适配器。最新标签要求 0.8.0 时，发布流程重新核验此前签发的兼容推荐版本。此前没有推荐版本的组件不会加入 v1。
- [v2 目录](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/registry/v2/README.md)支持宿主 v1 操作，也可以收录旧组件。两个通道中的同一版本必须使用完全相同的 ZIP 内容和 SHA-256 摘要。各通道分别维护签名、缓存和修订历史。v2 服务端在故障期间也不会切换到 v1。

[组件市场](/zh/marketplace)可以在兼容应用可用前展示组件详情。工作区 App Server 在安装、更新或修复前会再次核验当前签名目录的推荐版本。若核验失败，请保留现有安装，待对应通道恢复后重试。缓存的目录仅供查看。
