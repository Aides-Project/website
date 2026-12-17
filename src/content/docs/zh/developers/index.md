---
title: '为 Aides 开发'
description: '学习如何创建技能、声明连接器并独立发布组件。'
---

组件是带有清单的小型软件包。先从[单个技能](/zh/developers/getting-started)开始了解格式。需要受控操作或资源时加入连接器，需要原生界面时加入视图或小组件。

## 开始动手

- 用 [GitHub 模板](https://github.com/Aides-Project/template-comp-repo)[创建第一个技能](/zh/developers/getting-started)。
- 阅读[组件包格式](/zh/developers/components)或查看 [JSON Schema](/schemas/v1/component.json)。
- [运行示例](/zh/developers/examples)，比较纯文本技能与读取数据的视图。

## 独立发布

申请权限前先阅读[宿主技术参考](/zh/developers/reference)。凭据、审批和交付由宿主管理。你可以通过[已校验的 ZIP 或 GitHub Release](/zh/developers/publishing)直接分发。供工具和 Agent 使用的入口见 [llms.txt](/llms.txt)。
