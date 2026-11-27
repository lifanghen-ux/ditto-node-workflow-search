/** Return an RFC 2047 representation of one unfolded Subject value. */
export function encodeSubjectHeader(subject) {
  if (typeof subject !== 'string') throw new TypeError('Expected a Subject string');
  if (/[\r\n]/.test(subject)) throw new Error('Subject must not contain CR or LF');
  if (/^[\x00-\x7f]*$/.test(subject)) return subject;
  if (/=\?[^?]+\?[bq]\?/i.test(subject)) throw new Error('Mixed encoded and non-ASCII Subject is not supported');
  const words = [];
  let part = '';
  for (const char of subject) {
    if (Buffer.byteLength(part + char, 'utf8') > 42) {
      words.push(part);
      part = '';
    }
    part += char;
  }
  if (part) words.push(part);
  const encoded = words.map(word => `=?UTF-8?B?${Buffer.from(word, 'utf8').toString('base64')}?=`).join(' ');
  const roundtrip = words.map(word => Buffer.from(word, 'utf8').toString('utf8')).join('');
  if (roundtrip !== subject) throw new Error('Subject cannot be encoded losslessly');
  return encoded;
}
