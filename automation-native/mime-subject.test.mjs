import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeSubjectHeader } from './mime-subject.mjs';

test('ASCII Subject remains identical', () => {
  assert.equal(encodeSubjectHeader('Hello'), 'Hello');
});
test('Unicode and long Subject values round trip within encoded-word limits', () => {
  for (const subject of ['日报 — 内容', 'Hello 🌟', '日报 — 内容'.repeat(15)]) {
    const encoded = encodeSubjectHeader(subject);
    const decoded = [...encoded.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)].map(x => Buffer.from(x[1], 'base64').toString('utf8')).join('');
    assert.equal(decoded, subject);
    for (const word of encoded.split(' ')) assert.ok(word.length <= 75);
  }
});
test('rejects injection and ambiguous or lossy values', () => {
  for (const subject of ['a\r\nBcc: other@example.test', '=?UTF-8?B?YQ==?= —', '\ud800']) {
    assert.throws(() => encodeSubjectHeader(subject));
  }
});
