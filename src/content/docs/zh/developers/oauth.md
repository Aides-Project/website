---
title: 'OAuth 服务配置'
description: '离线核对仅限视图调用的 OAuth v1 读取操作，在隔离工作区测试授权范围。'
---

**开发预览。** 示例从模拟服务读取一条标题。Aides 0.8.0 是[宿主 v1 格式](/zh/developers/reference)的最低版本，仅凭版本号无法判断是否支持 OAuth v1。实际读取还要求客户端与工作区主机均支持该协议，且服务有受信任、已启用的配置。缺少支持时请先核对兼容性，切勿改用手填令牌或通用 HTTP 请求。

## 声明一项读取操作

使用独立的连接器。[模板中的可选示例](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039/examples/oauth)将清单中的连接器条目和连接 ID 都设为服务 ID `demo`。连接只声明核准的 API 来源。将 `items` 操作的 `execution` 字段设为以下内容。

```json
{
  "adapter": "host",
  "version": 1,
  "capability": "service",
  "action": "read",
  "profile": { "id": "oauth.demo" }
}
```

- 用 `oauth.<id>` 引用已审核的配置。只声明一个资源，ID 为 `service`，类型为 `resource`。将 `resources` 设为 `["service"]`，`effects` 设为 `["read", "outbound"]`，`availability` 设为 `["view"]`。
- 在视图中声明依赖 `connector:demo`。用户点按**读取标题**时仅传入 `{}`。输出对象只能包含一个必填的字符串字段 `title`。服务配置限定 HTTPS GET 路径、作用域及允许返回的字段。视图不能提供请求头或选择其他路径。
- 将英文源文案放在 `locales/en.json`，检查简体中文显示和英文回退。打开视图或切换语言都不应发起请求。

## 离线检查示例

使用 Node.js 24.12 或更高版本。在新目录中检出此处指定的[模板提交](https://github.com/Aides-Project/template-comp-repo/tree/571b359ac7f080bb276dd09f1c442a86bb52ce3d2a5d1bc78c037689bbb60039)。从其根目录按[工具配置步骤](/zh/developers/getting-started)将 `.aides-tools/` 固定到该模板指定的提交，再在同一根目录运行以下检查。

```sh
cli=.aides-tools/cli/index.mts
demo=examples/oauth/component
fixtures=.aides-tools/conformance/oauth
node "$cli" validate "$demo"
node "$cli" test "$demo" examples/oauth/contracts.json
node "$cli" oauth "$fixtures/payload.json" "$demo" "$fixtures/source.json"
node "$cli" package "$demo" dist/oauth
zip=dist/oauth/demo-1.0.0.zip
node "$cli" verify "$zip" "$zip.sha256"
node "$cli" oauth "$fixtures/payload.json" "$zip" "$fixtures/source.json"
```

应通过十个契约用例，目录和 ZIP 均应返回 `"matches": ["demo"]`。离线 `oauth` 命令只检查结构和来源是否一致，不能验签、登记服务或授权。若不匹配，请对照独立提供的来源记录和配置，核对 ID、API 来源及声明的字段。无需示例时，可一并移除 `examples/oauth/` 和 `test/oauth.test.mjs`。

## 核对受信交付

服务配置和来源记录均放在 ZIP 之外。主机将官方签名目录中的安装实例与单独签名的 OAuth 快照比对，检查快照有效期和修订历史，并核对组件、仓库及所有者身份、连接器与操作。v1 主机只接受 `minimumCapability` 为 `1` 且已启用的配置。Fork、本地导入或使用相同域名的服务都不能继承授权。网站无法登记服务。

改写示例前，请阅读 [OAuth v1 契约](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/specifications/oauth/v1/README.md)。使用已登记的桌面公开客户端，支持 S256 PKCE、回环回调、签发方与账户身份核验、单一最小读取作用域、刷新令牌轮换和撤销。需要共享密钥或特殊身份校验的服务须单独接入。未登记的服务应保持不可用。

## 测试工作区授权

用已验包的 ZIP 建立[隔离签名镜像](https://github.com/Aides-Project/components/blob/f1d1bbafa0307138d68067121f5e02eb0ff8376d/registry/README.md#exercise-the-oauth-mirror-offline)，搭配临时工作区和模拟服务测试。示例未在真实服务登记。

1. 从测试目录安装。在已配对的 Mac 上发起登录，用这台 Mac 的浏览器完成授权。只有发起设备可以交回本次回调。工作区主机兑换授权码并保管凭据。回调链接和令牌不得进入组件、日志或模型输入。
2. 在一个领域内为该安装实例选择测试账户，将 `service` 绑定到 `demo`。先点按**读取标题**，授予读取权限后再试一次。只有第二次应显示标题。确认另一个未授权领域仍无法读取。
3. 从同一工作区内另一台授权仍有效的设备撤销该领域绑定，确认再次读取失败。断开一条连接会影响其所有绑定。断开整个账户会影响它的所有连接。移除设备会终止该设备未完成的登录，其他有效设备仍可管理已建立的工作区连接。

快照过期或配置撤回时，停止读取并检查是否有更新的可信修订。目标地址或作用域改变后须重新授权。只改显示名称应保留原授权。
