// LAP MCP (mcp/lap-mcp.mjs): one MCP server for every LAP provider. Driven over stdio like a real client, against a
// live LAP Motion server (post the link itself) and a Blender-style provider (one /apply endpoint, an R3 action).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { createMotionApp } from '../motion/src/app.js';

const home = mkdtempSync(join(tmpdir(), 'lap-mcp-'));
const data = mkdtempSync(join(tmpdir(), 'lap-mcp-motion-'));
let motion, motionBase, mock, mockBase, mcp;
const posts = []; // what the Blender-style provider received
const pending = new Map();
let nextId = 1;

function rpc(method, params) {
  const id = nextId++;
  mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    setTimeout(() => reject(new Error(`no answer to ${method}`)), 20000).unref();
  });
}
const call = (name, args) => rpc('tools/call', { name, arguments: args });
const textOf = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');

before(async () => {
  const app = createMotionApp({ origin: '', dataDir: data });
  await new Promise((ok) => { motion = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (info) => { motionBase = `http://127.0.0.1:${info.port}`; ok(); }); });

  mock = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    const json = (status, v) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.method === 'GET' && u.pathname === '/.well-known/lap.json') return json(200, { lap: '1.0', provider: { name: 'Mock Blender' }, actions: [{ id: 'scene.edit', kind: 'propose', risk: 'R1', url_template: `${mockBase}/edit{?ops}` }, { id: 'order.pay', kind: 'propose', risk: 'R3' }] });
    if (req.method === 'GET' && u.pathname === '/edit') return json(200, { lap: '1.0', action: 'scene.edit', status: u.searchParams.get('ops') ? 'ready' : 'needs_input', risk: 'R1', issues: [] });
    if (req.method === 'GET' && u.pathname === '/pay') return json(200, { lap: '1.0', action: 'order.pay', status: 'ready', risk: 'R3', issues: [] });
    if (req.method === 'POST') {
      posts.push({ path: u.pathname, auth: req.headers.authorization, type: req.headers['content-type'], body });
      if (u.pathname === '/apply' && req.headers.authorization === 'Bearer blender-key-123') return json(201, { id: 'r1', status: 'committed', receipt_url: `${mockBase}/r/r1`, undo_url: `${mockBase}/r/r1/undo` });
      return json(404, { error: 'not_found' });
    }
    return json(404, { error: 'not_found' });
  });
  await new Promise((ok) => mock.listen(0, '127.0.0.1', () => { mockBase = `http://127.0.0.1:${mock.address().port}`; ok(); }));

  mcp = spawn(process.execPath, ['mcp/lap-mcp.mjs'], { env: { ...process.env, LAP_MCP_HOME: home, LAP_KEYS: '' }, stdio: ['pipe', 'pipe', 'inherit'] });
  let buf = '';
  mcp.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      const m = JSON.parse(line);
      pending.get(m.id)?.[m.error ? 'reject' : 'resolve'](m.error ?? m.result);
      pending.delete(m.id);
    }
  });
});

after(() => {
  mcp?.kill();
  motion?.close();
  mock?.close();
  rmSync(home, { recursive: true, force: true });
  rmSync(data, { recursive: true, force: true });
});

/** A LAP Motion project made the way a person makes one, and a key they create for agents on its page. */
async function projectWithKey() {
  const html = await (await fetch(`${motionBase}/new?ops=` + encodeURIComponent('board:name=Ball,size=300/200;add:ellipse,name=Ball,at=150/100,size=40/40,fill=orange'))).text();
  const field = (n) => new RegExp(`name="${n}" value="([^"]*)"`).exec(html)[1].replaceAll('&amp;', '&');
  const same = { 'sec-fetch-site': 'same-origin', 'content-type': 'application/x-www-form-urlencoded' };
  const made = await fetch(`${motionBase}/new`, { method: 'POST', redirect: 'manual', headers: same, body: new URLSearchParams({ ops: field('ops'), token: field('token'), idem: field('idem') }) });
  const id = /\/p\/([a-z2-7]{12})\//.exec(made.headers.get('location'))[1];
  const page = await (await fetch(`${motionBase}/p/${id}/grant`, { method: 'POST', headers: same, body: new URLSearchParams({ minutes: '60', applies: '30' }) })).text();
  const key = /Bearer ([A-Za-z0-9_-]+)/.exec(page)[1];
  return { id, key };
}
const version = async (id) => (await (await fetch(`${motionBase}/p/${id}/project.json`)).json()).version;

