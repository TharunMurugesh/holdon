import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assess, matchText, complaintDraft } from '../public/rules.js';
import handler, { check, redact } from '../api/check.js';

const reply = (level) => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ level, reason: 'r' }) }] } }] }) });
const scam = 'This is CBI. You are under arrest. Do not tell anyone and transfer money to a safe account.';

test('digital arrest script is danger', () => assert.equal(assess(matchText(scam)).level, 'danger'));
test('no signs is never called safe', () => assert.equal(assess(matchText('my friend called about lunch')).level, 'unsure'));
test('single weak sign is caution', () => assert.equal(assess(['authority']).level, 'caution'));
test('model cannot lower the rule level', async () => assert.equal((await check(scam, { key: 'k', fetcher: reply('unsure') })).level, 'danger'));
test('model can raise the level', async () => assert.equal((await check('hello', { key: 'k', fetcher: reply('danger') })).level, 'danger'));
test('model failure falls back to rules', async () => assert.equal((await check(scam, { key: 'k', fetcher: async () => { throw new Error('down'); } })).source, 'rules'));
test('numbers are redacted', () => assert.ok(!redact('otp 482913 card 4111 1111 1111 1111').match(/\d{4}/)));
test('draft marks missing fields', () => assert.match(complaintDraft({}), /\[not known\]/));
test('handler rejects bad input', async () => {
  let code; const res = { setHeader() {}, status(c) { code = c; return this; }, json() {} };
  await handler({ method: 'POST', body: { text: '' } }, res); assert.equal(code, 400);
  await handler({ method: 'GET' }, res); assert.equal(code, 405);
});
