---
title: '运行示例'
description: '运行本地技能、测试模拟处理器并检查可用的组件源码。'
---

## Writing 与 Observations

使用 Node.js 24.12 或更高版本。从[模板仓库](/zh/developers/getting-started)根目录进入 `.aides-tools/`，运行已锁定版本的 [components](https://github.com/Aides-Project/components) 示例。

```sh
node cli/index.mts validate examples/writing
node cli/index.mts inspect examples/observations
node cli/index.mts test examples/observations docs/cases.json
node --test cli/test/sdk.test.mts
```

[Writing](https://github.com/Aides-Project/components/tree/5e3d8703b6fb866105a1fd88a3a529104d2b8a6e/examples/writing) 仅包含一个技能。[Observations](https://github.com/Aides-Project/components/tree/5e3d8703b6fb866105a1fd88a3a529104d2b8a6e/examples/observations) 组合了数据集、模拟 HTTP 和脚本。契约测试使用固定数据。不要用 Node 运行不受信脚本。

将 `AIDES_DESKTOP` 设为本地构建的 AidesDesktop 调试程序绝对路径，在隔离会话预览原生页面。

```sh
node cli/index.mts preview examples/observations views/history.json normal docs/preview.json
```

关闭预览，依次用 empty、error 和 denied 替换 normal 后重试。若无法预览，请核对程序和路径。

## 读取本地数据集

按[创建第一个技能](/zh/developers/getting-started)设置 `AIDES_DEBUG_SERVER`。在同一工具目录里打包 Observations，只请求本地历史记录读取操作。

```sh
node cli/index.mts package examples/observations
printf '%s\n' '{"connector":"station","kind":"view","page":"history","operation":"history","input":{"limit":20}}' > dist/history.json
node cli/isolated.mts dist/observations-1.0.1.zip dist/history.json
```

确认结果含 `"read":"history"`、`"retained":true` 和 `"uninstalled":true`。工具会在清理临时工作区前确认卸载后仍保留数据集。要演练升级，可把上一个通过校验的 ZIP 作为 `isolated.mts` 的第三个参数。两个包旁边都要保留相应的校验文件。

## 校验宿主 v1 操作

按[设置指南](/zh/developers/getting-started)使用[这个模板版本](https://github.com/Aides-Project/template-comp-repo/tree/a6e008467daf4a0f7141e215424cc0e2574b936cc8c72ee933d45dfb81dd2cf5)及其锁定的 CLI。宿主示例需要 Aides 0.8.0 或更高版本才能安装。以下命令在模板根目录离线执行。

```sh
node "$AIDES_COMPONENT_CLI" inspect examples/host/component
node "$AIDES_COMPONENT_CLI" test examples/host/component examples/host/contracts.json
node "$AIDES_COMPONENT_CLI" package examples/host/component dist/host
node "$AIDES_COMPONENT_CLI" verify dist/host/*.zip dist/host/*.sha256
```

检查 `hostOperations` 中是否只有一项 `file.read`，并确认通过 12 个用例。视图或本地 Agent 可请求包含摘要的元数据。示例使用合成句柄，不传输文件正文。实测时另行授权列举操作，使用该操作为相同调用方、绑定和设备返回的句柄。[核对权限](/zh/developers/reference)并撤权，确认再次读取失败。

## Library 与 Finance

按各仓 README 检出工具并打包。只在隔离的调试宿主中测试校验通过的 ZIP。

- [Library](https://github.com/Aides-Project/comp-library) 把文档集合连接到搜索视图。导入合成文本文件，搜索独特的短语并核对来源位置。
- [Finance](https://github.com/Aides-Project/comp-finance) 在审批前提供 CSV 预览。使用 README 中的样例，在导入一次后再次预览，检查重复条数再决定是否继续保存。
