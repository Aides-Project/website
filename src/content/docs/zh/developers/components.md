---
title: '组件包格式'
description: '将 component.json 中的每个入口对应到宿主读取的文件。'
---

## 从清单开始

把 [component.json](/schemas/v1/component.json) 直接放在 `component/` 下。声明 schemaVersion 1、稳定短 ID、显示名称、描述、语义版本、最低 Aides 版本及至少一个入口。组件 ID 在同一来源内唯一。宿主为每个安装实例单独分配 UUID。

| 入口      | 文件                   | 用途                                          |
| --------- | ---------------------- | --------------------------------------------- |
| Connector | `connector/*.json`     | 声明有类型的操作、资源和连接                  |
| Skill     | `skills/<id>/SKILL.md` | 用 Markdown 描述任务，YAML 文件头含名称与说明 |
| View      | `views/*.json`         | 使用原生控件定义页面                          |
| Widget    | `widgets/*.json`       | 在仪表板展示精简内容                          |

每类入口使用稳定的 ID。`connector:docs` 等引用只在当前安装实例内解析。请明确声明可选依赖。引用入口不会授予访问权。

## 控制包体积

使用 UTF-8、普通文件和相对路径。凭据、测试与开发说明放在组件包外。脚本须明确引用并放在 `connector/scripts/` 下。技能参考材料放在其独立的 `references/` 目录。

标准 ZIP 不压缩，最多 128 个文件，单文件 512 KiB，内容合计 4 MiB，压缩包上限 5 MiB。技能文件上限为 32 KiB。使用 CLI 打包以保持文件顺序和头部格式。详见[清单参考](/developers/components/manifest.md)和[示例](/zh/developers/examples)。
