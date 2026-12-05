import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, handleCheck, redact, sanitize } from '../api/check.js';

// A stand-in for the Anthropic client that records what it was sent.
function fakeClaude(result, { stopReason = 'end_turn' } = {}) {
  const calls = [];
  return {
    calls,
    beta: {
      messages: {
        create: async (request) => {
          calls.push(request);
          if (result instanceof Error) throw result;
          return { stop_reason: stopReason, content: [{ type: 'text', text: JSON.stringify(result) }] };
        },
      },
    },
  };
}
const ai = (overrides = {}) => ({
  level: 'unsure', signals: [], score: 5, impersonating: 'none', highlights: [], summary: '', ...overrides,
});

test('redaction removes 4+ digit runs, including spaces and hyphens', () => {
  assert.doesNotMatch(redact('PIN 1234, OTP 12 34, code 12-34, longer 123456'), /\d/);
});

test('redaction removes email and UPI identifiers', () => {
  assert.doesNotMatch(redact('email person@example.com; UPI user@okaxis'), /person@example\.com|user@okaxis/);
});

test('text is redacted and wrapped as untrusted before it reaches Claude', async () => {
  const client = fakeClaude(ai());
  await check('My OTP is 482913, mail me at a@b.com', { client });
  const sent = client.calls[0].messages[0].content.at(-1).text;
  assert.doesNotMatch(sent, /482913|a@b\.com/);
  assert.match(sent, /<untrusted>/);
  assert.equal(client.calls[0].output_config.format.type, 'json_schema');
});

test('rule result survives a Claude failure', async () => {
  const result = await check('I will arrest you and you must send money', { client: fakeClaude(new Error('offline')) });
  assert.equal(result.level, 'danger');
  assert.equal(result.source, 'rules');
  assert.ok(result.score >= 80);
});

test('a refusal or truncated answer falls back to rules', async () => {
  const result = await check('Send money now', { client: fakeClaude(ai(), { stopReason: 'refusal' }) });
  assert.equal(result.source, 'rules');
  assert.equal(result.level, 'danger');
});

test('Claude cannot lower the rules result or the score floor', async () => {
  const result = await check('Send money now', { client: fakeClaude(ai({ level: 'unsure', score: 0 })) });
  assert.equal(result.level, 'danger');
  assert.ok(result.score >= 80);
});

test('signal implied risk raises a mismatched AI level', async () => {
  const result = await check('A harmless phrase', { client: fakeClaude(ai({ signals: ['moneyDemand'] })) });
  assert.equal(result.level, 'danger');
  assert.deepEqual(result.reasons, ['moneyDemand']);
});

test('signal-free AI Danger sets its fixed-message flag', async () => {
  const result = await check('A harmless phrase', { client: fakeClaude(ai({ level: 'danger', score: 90 })) });
  assert.equal(result.level, 'danger');
  assert.equal(result.aiStrongWithoutSignals, true);
});

test('AI highlights and impersonation are returned for the UI', async () => {
  const highlights = [{ quote: 'You are under digital arrest', tactic: 'legalThreat', explanation: 'Digital arrest does not exist.' }];
  const result = await check('CBI says you are under digital arrest', {
    client: fakeClaude(ai({ level: 'danger', score: 97, impersonating: 'cbi', highlights, summary: 'A fake CBI scam.' })),
  });
  assert.equal(result.source, 'ai+rules');
  assert.equal(result.impersonating, 'cbi');
  assert.equal(result.score, 97);
  assert.deepEqual(result.highlights, highlights);
});

test('sanitize drops unknown tactics, clamps the score and caps highlights', () => {
  const many = Array.from({ length: 9 }, () => ({ quote: 'pay now', tactic: 'urgency', explanation: 'x'.repeat(500) }));
  const clean = sanitize(ai({ score: 400, impersonating: 'martians', highlights: [...many, { quote: 'q', tactic: 'bogus', explanation: 'e' }] }));
  assert.equal(clean.score, 100);
  assert.equal(clean.impersonating, 'none');
  assert.equal(clean.highlights.length, 5);
  assert.ok(clean.highlights.every((h) => h.tactic === 'urgency' && h.explanation.length <= 220));
});

test('malformed AI levels fall back to rules', async () => {
  const result = await check('No warning signs', { client: fakeClaude(ai({ level: 'safe' })) });
  assert.equal(result.source, 'rules');
});

test('a screenshot is sent to Claude as an image block', async () => {
  const client = fakeClaude(ai({ level: 'caution', score: 60 }));
  const response = await handleCheck({ image: 'data:image/png;base64,iVBORw0KGgo=' }, { client });
  assert.equal(response.status, 200);
  const [imageBlock] = client.calls[0].messages[0].content;
  assert.equal(imageBlock.type, 'image');
  assert.equal(imageBlock.source.media_type, 'image/png');
});

test('check handler rejects bad input', async () => {
  assert.equal((await handleCheck({ text: '' })).status, 400);
  assert.equal((await handleCheck({ text: 1234 })).status, 400);
  assert.equal((await handleCheck({ text: 'x'.repeat(2001) })).status, 400);
  assert.equal((await handleCheck({ image: 'data:text/html;base64,PGI+' })).status, 400);
  assert.equal((await handleCheck({ image: 'https://evil.example/x.png' })).status, 400);
});

test('without an API key, the rules still answer', async () => {
  const result = await check('CBI officer says digital arrest', { client: null });
  assert.equal(result.source, 'rules');
  assert.equal(result.level, 'danger');
});
