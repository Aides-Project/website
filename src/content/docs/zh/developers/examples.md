---
title: '运行示例'
description: '运行本地技能、测试模拟处理器并检查可用的组件源码。'
---

## Writing 与 Observations

克隆 [components](https://github.com/Aides-Project/components)，在仓库根目录使用 Node.js 24.12 或更高版本运行以下命令。

```sh
node cli/index.mts validate examples/writing
node cli/index.mts inspect examples/observations
node cli/index.mts test examples/observations docs/cases.json
node --test cli/test/sdk.test.mts
```

[Writing](https://github.com/Aides-Project/components/tree/main/examples/writing) 仅包含一个技能。[Observations](https://github.com/Aides-Project/components/tree/main/examples/observations) 组合了数据集、模拟 HTTP 和脚本。契约测试使用固定数据。不要用 Node 运行不受信脚本。

将 `AIDES_DESKTOP` 设为本地构建的 AidesDesktop 调试程序绝对路径，在隔离会话预览原生页面。

```sh
node cli/index.mts preview examples/observations views/history.json normal docs/preview.json
```

关闭预览，依次用 empty、error 和 denied 替换 normal 后重试。若无法预览，请核对程序和路径。

## Library 与 Finance

按各仓 README 检出工具并打包。将验证后的 ZIP 导入隔离工作区。

- [Library](https://github.com/Aides-Project/comp-library) 把文档集合连接到搜索视图。导入合成文本文件，搜索独特的短语并核对来源位置。
- [Finance](https://github.com/Aides-Project/comp-finance) 在审批前提供 CSV 预览。使用 README 中的样例，在导入一次后再次预览，检查重复条数再决定是否继续保存。
