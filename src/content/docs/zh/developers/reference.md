---
title: '宿主技术参考'
description: '定义操作、账户绑定、数据集和原生视图。'
---

## 操作与权限

按[连接器 Schema](/schemas/v1/connector.json)定义输入、输出、可用范围和影响。调用者可为 agent、view、widget、automation 或 script。按需声明 read、create、update、delete、execute 和 outbound。绑定选择连接、允许的操作及具体资源。宿主逐次核验调用。详见[权限参考](/developers/components/permissions.md)。

| 适配器     | 边界                                                                      |
| ---------- | ------------------------------------------------------------------------- |
| HTTP       | 固定 HTTPS 源，明确方法、路径参数、查询和正文。声明 outbound 及实际影响。 |
| Files      | 读取绑定目录内指定名称的文件。                                            |
| Storage    | 列表、单条读取、汇总或查询文档。提交需提供所见的修订号。                  |
| JavaScript | 在全新环境中同步执行 main(input, sdk)，仅读取已声明的数据。               |
| CLI        | 在宿主控制的文件夹执行固定的 /bin/pwd 或 /bin/ls 调用。                   |
| MCP        | 固定 HTTPS 源或获准的本地程序，声明工具名、结构摘要及映射参数。           |
| Browser    | 宿主管理静态导航和提交，不执行页面脚本或跟随重定向链。                    |

## 数据与 SDK

使用[受限值类型](/schemas/v1/shape.json)。为数据集指定正整数结构版本，每条集合记录使用稳定 ID。保留版本，修订冲突时重新读取，金额使用十进制字符串。用[模拟 SDK](https://github.com/Aides-Project/components/tree/main/sdk/testing)测试。

脚本可通过 `sdk.operations.read` 或 `sdk.storage.query` 读取。用 `sdk.proposals.create` 返回提案，由宿主另行授权提交。[SDK 类型定义](https://github.com/Aides-Project/components/blob/main/sdk/typescript/index.d.ts)列出支持的输入。

## 原生 UI 与错误

按 [ui.json](/schemas/v1/ui.json) 定义布局、数据源和操作。每个实例单独绑定。提供空状态和错误状态，通过 `$state.name` 或 `$row.id` 引用字段，验证拒绝访问和引用失效的情况。

CLI 命令可带 `--json` 运行。退出码 0 表示成功，退出码 1 时检查 `code`、`field` 和 `message`。外部操作结果未知时暂停，核对准确目标后再继续。详见[完整规范](https://github.com/Aides-Project/components/tree/main/specifications/v1)。

## 0.8 组件契约（开发预览）

清单仍为 v1。原生呈现 4 需要最低宿主版本 0.8.0。使用[语言文件 Schema](/schemas/v1/locale.json)，完整英文源文案放在 `locales/en.json`，简体中文放在 `locales/zh-Hans.json`。逐项缺译回退到英文。预览正常、空、错误和拒绝四种状态。

按[调用资格表](/developers/components/permissions.md)逐入口核对。页面自动数据源只能读取。脚本仅可读取同一连接器声明的子操作，变更须由宿主审批。外部读取和发送给云模型分别授权。资料集合保存显式导入的副本，原件访问需要另行授权。多个读取者分别绑定到具名资源槽，查询分页须核对修订号。定时网络读取与记录提醒要单独选择设备、时区和预算。
