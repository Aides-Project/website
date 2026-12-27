---
title: '宿主技术参考'
description: '定义操作、账户绑定、数据集和原生视图。'
---

## 操作与权限

按[连接器 Schema](/schemas/v1/connector.json)定义输入、输出、可用范围和影响。调用者可为 agent、view、widget、automation 或 script。按需声明 read、create、update、delete、execute 和 outbound。绑定选择连接、允许的操作及具体资源。宿主逐次核验调用。详见[权限参考](/developers/components/permissions.md)。

| 适配器     | 边界                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------- |
| Host v1    | 从[宿主 Schema](/schemas/v1/host.json) 选择固定的操作和能力。每项操作都需要对应的处理程序和授权。 |
| HTTP       | 固定 HTTPS 源，明确方法、路径参数、查询和正文。声明 outbound 及实际影响。                         |
| Files      | 读取绑定目录内指定名称的文件。                                                                    |
| Storage    | 列表、单条读取、汇总或查询文档。提交需提供所见的修订号。                                          |
| JavaScript | 在全新环境中同步执行 main(input, sdk)，仅读取已声明的数据。                                       |
| CLI        | 在宿主控制的文件夹执行固定的 /bin/pwd 或 /bin/ls 调用。                                           |
| MCP        | 固定 HTTPS 源或获准的本地程序，声明工具名、结构摘要及映射参数。                                   |
| Browser    | 宿主管理静态导航和提交，不执行页面脚本或跟随重定向链。                                            |

如需在视图中读取账户的单个字段，请试用 [OAuth v1 示例](/zh/developers/oauth)（开发预览）。

查看[Apple 与网盘（0.8.1 宿主契约）](/zh/developers/sources)，并结合 [Apple 操作](/schemas/v1/apple.json)、[操作限制](/schemas/v1/apple-matrix.json)和 [Google Drive 声明](/schemas/v1/drive.json)核对连接器。需要宿主和客户端分别协商新增能力。

## 数据与 SDK

