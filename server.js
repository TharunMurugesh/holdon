import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleCheck } from './api/check.js';

const projectDir = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(projectDir, 'public');
const maxBodyBytes = 3 * 1024 * 1024; // room for one downscaled screenshot

// Static assets are small and fixed, so load them once at start-up.
const assetTypes = [
  ['index.html', 'text/html; charset=utf-8'],
  ['app.js', 'text/javascript; charset=utf-8'],
  ['rules.js', 'text/javascript; charset=utf-8'],
  ['styles.css', 'text/css; charset=utf-8'],
];
const assets = new Map(assetTypes.map(([name, type]) => [`/${name}`, { type, body: readFileSync(resolve(publicDir, name)) }]));
assets.set('/', assets.get('/index.html'));

const securityHeaders = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(self), geolocation=(self)',
  'strict-transport-security': 'max-age=31536000',
};

function sendJson(response, status, body, extra = {}) {
  response.writeHead(status, {
    ...securityHeaders,
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extra,
  });
  response.end(JSON.stringify(body));
}

/** Fixed-window, per-client limiter that protects the Gemini quota. */
export function createRateLimiter({ limit = 10, windowMs = 60_000, now = Date.now } = {}) {
  const hits = new Map();
  return (clientId) => {
    const time = now();
    const entry = hits.get(clientId);
    if (!entry || time - entry.start >= windowMs) {
      hits.set(clientId, { start: time, count: 1 });
      if (hits.size > 10_000) {
        for (const [id, value] of hits) if (time - value.start >= windowMs) hits.delete(id);
      }
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  };
}

function clientId(request) {
  // Railway sits behind a proxy; the first forwarded address is the client.
  const forwarded = request.headers['x-forwarded-for'];
  return (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) || request.socket.remoteAddress || 'unknown';
}

async function readJson(request, response) {
  if (!request.headers['content-type']?.toLowerCase().includes('application/json')) {
    sendJson(response, 415, { error: 'Send a JSON request.' });
    request.resume();
    return null;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      sendJson(response, 413, { error: 'Request is too large.' });
      return null;
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch {
    sendJson(response, 400, { error: 'Invalid JSON.' });
    return null;
  }
}

export function createApp({ check = handleCheck, allow = createRateLimiter() } = {}) {
  return createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/health' && request.method === 'GET') {
      return sendJson(response, 200, { status: 'ok' });
    }
    if (url.pathname === '/api/check') {
      if (request.method !== 'POST') return sendJson(response, 405, { error: 'Use POST' }, { allow: 'POST' });
      if (!allow(clientId(request))) {
        request.resume();
        return sendJson(response, 429, { error: 'Too many checks. Wait a minute and try again.' }, { 'retry-after': '60' });
      }
      const body = await readJson(request, response);
      if (body === null) return;
      const result = await check(body);
      return sendJson(response, result.status, result.body);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return sendJson(response, 405, { error: 'Method not allowed' });
    }
    const asset = assets.get(url.pathname);
    if (!asset) return sendJson(response, 404, { error: 'Not found' });
    response.writeHead(200, {
      ...securityHeaders,
      'content-type': asset.type,
      'cache-control': 'no-cache',
      'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    response.end(request.method === 'HEAD' ? undefined : asset.body);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createApp();
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    process.stdout.write(`Hold On running at http://localhost:${port} (AI: ${process.env.ANTHROPIC_API_KEY ? 'Claude on' : 'off, rules only - add ANTHROPIC_API_KEY to .env'})\n`);
  });
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => server.close(() => process.exit(0)));
  }
}
