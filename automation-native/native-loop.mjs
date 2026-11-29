import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createAdapters } from './adapters.mjs';
import { encodeSubjectHeader } from './mime-subject.mjs';

export const nativeInstruction = 'Complete the original task using the official tools. Use native tool calls for api_search, api_fetch and base64_encode. For api_search supply an integer top_k. For api_fetch always supply method, url, params and body; use actual null for absent params/body, otherwise JSON-encoded strings. Discover endpoint contracts using api_search. Use returned observations for the next decision. Do not claim completion without performing required actions. After completing the requested changes, respond with a final answer without tool calls.';
const expectedRuntimeSha256 = '911b9725a13c13bab159a2a091b643a2e5b6c1bdf9014ea6f9ce10ee29947933';

/** Require the exact runtime used for the batch-action protocol. No files are modified. */
export async function verifyNativeRuntime(packageJsonPath, reactPath) {
  const pkg = JSON.parse(await readFile(packageJsonPath, 'utf8'));
  const sha = createHash('sha256').update(await readFile(reactPath)).digest('hex');
  if (pkg.name !== '@codesoul-co/ditto' || pkg.version !== '0.1.2' || sha !== expectedRuntimeSha256)
    throw new Error('Native runtime identity mismatch: expected patched @codesoul-co/ditto 0.1.2');
}

/** Run the native decision loop with the supplied runtime, tools and provider. */
export async function runNativeAutomation({ api, runtime, task, model, tools, packageJsonPath, reactPath, providerName = 'deepseek' }) {
  await verifyNativeRuntime(packageJsonPath, reactPath);
  return api.runReactFlow(runtime, {
    messages: [{ role: 'system', content: nativeInstruction.replace('otherwise JSON-encoded strings', 'otherwise use the parameter types in the tool schema') + '\n' + rpInstructions }, { role: 'user', content: task.prompt }],
    model: { provider: providerName, model },
    generation: { temperature: 0, maxTokens: 393216 },
    actions: tools.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, target: { kind: 'tool', toolName: t.name } })),
    constraints: { maxSteps: 50, maxActionCalls: Number.MAX_SAFE_INTEGER, timeoutMs: 1500000 },
    metadata: { taskId: task.id, stage: 'automation-native-react' },
  }, { timeoutMs: 1500000 });
}

/** Construct task-local RP tools and the explicitly invoked Subject helper. */
export function createAutomationTools(tools, record) {
  const adapter = createAdapters({ tools, reference: true, structured: true, record });
  const subjectTool = {
    name: 'encode_subject_header',
    description: 'Encode an explicit Subject value as RFC 2047 before constructing and base64-encoding an email.',
    inputSchema: { type: 'object', properties: { subject: { type: 'string' } }, required: ['subject'], additionalProperties: false },
    validate() {},
    async execute({ subject }) {
      try { return { status: 'success', content: JSON.stringify({ subject: encodeSubjectHeader(subject) }) }; }
      catch (error) { return { status: 'failed', content: String(error), error: { code: 'INVALID_SUBJECT', message: String(error) } }; }
    },
  };
  return { ...adapter, tools: [...adapter.tools, subjectTool] };
}

export const rpInstructions = `For Gmail messages.send, after base64_encode returns encoded_ref in a tool receipt, you may pass that encoded_raw_ref on api_fetch with body representing an object without raw, using the declared body type. Each reference is available only after its encoding receipt appears in a later decision; otherwise pass literal raw normally.\nFor api_fetch, pass params as an object or null and body as a JSON value or null. The adapter serializes each non-null value once; do not serialize objects yourself.\nUse encode_subject_header on the Subject value before constructing and base64-encoding an email when needed.`;
