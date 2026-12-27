---
title: '组件包格式'
description: '将 component.json 中的每个入口对应到宿主读取的文件。'
---

## 从清单开始

把 [component.json](/schemas/v1/component.json) 直接放在 `component/` 下。声明 schemaVersion 1、稳定短 ID、显示名称、描述、语义版本、最低 Aides 版本及至少一个入口。组件 ID 在同一来源内唯一。宿主为每个安装实例单独分配 UUID。

| 入口      | 文件                   | 用途                                          |
| --------- | ---------------------- | --------------------------------------------- |
| Connector | `connectors/*.json`    | 声明有类型的操作、资源和连接                  |
| Skill     | `skills/<id>/SKILL.md` | 用 Markdown 描述任务，YAML 文件头含名称与说明 |
| View      | `views/*.json`         | 使用原生控件定义页面                          |
| Widget    | `widgets/*.json`       | 在仪表板展示精简内容                          |

每类入口使用稳定的 ID。`connector:docs` 等引用只在当前安装实例内解析。请明确声明可选依赖。引用入口不会授予访问权。

## 迁移连接器目录（开发预览）

使用支持新目录的 CLI、客户端和工作区主机。若发布版工具或下方清单参考仍要求单数目录，请使用配套的开发版本做本地验证，暂缓发布。在源码中将整个目录移到 `component/connectors/`。清单与脚本路径以 `component/` 的内容为根，包内不含此前缀。

1. 将每个 `connectors[].entry` 更新为对应的路径，例如 `connectors/station.json`。将每个 `execution.script` 更新为对应的新路径，例如 `connectors/scripts/compare.js`。多个操作可以共用同一个脚本。
2. 保留 `connector:station` 等依赖、操作 ID、绑定和权限。将 `minAidesVersion` 设为至少 `0.8.6`，保留已有的更高要求。没有连接器的包无需为此次目录变更提高版本要求。
3. 运行 CLI 的 `validate`、`package` 和 `verify`。遇到目录混用、缺失文件或路径冲突时，先核对大小写及所有引用。不要覆盖文件、创建链接或尝试另一条路径。

旧包按原有的 `connector/` 路径读取和验签。保留已安装副本、原始签名包和旧版本。迁移后的源码通过审核后另发新版本。

## 选择兼容版本

将 `minAidesVersion` 设为支持**所有入口**的最低稳定版本。各个版本字段分别管理。

| 字段                                       | 用途                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| 清单的 `schemaVersion`                     | 即使经由 v2 目录分发，也保持为 `1`。                                           |
| 清单的 `version`                           | 表示组件包版本。包内容变化时，使用新版本发布。                                 |
| 各 View 或 Widget 的 `presentationVersion` | 版本 3 需要 Aides 0.7.0。面向 0.8.0 或更高版本的新页面使用版本 4。             |
| `host` 适配器的 `execution.version`        | 使用 `1`，最低要求 Aides 0.8.0。还要核对[宿主能力](/zh/developers/reference)。 |
| 数据集的 `version`                         | 记录结构变化，在副本上验证迁移。                                               |

呈现版本 3 和 4 的完整英文源文案放在 `component/locales/en.json`，使用 `@l10n:view.overview.title` 等稳定引用。每种可选语言增加一份[词典](/schemas/v1/locale.json)，例如 `zh-Hans.json`。保留相同的参数名。缺译项回退到英文。没有界面引用的技能无需词典。

## 控制包体积

使用 UTF-8、普通文件和相对路径。凭据、测试与开发说明放在组件包外。脚本须明确引用并放在 `connectors/scripts/` 下。技能参考材料放在其独立的 `references/` 目录。

标准 ZIP 不压缩，最多 128 个文件，单文件 512 KiB，内容合计 4 MiB，压缩包上限 5 MiB。技能文件上限为 32 KiB。使用 CLI 打包以保持文件顺序和头部格式。详见[清单参考](/developers/components/manifest.md)和[示例](/zh/developers/examples)。
