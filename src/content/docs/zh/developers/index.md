---
title: '为 Aides 开发'
description: '学习如何创建技能、声明连接器并独立发布组件。'
---

组件是带有清单的小型软件包。先从[单个技能](/zh/developers/getting-started)开始了解格式。需要受控操作或资源时加入连接器，需要原生界面时加入视图或小组件。

[组件市场](/zh/marketplace)的 v2 目录需要 Aides 0.8.0 或更高版本，各包可要求更高版本。Aides 0.7.4 使用较早的目录。测试前，请核对详情页标注的最低版本和工作区主机运行的版本。

## 开始动手

- 用 [官方 GitHub 模板](https://github.com/Aides-Project/template-comp-repo)[创建第一个技能](/zh/developers/getting-started)。
- 阅读[组件包格式](/zh/developers/components)或查看 [JSON Schema](/schemas/v1/component.json)。
- [运行示例](/zh/developers/examples)，比较纯文本技能与读取数据的视图。
- 在模拟工作区[测试 OAuth v1 读取](/zh/developers/oauth)（开发预览）。
- [Apple 与网盘（0.8.1 开发预览）](/zh/developers/sources)介绍查词模板、系统权限和服务归因。

## 独立发布

申请权限前先阅读[宿主技术参考](/zh/developers/reference)。凭据、审批和交付由宿主管理。本地 ZIP 可用于隔离调试。正式版 Aides 仅从官方签名目录安装。两种发布流程详见[发布说明](/zh/developers/publishing)。供工具和 Agent 使用的入口见 [llms.txt](/llms.txt)。
