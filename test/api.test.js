import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, handleCheck, redact } from '../api/check.js';

function fakeGemini({ level, signals }) {
  return async (_url, options) => {
    const sent = JSON.parse(options.body);
    const submittedText = sent.contents[0].parts[0].text;
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ level, signals }) }] } }] }),
      submittedText,
    };
  };
}

test('redaction removes 4+ digit runs, including spaces and hyphens', () => {
  const redacted = redact('PIN 1234, OTP 12 34, code 12-34, longer 123456');
  assert.doesNotMatch(redacted, /\d/);
});

test('redaction removes email and UPI identifiers', () => {
  const redacted = redact('email person@example.com; UPI user@okaxis');
  assert.doesNotMatch(redacted, /person@example\.com|user@okaxis/);
});

test('rule result survives Gemini failure', async () => {
  const result = await check('I will arrest you and you must send money', {
    key: 'test-key', fetcher: async () => { throw new Error('offline'); },
  });
  assert.equal(result.level, 'danger');
  assert.equal(result.source, 'rules');
});

test('Gemini cannot lower the rules result', async () => {
  const result = await check('Send money now', { key: 'test-key', fetcher: fakeGemini({ level: 'unsure', signals: [] }) });
  assert.equal(result.level, 'danger');
});

test('signal implied risk raises a mismatched AI level', async () => {
  const result = await check('A harmless phrase', { key: 'test-key', fetcher: fakeGemini({ level: 'unsure', signals: ['moneyDemand'] }) });
  assert.equal(result.level, 'danger');
  assert.deepEqual(result.reasons, ['moneyDemand']);
});

test('signal-free AI Danger sets its fixed-message flag', async () => {
  const result = await check('A harmless phrase', { key: 'test-key', fetcher: fakeGemini({ level: 'danger', signals: [] }) });
  assert.equal(result.level, 'danger');
  assert.equal(result.aiStrongWithoutSignals, true);
});

test('malformed AI signals are filtered and malformed levels fall back', async () => {
  const filtered = await check('No warning signs', { key: 'test-key', fetcher: fakeGemini({ level: 'unsure', signals: ['claimedAuthority', 'bogus'] }) });
  assert.deepEqual(filtered.reasons, ['claimedAuthority']);
  const fallback = await check('No warning signs', { key: 'test-key', fetcher: fakeGemini({ level: 'safe', signals: [] }) });
  assert.equal(fallback.source, 'rules');
});

test('check handler rejects empty, non-string and over-length input', async () => {
  assert.equal((await handleCheck({ text: '' })).status, 400);
  assert.equal((await handleCheck({ text: 1234 })).status, 400);
  assert.equal((await handleCheck({ text: 'x'.repeat(2001) })).status, 400);
});
