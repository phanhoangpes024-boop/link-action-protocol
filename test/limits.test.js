// Quotas that hold up when many people arrive from one address: the hosted MCP's own quota at LAP Motion, drafts
// capped per sender and built once, the hub secret sent only to trusted origins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createMotionApp } from '../motion/src/app.js';
import { DRAFTS_PER_SENDER } from '../motion/src/drafts.js';
import { openDb } from '../site/src/db.js';
import { createApp } from '../site/src/app.js';

const origin = 'https://motion.example';
const OPS = 'board:size=200/200;add:ellipse,name=Ball,at=100/100,size=40/40,fill=red';
const draft = (app, headers = {}) => app.request(origin + '/drafts', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '5.5.5.5', ...headers }, body: JSON.stringify({ ops: OPS }) });

test('drafts: one sender holds a few live drafts; the hub with its secret has its own larger quota', async () => {
  const app = createMotionApp({ origin, hubSecret: 'hub-secret-1234' });
  for (let i = 0; i < DRAFTS_PER_SENDER; i++) assert.equal((await draft(app)).status, 201, `draft ${i + 1}`);
  const over = await draft(app);
  assert.equal(over.status, 429);
  assert.match((await over.json()).error, /live drafts/);
  assert.equal((await draft(app, { 'x-forwarded-for': '6.6.6.6' })).status, 201, 'another sender is not blocked');
  // A wrong secret counts as the address it comes from; the right one gets the hub quota.
  assert.equal((await draft(app, { 'x-lap-hub': 'guess' })).status, 429);
  for (let i = 0; i < 12; i++) assert.equal((await draft(app, { 'x-lap-hub': 'hub-secret-1234' })).status, 201);
});

test('drafts: built once, the page, JSON and pictures reuse it', async () => {
  const app = createMotionApp({ origin });
  const { url } = await (await draft(app)).json();
  const path = new URL(url).pathname;
  for (const p of [path, path + '?lap=json', path + '/board.png']) assert.equal((await app.request(origin + p)).status, 200, p);
});

test('hosted MCP: the hub secret goes to trusted LAP origins only', async () => {
  const seen = [];
  const server = createServer((req, res) => {
    seen.push(req.headers['x-lap-hub'] ?? null);
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('hello');
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const site = `http://127.0.0.1:${server.address().port}`;
  try {
    const hub = (origins) => createApp({ db: openDb(':memory:'), config: { port: 0, dbPath: ':memory:', publicBaseUrl: 'https://hub.example', adminPassword: '', sessionSecret: 's', ipHeader: 'x-real-ip', captchaMax: 500, checkerAllowPrivate: true, recheckHours: 24, hubSecret: 'hub-secret-1234', hubOrigins: origins } });
    const read = (app) => app.request('/mcp/server', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'lap_read', arguments: { url: site + '/llms.txt' } } }) });
    assert.equal((await read(hub(['https://motion.linkactionprotocol.com']))).status, 200);
    assert.equal((await read(hub([site]))).status, 200);
    assert.deepEqual(seen, [null, 'hub-secret-1234']);
  } finally { server.close(); }
});
