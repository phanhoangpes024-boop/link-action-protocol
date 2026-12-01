// LAP MCP hosted at /mcp/server: MCP Streamable HTTP with JSON answers, the same tools minus the key store, and
// the directory's SSRF rules on every request it makes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../site/src/db.js';
import { createApp } from '../site/src/app.js';
import { fixtureServer, siteHandler, goodManifest } from './helpers.js';

function hub(allowPrivate) {
  const config = { port: 0, dbPath: ':memory:', publicBaseUrl: 'https://hub.example', adminPassword: '', sessionSecret: 's', ipHeader: 'x-real-ip', captchaMax: 500, checkerAllowPrivate: allowPrivate, recheckHours: 24 };
  return createApp({ db: openDb(':memory:'), config });
}
let n = 0;
const rpc = async (app, body, headers = {}) => {
  const res = await app.request('/mcp/server', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-real-ip': '7.7.7.7', ...headers }, body: JSON.stringify(body) });
  return { res, json: res.status === 202 ? null : await res.json() };
};
const call = (app, name, args) => rpc(app, { jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } });

test('hosted MCP: initialize, tools without a key store, notifications and errors', async () => {
  const app = hub(false);
  const init = await rpc(app, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
  assert.equal(init.res.status, 200);
  assert.equal(init.res.headers.get('access-control-allow-origin'), '*');
  assert.equal(init.json.result.protocolVersion, '2025-06-18');
  assert.match(init.json.result.instructions, /keeps no keys/);
  assert.equal((await rpc(app, { jsonrpc: '2.0', method: 'notifications/initialized' })).res.status, 202);
  const tools = (await rpc(app, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json.result.tools.map((t) => t.name);
  assert.deepEqual(tools, ['lap_site', 'lap_read', 'lap_check', 'lap_draft', 'lap_preview', 'lap_post', 'lap_undo']);
  assert.match((await call(app, 'lap_key', { action: 'list' })).json.result.content[0].text, /Unknown tool/);
  assert.equal((await rpc(app, { jsonrpc: '2.0', id: 3, method: 'nope' })).json.error.code, -32601);
  const batch = await rpc(app, [{ jsonrpc: '2.0', id: 4, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }]);
  assert.deepEqual(batch.json, [{ jsonrpc: '2.0', id: 4, result: {} }]);
  assert.equal((await app.request('/mcp/server')).status, 405);
  const bad = await app.request('/mcp/server', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nope' });
  assert.equal(bad.status, 400);
});

test('hosted MCP: private addresses are refused (SSRF), public sites are read', async () => {
  const web = await fixtureServer(siteHandler((o) => goodManifest(o)));
  try {
    const closed = hub(false);
    for (const url of [web.origin, 'http://127.0.0.1:1/', 'https://169.254.169.254/latest/meta-data']) {
      const r = (await call(closed, 'lap_read', { url })).json.result;
      assert.equal(r.isError, true, url);
      assert.match(r.content[0].text, /https|private|port/i, url);
    }
    // With private addresses allowed (tests only), the fixture LAP site is read like any public one.
    const open = hub(true);
    const site = (await call(open, 'lap_site', { url: web.origin })).json.result;
    assert.ok(!site.isError, site.content[0].text);
    assert.match(site.content[0].text, /Actions:/);
    assert.match(site.content[0].text, /pass it as key in lap_post/);
    // Without a key, lap_post hands back the link for the person to click.
    const m = goodManifest(web.origin);
    const post = (await call(open, 'lap_post', { url: m.actions[0].examples[0].url })).json.result;
    assert.match(post.content[0].text, /No key|Not ready/);
  } finally { web.close(); }
});
