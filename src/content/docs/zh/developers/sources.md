---
title: 'Apple 与网盘（0.8.1）'
description: '离线验证 Apple 查词示例，核对宿主授权、来源归因和网盘服务接入条件。'
---

**0.8.1 宿主契约。** Aides 0.8.0 支持基础[宿主 v1 契约](/zh/developers/reference)。本页示例面向 [0.8.1 正式版](/zh/changelog/0.8.1)和兼容的组件包。该公开构建未开通 Google 云端硬盘登录、Apple 天气和 Apple Music。单凭模板、签名包或测试通过都无法开通服务。请另行核对实际发布版本和[官方目录](/zh/marketplace)。

## 离线测试视图

使用 Node.js 24.12 或更高版本。新检出[这个模板版本](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039)。在仓库根目录按[工具设置](/zh/developers/getting-started)将 `AIDES_COMPONENT_CLI` 指向模板锁定的 CLI。[查词示例](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039/examples/apple)无需账户或系统权限。

```sh
demo=examples/apple/component
node "$AIDES_COMPONENT_CLI" inspect "$demo"
node "$AIDES_COMPONENT_CLI" validate "$demo"
node "$AIDES_COMPONENT_CLI" locales "$demo"
node "$AIDES_COMPONENT_CLI" test "$demo" examples/apple/contracts.json
node "$AIDES_COMPONENT_CLI" package "$demo" dist/apple
zip=dist/apple/lookup-example-1.0.1.zip
node "$AIDES_COMPONENT_CLI" verify "$zip" "$zip.sha256"
node --test test/apple.test.mjs
```

预期 `hostRequirements` 为 `{"apple":1}`，只有一项仅限视图的读取、20 个契约用例，英语和简体中文文案完整。视图只在用户点按查词时发送 `text`。若要选择文本中的词条，适配器也接受从零开始的 UTF-16 位置 `offset`。核对五个返回字段 `source`、`term`、`found`、`definition` 和 `truncated`。无匹配时释义为空。系统释义仅在本地展示，不存储、不转发。若不需要示例，请一并移除 `examples/apple/` 和 `test/apple.test.mjs`。

## 声明设备操作

清单 `schemaVersion` 和执行 `version` 保持 1。`minAidesVersion` 至少设为 `0.8.1`。客户端和服务端必须具备匹配的能力。旧端保留上一个兼容的签名版本，不要改写签名包或切换目录通道强制更新。

1. 声明资源 `{"id":"apple","type":"resource"}`。每个连接器限用一个 Apple 配置。按[路由表](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/v1/apple-routes.json)一起选择配置和操作。`lookup` 声明 `resources: ["apple"]`、`effects: ["read"]` 和 `availability: ["view"]`，省略 `connection` 和 `verification`。`execution` 使用以下对象。

   ```json
   {
     "adapter": "host",
     "capability": "apple",
     "version": 1,
     "profile": { "id": "apple.dictionary" },
     "action": "read"
   }
   ```

2. 逐项匹配所有副作用，调用方只能从允许范围内选。Apple 操作不接受脚本或自动化调用。运行已选快捷指令需要用户在视图明确发起，并声明 `execute` 和 `outbound`。组件输入不得包含命令、事件描述、设备 ID 和路径。[设备与资源选择](/zh/docs/sources)由宿主管理。
3. 在隔离工作区用合成数据分别测试未授权、有限授权和撤权。打开页面或切换语言不得发送词条。目标锁屏、离线或失权时停止。写入前重新核对实际设备、绑定、版本和目的地，写入后验证结果。结果不明时先核对再决定是否重试。