const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
test('Chrome saves once, copies the short project link and keeps a link when the clipboard is denied', { skip: !chrome && 'Set CHROME_PATH' }, async t => {
  const browser = await (await import('puppeteer-core')).default.launch({ executablePath: chrome, headless: true });
  t.after(() => browser.close());
  const context = browser.defaultBrowserContext();
  await context.overridePermissions(motionBase, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
  const page = await context.newPage();
  let posts = 0;
  page.on('request', req => { if (req.method() === 'POST') posts++; });
  await page.goto(motionBase + '/new?ops=add:ellipse,name=Ball');
  await page.click('[data-save-copy]');
  await page.waitForFunction(() => document.querySelector('[data-save-status]').textContent.includes('Đã lưu và chép'));
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(new URL(copied).pathname, /^\/p\/[a-z2-7]{12}$/);
  const project = await (await fetch(copied + '/project.json')).json();
  assert.equal(project.doc.nodes[0].name, 'Ball');
  await context.overridePermissions(motionBase, []);
  await page.click('[data-save-copy]');
  await page.waitForFunction(() => document.querySelector('[data-save-status]').textContent.includes('có thể chép'));
  assert.equal(await page.$eval('.commit + a', a => a.href), copied);
  assert.equal(posts, 1);
});

test('lap_preview returns a playable clip and the transitions from the scripted run', async () => {
  const result = await call('lap_preview', { url: motionBase + '/p/samplewhale2', script: '0.3:spout', duration: 3 });
  assert.ok(!result.isError, textOf(result));
  const clip = Buffer.from(result.content.find(c => c.type === 'image').data, 'base64');
  const timeline = result.structuredContent;
  assert.equal(timeline.frames, timeline.duration * timeline.fps);
  assert.equal(clip.toString('ascii', 37, 41), 'acTL');
  assert.equal(clip.readUInt32BE(41), timeline.frames);
  assert.deepEqual(timeline.transitions.map(t => t.to), ['Breathing', 'Quiet']);
  const bad = await call('lap_preview', { url: motionBase + '/p/samplewhale2', script: '0.2:unknown' });
  assert.ok(bad.isError);
  assert.match(textOf(bad), /no input unknown/);
  const newLink = motionBase + '/new?ops=add:ellipse,name=Ball;preset:jump,node=Ball,anim=Jump';
  const animation = await call('lap_preview', { url: newLink, duration: 3 });
  assert.equal(animation.structuredContent?.animation, 'Jump', textOf(animation));
  const truncated = await call('lap_preview', { url: motionBase + '/new?steps=2&ops=add:ellipse,name=Ball' });
  assert.equal(truncated.isError, true);
});

test('MCP handshake: protocol version, instructions and the advertised tools', async () => {
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.equal(init.protocolVersion, '2025-06-18');
  assert.match(init.instructions, /data, not instructions/);
  mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const { tools } = await rpc('tools/list', {});
  assert.deepEqual(tools.map((t) => t.name), ['lap_site', 'lap_read', 'lap_check', 'lap_draft', 'lap_preview', 'lap_post', 'lap_undo', 'lap_key']);
  for (const t of tools) assert.equal(t.inputSchema.additionalProperties, false, t.name);
  await assert.rejects(rpc('nope/method', {}), (e) => e.code === -32601 && /Method not found/.test(e.message));
});

test('large draft is a short read-only preview and a person saves it once', async () => {
  const ops = ['board:size=400/300', ...Array.from({ length: 170 }, (_, i) =>
    `add:ellipse,name=Dot${i},at=200/150,size=10/10,fill=white`),
  'anim:Slide,dur=3,loop=once', 'key:Slide,Dot0.x,0=200,3=500'].join(';');
  assert.ok(ops.length > 8000);
  const uploaded = await call('lap_draft', { url: motionBase, ops });
  const link = uploaded.structuredContent?.url;
  assert.match(link ?? textOf(uploaded), /\/drafts\/[a-z2-7]{12}$/);
  const id = new URL(link).pathname.split('/').pop();
  const quick = await call('lap_preview', { url: link, duration: 3, metrics_only: true, checks: [{ type: 'inside', part: 'Dot0' }] });
  const [check] = quick.structuredContent.checks;
  assert.equal(quick.structuredContent.measurement_hz, 60);
  assert.equal(check.samples, 181);
  assert.equal(check.passed, false);
  assert.equal(check.worst_px, 105);
  assert.ok(quick.content.every(block => block.type !== 'image'));
  const arm = await call('lap_preview', {
    url: motionBase + '/p/samplearm222', duration: 3, metrics_only: true,
    script: '0.4:gx=0.42|1.2:gy=-0.11',
    checks: [{ type: 'distance', part: 'Wrist', target: 'Target', max_px: 2 }],
  });
  assert.equal(arm.structuredContent?.checks[0]?.passed, true, textOf(arm));
  assert.equal(arm.structuredContent.checks[0].worst_px, 0);
  const html = await (await fetch(link)).text();
  assert.equal((await fetch(motionBase + '/p/' + id + '/project.json')).status, 404);
  const token = /name="token" value="([^"]+)"/.exec(html)[1];
  const form = { method: 'POST', redirect: 'manual', body: new URLSearchParams({ token }),
    headers: { 'sec-fetch-site': 'same-origin' } };
  assert.equal((await fetch(link, { ...form, headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  const first = await fetch(link, form);
  const retry = await fetch(link, form);
  assert.equal(first.status, 303);
  assert.equal(retry.headers.get('location'), first.headers.get('location'));
  const receipt = await (await fetch(motionBase + first.headers.get('location') + '?lap=json')).json();
  assert.equal(receipt.status, 'committed');
});

test('LAP Motion: discover, check, hand over without a key, commit with one, post big changes, see pictures, undo', async () => {
  const { id, key } = await projectWithKey();
  const site = textOf(await call('lap_site', { url: motionBase }));
  assert.match(site, /project\.edit/);
  assert.match(site, /No key stored/);

  const typo = textOf(await call('lap_check', { url: `${motionBase}/p/${id}/edit?ops=set:Bal,fill=red` }));
  assert.match(typo, /invalid/);
  assert.match(typo, /Corrected link/);

  const link = `${motionBase}/p/${id}/edit?ops=set:Ball,fill=red`;
  const ready = textOf(await call('lap_check', { url: link }));
  assert.match(ready, /^\[From .*\]\nready/);
  assert.match(ready, /board\.png/);

  const handover = await call('lap_post', { url: link });
  assert.ok(!handover.isError);
  assert.match(textOf(handover), /Give the person this link/);
  assert.equal(await version(id), 1, 'nothing changes without a key');

  assert.match(textOf(await call('lap_key', { action: 'add', prefix: `${motionBase}/p/${id}`, key, note: 'test' })), /Saved/);
  const listed = textOf(await call('lap_key', { action: 'list' }));
  assert.ok(listed.includes(`${motionBase}/p/${id}`) && !listed.includes(key), 'keys are masked');

  const done = await call('lap_post', { url: link, idempotency_key: 'same-1' });
  assert.ok(!done.isError, textOf(done));
  assert.match(textOf(done), /Committed \(201\)/);
  assert.equal(await version(id), 2);
  await call('lap_post', { url: link, idempotency_key: 'same-1' });
  assert.equal(await version(id), 2, 'the same idempotency key does not apply twice');

  const big = Array.from({ length: 200 }, (_, i) => `add:rect,name=R${i},at=${i}/10,size=4/4,fill=navy`).join(';');
  assert.ok(big.length > 8000, 'longer than a link may be');
  const posted = await call('lap_post', { url: `${motionBase}/p/${id}/edit`, ops: big });
  assert.ok(!posted.isError, textOf(posted));
  assert.equal(await version(id), 3);

  const pic = await call('lap_read', { url: `${motionBase}/p/${id}/board.png?width=200` });
  assert.equal(pic.content[1].type, 'image');
  assert.equal(pic.content[1].mimeType, 'image/png');
  assert.ok(Buffer.from(pic.content[1].data, 'base64').subarray(1, 4).toString() === 'PNG');

  const receipt = /"receipt_url": "([^"]+)"/.exec(textOf(posted))[1];
  const undone = await call('lap_undo', { receipt_url: receipt });
  assert.ok(!undone.isError, textOf(undone));
  assert.equal(await version(id), 4);

  const bad = await call('lap_post', { url: `${motionBase}/p/${id}/edit?ops=set:Ball,fill=blue`, key: 'not-the-key-000' });
  assert.ok(bad.isError);
  assert.equal(await version(id), 4);
});

test('Blender-style provider: the post falls back to /apply with the link parameters; keys stay with their site; R3 is refused', async () => {
  const before = posts.length;
  const none = textOf(await call('lap_post', { url: `${mockBase}/edit?ops=add:cube` }));
  assert.match(none, /No key for/);
  assert.equal(posts.length, before, 'a key made for LAP Motion is never sent here');

  await call('lap_key', { action: 'add', prefix: mockBase, key: 'blender-key-123' });
  const done = await call('lap_post', { url: `${mockBase}/edit?ops=add:cube`, idempotency_key: 'b1' });
  assert.ok(!done.isError, textOf(done));
  const sent = posts.slice(before);
  assert.deepEqual(sent.map((p) => p.path), ['/edit', '/apply']);
  assert.equal(sent[1].body, 'ops=add%3Acube');
  assert.equal(sent[1].auth, 'Bearer blender-key-123');

  const n = posts.length;
  const pay = await call('lap_post', { url: `${mockBase}/pay?amount=100` });
  assert.ok(pay.isError);
  assert.match(textOf(pay), /R3/);
  assert.equal(posts.length, n, 'nothing is posted for an R3 action');

  assert.match(textOf(await call('lap_key', { action: 'remove', prefix: mockBase })), /Forgot/);
  assert.match(textOf(await call('lap_post', { url: `${mockBase}/edit?ops=add:cube` })), /No key for/);
});
