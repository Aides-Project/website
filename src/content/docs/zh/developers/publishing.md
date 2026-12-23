---
title: '发布组件'
description: '测试压缩包，独立发布项目或准备官方目录更新。'
---

## 发布前检查

按[创建第一个技能](/zh/developers/getting-started)检出固定版本的 CLI。阅读更新日志，核对清单版本、许可、最低 Aides 版本和新增权限。运行测试，打包目录并用配套 SHA-256 文件校验 ZIP。

将 `.github/workflows/check.yml` 和 `release.yml` 引用的共享工作流固定到同一个已复核的完整提交哈希。至少提供一份项目测试，例如 `test/component.test.mjs`。工作流还会逐个运行 `test/fixtures/contracts*.json` 契约文件，请覆盖允许和拒绝的调用者。

在隔离的调试工作区安装同一个 ZIP。测试审批、撤权、卸载和重装。结构变化时在数据集副本上迁移，核对记录 ID 和修订号，测试中断、冲突和回退。验证成功前保留原件。

## 社区发布

Aides-Project 组织以外的仓库使用模板中的独立 GitHub 发布流程。请保护发布环境和标签。获得发布授权后，推送与清单一致的稳定标签，例如 `v1.0.0`。确认 CI 通过，已发布的 GitHub Release 包含 ZIP 和校验文件。下载两者重新验证。若流程中断，先检查草稿再重试。不要覆盖已有发布。

正式版 Aides 仅允许从官方签名目录安装。独立项目的 GitHub Release 和 ZIP 可供开发与隔离验收。同一短 ID 的 Fork 仍是独立来源，需要自己的绑定。

## 官方分发

1. 官方组件使用模板创建 `Aides-Project/comp-<id>` 仓库。核对登记的组件 ID、分类和仓库数字 ID。完成登记不会自动发布版本。
2. 确认推送至受保护的 `main` 分支后，指定的共享工作流检查已通过。获准发布后，为该提交打上与清单稳定版本一致、以 `v` 开头的标签。组织内的标签工作流只做只读检查，不会创建 GitHub Release。
3. 中央发布流程核验仓库、提交历史、标签、测试和已纳入版本管理的文件，从 `component/` 构建标准 ZIP 并签发目录。核对目标通道推荐的版本和 SHA-256 摘要是否与测试包一致。若版本被撤回，请保留历史记录，修复后发布更高版本。

## 核对两个目录通道

- [v1 目录](https://github.com/Aides-Project/components/blob/bb2d56b006abea5aeef6d83cda1ef158d635e01b/specifications/registry/v1/README.md)供 Aides 0.7.4 等较早的宿主使用。组件的最低版本要求须低于 0.8.0，且不得声明 `host` 适配器。最新标签要求 0.8.0 时，发布流程重新核验此前签发的兼容推荐版本。此前没有推荐版本的组件不会加入 v1。
- [v2 目录](https://github.com/Aides-Project/components/blob/bb2d56b006abea5aeef6d83cda1ef158d635e01b/specifications/registry/v2/README.md)支持宿主 v1 操作，也可以收录旧组件。两个通道中的同一版本必须使用完全相同的 ZIP 内容和 SHA-256 摘要。各通道分别维护签名、缓存和修订历史。v2 服务端在故障期间也不会切换到 v1。

[组件市场](/zh/marketplace)可以在兼容应用可用前展示组件详情。工作区 App Server 在安装、更新或修复前会再次核验当前签名目录的推荐版本。若核验失败，请保留现有安装，待对应通道恢复后重试。缓存的目录仅供查看。