使用 [SDK 示例](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/docs/development.md#exercise-native-controls-offline)离线检查原生控件。地图需要 `apple:1`，曲线图需要 `plotView:1`。限制数据量并提供表格替代。离线预览无法授予定位权限。

## 核对 Apple 服务与归因

在所选 Mac 上用已签名的桌面应用验证系统访问。检查本地化用途说明、签名权限、已安装应用、服务资格和用户的授权决定。终端的授权不能转给 Aides。条件不足时保持对应服务关闭。

- **[WeatherKit](https://developer.apple.com/weatherkit/)。** 核对[分发资格](https://developer.apple.com/help/account/reference/supported-capabilities-macos/)、App ID、描述文件、地区和额度。仅有 Developer ID 无法证明具备资格。使用独立的 `apple.weather` 连接器，声明 `forecast` 及 `read`、`outbound`。只有视图和小组件可使用原生预报面板。保留 Apple 天气标识和法律链接，完整呈现预警发布机构全名、原文和详情链接。过期或缺少归因时隐藏预报。不得把预报发送给模型或写入组件存储。
- **[MapKit](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)。** Apple 地图结果与对应地图一同展示，保留法律链接和标识。禁止独立导出、批量收集或长期缓存地图。只有用户主动选择当前位置时才请求定位。
- **[MusicKit](https://developer.apple.com/help/account/services/musickit/)。** 分别验证 App ID 的服务、授权、订阅和资料库可用性。仅限元数据、定位条目和管理歌单，不得获取音频或发起播放。

## 分开授权服务

身份可帮助选择账户。每项安装、服务和用途仍需独立连接和授权。在领域中，每次绑定只选择一条连接和对应资源根。登录与续期时复核已验证的主体，仅凭邮箱相同无法确认身份。暂停、撤权或更换根目录后，阻止旧的读取、审批和后台任务。

Google Drive 使用[专用网盘声明](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/v1/README.md#google-drive-services)。通用 [OAuth 配置](/zh/developers/oauth)和同步目录不能代替专用途径。协商 `service:1` 和 `driveView:1`，涉及本地传输时增加 `file:1`。支持分页的 OneDrive 视图也需要 `driveView:1`。旧版 OneDrive 声明沿用原要求。

- **人工视图。** 使用 `googledrive` 处理明确授权的项目。核对所选根目录、修订和导出格式。只选择文件不授予上传权限。创建副本后核对目标。
- **Agent。** 使用 `googledriveagent` 经 [Drive MCP 服务器](https://developers.google.com/workspace/drive/api/guides/configure-mcp-server)调用 `find`、`details` 和另行获批的 `extract`。检查[文件资格](https://developers.google.com/workspace/drive/api/guides/drive-mcp-server-file-eligibility)和服务端确认。摘录仅用于本次在主机上使用本地 MLX 模型执行的私密任务。禁止用于训练、共享缓存、检索索引或普通聊天记录，不可回退到云端。

两种用途分别使用获准的 Google 项目、客户端和授权，范围限定为 `openid` 和 `drive.file`。Agent 需要 AI 专用客户端、Drive API 和 Drive MCP API。核对管理员策略、分发、地区、配额及[保留条款](https://workspace.google.com/terms/ai-tools/)。技术信息仅按任务所需留存，自首次接收起最多 30 天。断开或撤权时清理受约束的数据和衍生资料。未经批准的入口保持不可用。

## 本地化 WebDAV 结果

将原生视图或小组件关联到 `webdav` 服务连接器，在操作的 `availability` 中声明对应的调用方（`view` 或 `widget`）。例如，先在 `component/locales/en.json` 中添加 `ui.kind.folder` 和 `ui.status.offline`，再翻译这两个标签。只使用[受支持的标签](/developers/components/permissions.md)，不带参数。缺少标签时保留原始值。文件名、标识符和提交的值保持不变。

上面的模板锁定了较早版本的 CLI。单独检查 WebDAV 标签时，请检出[已核验的工具版本](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/cli/test/drive-locales.test.mts)，在该仓库根目录运行 `node --test cli/test/drive-locales.test.mts`。WebDAV 测试会核对调用方限制，并验证含占位符的标签会被拒绝。