使用[受限值类型](/schemas/v1/shape.json)。为数据集指定正整数结构版本，每条集合记录使用稳定 ID。保留版本，修订冲突时重新读取，金额使用十进制字符串。用[模拟 SDK](https://github.com/Aides-Project/components/tree/cf142bb6c7416e5f115cbe1527864da27f04f035/sdk/testing)测试。

脚本可通过 `sdk.operations.read` 或 `sdk.storage.query` 读取。用 `sdk.proposals.create` 返回提案，由宿主另行授权提交。[SDK 类型定义](https://github.com/Aides-Project/components/blob/cf142bb6c7416e5f115cbe1527864da27f04f035/sdk/typescript/index.d.ts)列出支持的输入。

## 原生 UI 与错误

按 [ui.json](/schemas/v1/ui.json) 定义布局、数据源和操作。每个实例单独绑定。提供空状态和错误状态，通过 `$state.name` 或 `$row.id` 引用字段，验证拒绝访问和引用失效的情况。

CLI 命令可带 `--json` 运行。退出码 0 表示成功，退出码 1 时检查 `code`、`field` 和 `message`。外部操作结果未知时暂停，核对准确目标后再继续。详见[完整规范](https://github.com/Aides-Project/components/tree/cf142bb6c7416e5f115cbe1527864da27f04f035/specifications/v1)。

## 0.8 组件契约（开发预览）

原生呈现版本 4 需要 Aides 0.8.0 或更高版本。继续在[创建第一个技能](/zh/developers/getting-started)所用的终端中操作 `exercise/` 副本。将 `AIDES_DESKTOP` 设为兼容的 AidesDesktop 调试程序绝对路径。每次预览关闭后，再执行下一条命令。

```sh
node "$AIDES_COMPONENT_CLI" add exercise view overview
node "$AIDES_COMPONENT_CLI" add exercise widget summary
cp examples/locales/zh-Hans.json exercise/locales/
node "$AIDES_COMPONENT_CLI" locales exercise
node "$AIDES_COMPONENT_CLI" preview exercise views/overview.json normal - zh-Hans
node "$AIDES_COMPONENT_CLI" preview exercise widgets/summary.json empty - en
```

前述模板固定版本的 CLI 会补充英文源文案，并将示例的最低 Aides 版本提高到 0.8.0。检查两个页面的[词典](/schemas/v1/locale.json)覆盖率，分别用两种语言预览 `normal`、`empty`、`error` 和 `denied` 状态。横线表示省略模拟数据文件。预览在离线环境中渲染页面，不会授予访问权。

按[调用资格表](/developers/components/permissions.md)逐入口核对。页面自动数据源只能读取。脚本仅可读取同一连接器声明的子操作，变更须由宿主审批。外部读取和发送给云模型分别授权。资料集合保存显式导入的副本，原件访问需要另行授权。多个读取者分别绑定到具名资源槽，查询分页须核对修订号。定时网络读取与记录提醒要单独选择设备、时区和预算。

## Widget 三档尺寸（开发预览）

前面的练习使用固定版本的工具。请另选一套在 `--help` 中列出 `--size` 的开发版 CLI。将 `AIDES_COMPONENT_CLI` 指向该 CLI，将 `AIDES_DESKTOP` 指向配套的隔离调试程序。从空目录开始。

```sh
node "$AIDES_COMPONENT_CLI" init widget-demo agenda
node "$AIDES_COMPONENT_CLI" add widget-demo widget summary
```

清单保留 `schemaVersion` 1，将 `minAidesVersion` 设为稳定版 `0.8.6` 或更高版本。主机和客户端都需要支持 `widgetPresentation:1`。这个标记只表示展示能力，不授予访问权。只有 Widget 可声明 `widgetPresentation`，页面 `presentationVersion` 使用 3 或 4。请对照下例核对生成的 `widget-demo/widgets/summary.json`。

```json
{
  "presentationVersion": 4,
  "title": "@l10n:widget.summary.title",
  "layout": [{ "type": "text", "text": "@l10n:widget.summary.welcome" }],
  "size": "medium",
  "widgetPresentation": {
    "version": 1,
    "variants": {
      "small": { "maxRows": 1 },
      "medium": { "maxRows": 3 },
      "large": { "maxRows": 6 }
    },
    "sample": {
      "rows": [{ "title": "@l10n:widget.summary.title", "value": "@l10n:widget.summary.welcome" }]
    }
  }
}
```

| 尺寸     | 正方形格数 | 最多行数 | 优先展示                   |
| -------- | ---------- | -------- | -------------------------- |
| `small`  | 1 × 1      | 1        | 关键值及正负号、单位或时间 |
| `medium` | 2 × 1      | 3        | 对比或趋势                 |
| `large`  | 2 × 2      | 6        | 摘要及更多明细             |

三档都要声明。每档只填一个不超过上限的正整数 `maxRows`。宿主决定位置、间距和字体，依次采用已保存的布局尺寸、现有绑定尺寸、推荐的 `size`，最后回退到 `medium`。旧包可以缺省展示声明，原件保持不变。

在 `widget-demo/locales/en.json` 中把生成的标题改为“Design review”，欢迎语改为“09:30–10:00”。在 `zh-Hans.json` 中为相同的键填写“设计评审”和“09:30–10:00”。提供 1–6 行合成数据，每行含 `title`、`value` 和可选的 `detail`。每个字段只接受无参数的 `@l10n:` 引用。每条译文限 256 个 UTF-8 字节的纯文本，紧凑编码的 `sample` 总计不超过 4,096 字节。

```sh
node "$AIDES_COMPONENT_CLI" validate widget-demo
node "$AIDES_COMPONENT_CLI" locales widget-demo
node "$AIDES_COMPONENT_CLI" preview widget-demo widgets/summary.json normal - en --size small
node "$AIDES_COMPONENT_CLI" preview widget-demo widgets/summary.json denied - zh-Hans --size large
```

在每档尺寸下分别以中英文检查 `normal`、`empty`、`error` 和 `denied` 四种状态。每次先关闭上一个预览。编辑器用相同的原生布局展示静态样例。样例禁止使用真实记录、缓存、文件引用、URL、脚本和操作。实况读取失败时不得展示样例值。选用其他领域的模板不会转移数据或权限。

## 宿主操作（开发预览）

保留 `schemaVersion` 1，将 `minAidesVersion` 设为 0.8.0 或更高。连接器 Schema 对使用 `host` 适配器的操作应用 [`host.json`](/schemas/v1/host.json)。客户端和服务端声明的 `hostCapabilities` 都须满足安装实例的每一项 `hostRequirements` 及对应版本。任一端缺少能力时，提示升级并保留已选设备。

按[宿主 v1 操作表](/developers/components/permissions.md)逐项核对影响、调用者和资源或连接范围。脚本不能调用宿主操作。只有明确触发的 View 操作才能请求模型生成。后台刷新需要单独授权。使用宿主签发且绑定设备、条目和版本的引用，禁止用文件内容或路径替代。

例如，为 Widget 单独声明一个操作，读取用户所选仓库的摘要。将以下对象放在该操作的 `execution` 字段中。

```json
{
  "adapter": "host",
  "version": 1,
  "capability": "command",
  "profile": { "id": "git" },
  "action": "summary"
}
```

1. 声明目录资源，在操作的 `resources` 中引用它，将 `availability` 设为 `["widget"]`，`effects` 设为 `["read"]`。输入和输出均声明为对象。摘要返回仓库别名、分支和变更数。
2. 在 Widget 入口声明依赖该连接器，并在 `dataSources` 中选择该操作。`profile` 用于选择宿主的固定配置。描述中禁止携带命令、路径或凭据。在隔离工作区将 Widget 绑定到临时仓库。
3. 在[模板仓库](/zh/developers/getting-started)根目录运行 `node .aides-tools/cli/index.mts inspect component`。核对 `hostOperations`、校验组件包并测试 Widget。撤销目录访问权，确认下次读取失败。

对于 Git，Widget 只能请求摘要。暂存和提交需要分别发起操作并审批。文件转换也需要另行发起保存操作。撤权后立即停止。交付结果未知时，先按已选目标核对回执，再决定是否重试。

当 View 的数据含 `items` 数组时，可用单独的文本控件呈现顶层状态字段。即使没有记录，状态仍可见。状态字段和行字段请使用不同的名称。记录引用只能包含行字段。
