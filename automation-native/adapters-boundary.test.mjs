import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAdapters } from './adapters.mjs';

const makeTools = (encode, fetch) => [
  { name: 'base64_encode', inputSchema: { properties: {} }, execute: encode },
  { name: 'api_fetch', inputSchema: { properties: {} }, execute: fetch },
];
const send = ref => ({ method: 'POST', url: 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', params: null, body: {}, encoded_raw_ref: ref });

test('references remain local and expire on dispose', async () => {
  const tools = makeTools(async a => ({ status: 'success', content: Buffer.from(a.text).toString('base64url') }), async () => ({ status: 'success' }));
  const first = createAdapters({ tools, reference: true, structured: true });
  const second = createAdapters({ tools, reference: true, structured: true });
  const receipt = JSON.parse((await first.tools[0].execute({ text: 'draft' })).content);
  const input = { messages: [{ role: 'tool', content: JSON.stringify(receipt), metadata: { name: 'base64_encode', actionRequestId: 'call' } }] };
  first.markVisible(input);
  second.markVisible(input);
  assert.equal((await second.tools[1].execute(send(receipt.encoded_ref))).status, 'failed');
  first.dispose();
  assert.equal((await first.tools[1].execute(send(receipt.encoded_ref))).status, 'failed');
});

test('failed encoding is not registered and underlying exceptions propagate', async () => {
  const tools = makeTools(async () => ({ status: 'failed', content: 'failed' }), async () => { throw new Error('world failure'); });
  const adapter = createAdapters({ tools, reference: true, structured: true });
  assert.equal((await adapter.tools[0].execute({ text: 'x' })).status, 'failed');
  assert.equal(adapter.refs.size, 0);
  await assert.rejects(adapter.tools[1].execute({ method: 'GET', url: 'https://example.test', params: null, body: null }), /world failure/);
});
