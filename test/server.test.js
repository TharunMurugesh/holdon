import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, createRateLimiter } from '../server.js';

let server;
let base;
before(async () => {
  const fakeCheck = async (body) => ({ status: 200, body: { level: 'danger', echo: body.text } });
  server = createApp({ check: fakeCheck, allow: createRateLimiter({ limit: 3 }) });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (body, type = 'application/json') =>
  fetch(`${base}/api/check`, { method: 'POST', headers: { 'content-type': type, 'x-forwarded-for': '10.0.0.1' }, body });

test('health check responds ok', async () => {
  const response = await fetch(`${base}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('serves the app with a strict content security policy', async () => {
  const response = await fetch(`${base}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(await response.text(), /Hold On/);
});

test('unknown paths and path traversal return 404', async () => {
  assert.equal((await fetch(`${base}/server.js`)).status, 404);
  assert.equal((await fetch(`${base}/../package.json`)).status, 404);
});

test('API rejects wrong method, wrong content type and bad JSON', async () => {
  const get = await fetch(`${base}/api/check`);
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  assert.equal((await post('text=hi', 'text/plain')).status, 415);
  assert.equal((await post('{not json')).status, 400);
});

test('API rejects oversized bodies', async () => {
  const limiter = createApp({ check: async () => ({ status: 200, body: {} }) });
  await new Promise((done) => limiter.listen(0, '127.0.0.1', done));
  const response = await fetch(`http://127.0.0.1:${limiter.address().port}/api/check`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'x'.repeat(4 * 1024 * 1024) }),
  });
  assert.equal(response.status, 413);
  limiter.close();
});

test('rate limiter blocks a client after the limit', async () => {
  const fresh = createApp({ check: async () => ({ status: 200, body: {} }), allow: createRateLimiter({ limit: 2 }) });
  await new Promise((done) => fresh.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${fresh.address().port}/api/check`;
  const send = () => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' }, body: '{"text":"hi"}' });
  assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 200);
  const blocked = await send();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '60');
  fresh.close();
});

test('rate limiter window resets', () => {
  let clock = 0;
  const allow = createRateLimiter({ limit: 1, windowMs: 1000, now: () => clock });
  assert.equal(allow('a'), true);
  assert.equal(allow('a'), false);
  assert.equal(allow('b'), true);
  clock = 1000;
  assert.equal(allow('a'), true);
});
