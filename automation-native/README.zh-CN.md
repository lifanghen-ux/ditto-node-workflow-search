# Automation 原生工具循环

[English](README.md)

本目录整理本地 Automation 对照中使用的原生工具调用循环。`native-loop.mjs` 接收现有 runtime 和官方工具，调用 `runReactFlow`，保留系统指令、原生动作 schema、模型生成参数、最多 50 步和 25 分钟流程时限。工具观察通过 runtime 原有工具消息传递。

实验使用 `@codesoul-co/ditto` 0.1.2 和本目录的 `react-0.1.2.patch`：单轮动作超过 20 个时，在执行任何工具前拒绝整批，并对每个提议动作返回工具消息。入口在派发前核对包版本和打补丁后 `dist/runtime/react.js` 的 SHA-256。此独立参考入口不声称兼容其他运行时版本或默认 CLI。准备隔离环境时，按仓库批准的 npm 流程安装 `@codesoul-co/ditto@0.1.2`，检查并应用补丁，再核对文件哈希 `911b9725a13c13bab159a2a091b643a2e5b6c1bdf9014ea6f9ce10ee29947933`。本目录不会自动修改已安装依赖。

调用方负责创建和关闭独立官方任务世界、提供工具与模型 provider、执行最多 50 次模型派发和单请求 10 分钟的限制，以及保存快照和官方评分。`maxSteps` 不等于模型派发预算。本循环不实现这些外部责任；失败和未取得评分须与有效零分分开。

历史对照还使用了私有运行与恢复设施；准确交付参考入口的固定开发集结果为 11/36，来自两种本地运行路径，不能单独声称复现已有分数。可运行 `node --test automation-native/*.test.mjs` 检查确定性行为。

## 调用


```js
import { createAutomationTools, runNativeAutomation } from './automation-native/native-loop.mjs';

const adapter = createAutomationTools(officialTools);
const wrappedProvider = {
  ...provider,
  invoke(input, options) {
    adapter.markVisible(input);
    return provider.invoke(input, options);
  },
};
const runtime = api.createDitto({
  sandbox: { tools: adapter.tools.map(tool => tool.name) },
  workers: [
    api.createContextWorker({ policy: { maxInlineBytes: 1000000, maxItems: 1000000 } }),
    api.createInferWorker({ providers: { deepseek: wrappedProvider }, defaultProvider: 'deepseek', timeoutMs: 600000 }),
    api.createInteractionWorker({ tools: adapter.tools }),
  ],
});
try {
  await runNativeAutomation({
    api, runtime, task, model, tools: adapter.tools, providerName: 'deepseek',
    packageJsonPath: '/path/to/installed/package.json',
    reactPath: '/path/to/installed/dist/runtime/react.js',
  });
} finally {
  await runtime.close();
  adapter.dispose();
}
```

`api` 和 `runtime` 必须来自上述两个路径所对应的同一安装。文件校验无法证明任意注入对象确实来自这些文件。调用方须封装 provider，执行最多 50 次 HTTP 派发和单请求 10 分钟的限制，并记录运行是否因预算结束。

## 编码引用与结构化参数

`adapters.mjs` 的 `createAdapters` 包装现有 `base64_encode` 和 `api_fetch` 工具。启用 `reference: true` 时，成功编码生成实例内引用，只有对应工具回执出现在后续模型请求中才可消费；启用 `structured: true` 时，参数和请求体接收结构化值并在调用原工具前序列化一次。每个任务世界单独创建适配器，结束后调用 `dispose()`；包装模型入口，在每次调用前执行 `markVisible(input)`，并向运行时注册返回的工具。请求预算、世界生命周期和评分仍由调用方负责。引用匹配只保证编码字节，不证明权限或业务正确。提取文件已做确定性本地检查；历史分数来自私有实验入口，不能归为本提取模块的实测结果。

运行 `node --test automation-native/*.test.mjs`。

## 主题编码辅助函数

`encodeSubjectHeader(subject)` 接收单个未折行的主题值，返回 RFC 2047 表示。ASCII 保持不变；拒绝 CR/LF、已编码与非 ASCII 混合值及不能无损编码的 Unicode。构造邮件时在完整字节编码之前使用返回值；函数不读取或修改收件人和正文，仅作为显式工具提供，不会自动改写邮件。两份本地零模型模拟器反事实验证了头表示兼容性，不代表整题效果提升。

RP 参考入口要求在创建运行时之前调用 `createAutomationTools(tools)` 并注册返回的工具；每次 provider 调用前执行 `markVisible(input)`，世界结束时执行 `dispose()`。将同一组工具传给 `runNativeAutomation`；可选 `providerName` 默认 `deepseek`，宿主可显式注入。`encode_subject_header` 是构造邮件并完整编码前显式调用的主题工具，不会自动改写邮件。

Windows 上应用补丁时使用 `git -c core.autocrlf=false apply`，以保持已验证的 LF 运行时字节。

参考入口传入 temperature 和 token 上限；宿主 provider 须显式关闭 thinking 并核对实际请求参数。仅在隔离的 0.1.2 包根目录应用补丁，例如 `git -c core.autocrlf=false -C /absolute/path/to/isolated/package apply /absolute/path/to/automation-native/react-0.1.2.patch`；不要修改正常使用的 0.1.5 安装。

参见[工作流实验报告](REPORT.md)、[逐题对照](data/method-comparison.csv)和[工作流图](figures/workflows.png)。
