# Native Automation loop

[中文](README.zh-CN.md)

This directory captures the native tool-calling loop used in the local Automation comparison. `native-loop.mjs` accepts an existing runtime and official tools and delegates to `runReactFlow`. It preserves the system instruction, native action schemas, model generation settings, 50-step limit and 25-minute workflow limit. Tool observations are returned through the runtime's normal tool messages.

The experiment used `@codesoul-co/ditto` 0.1.2 with the supplied `react-0.1.2.patch`: batches over 20 actions are rejected before any tool action, with a tool response for each proposed action. The entry checks both package version and the SHA-256 of the patched `dist/runtime/react.js` before dispatch. This standalone reference does not claim compatibility with other runtime versions or the default CLI. To prepare an isolated environment, install `@codesoul-co/ditto@0.1.2` using the repository's approved npm workflow, inspect and apply the patch there, and verify the resulting file hash `911b9725a13c13bab159a2a091b643a2e5b6c1bdf9014ea6f9ce10ee29947933`. This package does not modify installed dependencies automatically.

The caller must create and close an independent official task world, provide its tools and provider, enforce the 50 provider-dispatch limit and 10-minute per-request deadline, and capture snapshots and official grading. `maxSteps` is not a provider-dispatch budget. Failures and incomplete grading must remain distinct from valid zero scores. These external responsibilities are not implemented by this loop.

The historical comparison also used private execution and recovery infrastructure; the exact delivery reference scored 11/36 on the fixed development set across two local execution routes; it does not by itself reproduce the historical scores. Run the local deterministic checks with `node --test automation-native/*.test.mjs`.

## Invocation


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

`api` and `runtime` must come from the same installation identified by the two paths. The file check cannot establish that an arbitrary injected object actually comes from those files. The caller must wrap its provider to enforce the 50 HTTP-dispatch and 10-minute request limits and record whether a budget ended the run.

## Reference and structured parameters

`createAdapters` in `adapters.mjs` wraps the existing `base64_encode` and `api_fetch` tools. With `reference: true`, a successful encoding produces a per-instance reference that can be used only after its matching tool receipt is visible in a later model request. With `structured: true`, params and body accept structured values and are serialized once before the original tool receives them. Create an adapter per task world and call `dispose()` afterwards. Wrap the provider so that `markVisible(input)` is called immediately before each invocation; register the returned tools with the runtime. The caller remains responsible for request budgets, world lifecycle and grading. A matching reference preserves encoded bytes; it does not establish authorization or business correctness. These extracted files have deterministic local checks; historical scores were measured with the private experiment entry, not this extracted module.

Run `node --test automation-native/*.test.mjs`.

## Subject encoding helper

`encodeSubjectHeader(subject)` returns an RFC 2047 representation of a single unfolded Subject value. ASCII is unchanged; CR/LF, mixed encoded/non-ASCII values, and lossy Unicode are rejected. Use the returned value when constructing a message before encoding its complete bytes; the helper does not inspect or change recipients or body. The helper is exposed as an explicit tool; it does not automatically rewrite messages. Local zero-model simulator counterfactuals showed a header compatibility effect on two messages; they do not establish task-level improvement.

The RP reference requires `createAutomationTools(tools)` before creating the runtime: register its returned tools, call `markVisible(input)` on each provider invocation, and call `dispose()` on world exit. Pass the same returned tools to `runNativeAutomation`; the optional `providerName` defaults to `deepseek` and may be explicitly injected by the host. The explicit `encode_subject_header` tool converts a supplied Subject before constructing and base64-encoding a message; it does not automatically rewrite emails.

On Windows, apply the patch with `git -c core.autocrlf=false apply` to preserve the verified LF runtime bytes.

The reference passes temperature and token limit; the host provider must explicitly disable thinking and verify the actual request parameters. Apply the patch only to an isolated 0.1.2 package root, for example `git -c core.autocrlf=false -C /absolute/path/to/isolated/package apply /absolute/path/to/automation-native/react-0.1.2.patch`. Do not patch the normal 0.1.5 installation.

See the [Chinese workflow experiment report](REPORT.md), [per-task comparison](data/method-comparison.csv), and [workflow figure](figures/workflows.png).
