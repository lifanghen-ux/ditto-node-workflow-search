import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runNativeAutomation, verifyNativeRuntime } from './native-loop.mjs';

test('rejects mismatched installed runtime before any model dispatch', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'native-loop-'));
  try {
    const packageJsonPath = join(dir, 'package.json');
    const reactPath = join(dir, 'react.js');
    await writeFile(packageJsonPath, JSON.stringify({ name: '@codesoul-co/ditto', version: '0.1.2' }));
    await writeFile(reactPath, 'unpatched');
    let calls = 0;
    await assert.rejects(runNativeAutomation({ api: { runReactFlow() { calls++; } }, packageJsonPath, reactPath }), /identity mismatch/);
    assert.equal(calls, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('requires an accessible package identity', async () => {
  await assert.rejects(verifyNativeRuntime('missing-package.json', 'missing-react.js'));
});
