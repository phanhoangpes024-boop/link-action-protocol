import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { serve } from '@hono/node-server';
import { createClinic, BOOKINGS_PER_HOUR, HOLD_MINUTES } from './app.js';
import { services } from './catalog.js';

const origin = 'http://clinic.test';
const personalName = 'Khách thử Nhã';
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const schema = file => ajv.compile(JSON.parse(readFileSync(new URL('../spec/' + file, import.meta.url), 'utf8')));
const manifestValid = schema('lap.schema.json');
const resolutionValid = schema('resolution.schema.json');

function fixture(t, options = {}) {
  const clinic = createClinic({ origin, ...options });
  t.after(() => clinic.db.close());
  return clinic;
}
function request(app, link, options) {
  const url = new URL(link, origin);
  url.hash = '';
  return app.request(url.href, options);
}
async function manifest(app) {
  return (await request(app, '/.well-known/lap.json')).json();
}
async function resolution(app, link) {
  const result = await request(app, link, { headers: { accept: 'application/vnd.lap+json' } });
  assert.equal(result.status, 200);
  const content = await result.json();
  assert.ok(resolutionValid(content), JSON.stringify(resolutionValid.errors));
  return content;
}
async function example(app) {
  const m = await manifest(app);
  return new URL(m.actions.find(a => a.id === 'booking.create').examples[0].url, origin);
}
function count(db) {
  return db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n;
}
async function reviewed(app) {
  const url = await example(app);
  const r = await resolution(app, url);
  assert.equal(r.status, 'ready');
  assert.ok(r.understood.seen_version);
  return { ...Object.fromEntries(url.searchParams), seen_version: r.understood.seen_version, name: personalName };
}
function commit(app, body, key = randomUUID(), from = origin) {
  const headers = { origin: from, 'content-type': 'application/json' };
  if (key) headers['Idempotency-Key'] = key;
  return request(app, '/book', { method: 'POST', headers, body: JSON.stringify(body) });
}

test('C-01/02/03/06/10: all published examples open read-only in HTML and LAP JSON', async t => {
  const { app, db } = fixture(t);
  const discovery = await request(app, '/.well-known/lap.json');
  assert.match(discovery.headers.get('cache-control'), /no-cache/);
  const m = await discovery.json();
  assert.ok(manifestValid(m), JSON.stringify(manifestValid.errors));
  assert.deepEqual(m.actions.map(a => a.id).sort(), ['availability.read', 'booking.create']);
  for (const action of m.actions) {
    assert.ok(action.examples.length);
    for (const entry of action.examples) {
      const url = new URL(entry.url, origin);
      for (const key of ['name', 'phone', 'email', 'address', 'note']) assert.equal(url.searchParams.has(key), false);
      const html = await request(app, url);
      assert.equal(html.status, 200);
      assert.match(html.headers.get('content-type'), /text\/html/);
      assert.match(html.headers.get('cache-control'), /no-cache|no-store/);
      assert.equal(html.headers.get('referrer-policy'), 'no-referrer');
      assert.match(html.headers.get('x-robots-tag'), /noindex/);
      url.hash = new URLSearchParams({ name: personalName }).toString();
      const result = await resolution(app, url);
      assert.equal(result.action, action.id);
      assert.equal(result.status, 'ready');
      assert.ok(!JSON.stringify(result).includes(personalName));
      url.searchParams.set('lap', 'json');
      assert.deepEqual(await (await request(app, url)).json(), result);
    }
  }
  assert.equal(count(db), 0);
});

test('C-04/05: invalid inputs suggest working alternatives and an agent cannot override availability', async t => {
  const { app, db } = fixture(t);
  const url = await example(app);
  for (const [key, value] of Object.entries({ service: 'unknown-clinic', date: '2000-01-01', time: '25:75' })) {
    const bad = new URL(url);
    bad.searchParams.set(key, value);
    const result = await resolution(app, bad);
    assert.notEqual(result.status, 'ready');
    const suggestions = result.issues.flatMap(issue => issue.suggestions ?? []);
    assert.ok(suggestions.length, key + ' has a navigable recovery');
    const suggestion = new URL(suggestions[0].url, origin);
    assert.equal(suggestion.origin, origin);
    assert.equal((await request(app, suggestion)).status, 200);
  }
  const submitted = await commit(app, await reviewed(app));
  assert.equal(submitted.status, 201);
  url.searchParams.set('available', 'true');
  assert.notEqual((await resolution(app, url)).status, 'ready');
  assert.equal(count(db), 1);
});

test('C-19 / PROTOCOL 3.4: undeclared names get an issue, codes are normalized, past dates say past_date', async t => {
  const { app } = fixture(t);
  const url = await example(app);
  const date = url.searchParams.get('date');
  const service = url.searchParams.get('service');
  const time = url.searchParams.get('time');
  assert.equal(time.length, 5);
  assert.ok(url.href.includes('time=' + time), 'example keeps HH:MM readable');

  const stray = await resolution(app, '/slots?' + new URLSearchParams({ specialty: service, date }));
  assert.notEqual(stray.status, 'ready');
  const named = stray.issues.find(i => i.param === 'specialty');
  assert.equal(named.code, 'invalid_param');
  assert.match(named.message, /service/);

  // Chat apps append their own tracking names (ChatGPT: utm_source=chatgpt.com); they must not block a link.
  for (const extra of ['utm_source=chatgpt.com', 'utm_medium=referral&utm_campaign=x', 'fbclid=abc', 'gclid=abc']) {
    for (const link of ['/slots?service=' + service + '&date=' + date, '/book?service=' + service + '&date=' + date + '&time=' + time]) {
      const tracked = await resolution(app, link + '&' + extra);
      assert.equal(tracked.status, 'ready', link + '&' + extra);
      assert.ok(!tracked.canonical_url.includes(extra.split('=')[0]), 'canonical link drops tracking names');
      const page = await request(app, link + '&' + extra);
      assert.doesNotMatch(await page.text(), /không được hỗ trợ/);
    }
  }

  const loose = await resolution(app, '/book?' + new URLSearchParams({ service: ' ' + service.toUpperCase() + ' ', date, time: time.replace(/^0/, '') }));
  assert.equal(loose.status, 'ready');
  assert.equal(loose.canonical_url, origin + '/book?service=' + service + '&date=' + date + '&time=' + time);

  const past = await resolution(app, '/book?' + new URLSearchParams({ service, date: '2020-01-01', time }));
  assert.equal(past.issues[0].code, 'past_date');
  const malformed = await resolution(app, '/book?' + new URLSearchParams({ service, date: '28/11/2026', time }));
  assert.equal(malformed.issues[0].code, 'invalid_param');
});

test('INV-11: the guide carries live open times, a booked time leaves it at once, and a taken time suggests the nearest first', async t => {
  const { app } = fixture(t);
  const day = new URL(await example(app)).searchParams.get('date');
  const link = '/book?service=eyes&date=' + day + '&time=14:30';
  const guide = async () => (await request(app, '/llms.txt')).text();
  const line = text => text.split('\n').find(l => l.startsWith(day + ': '));
  assert.match(line(await guide()), /eyes 08:00 10:30 14:30/);
  const home = await (await request(app, '/')).text();
  assert.ok(home.includes(line(await guide())), 'the home page shows the same open times');

  const seen = await resolution(app, link);
  assert.equal((await commit(app, { service: 'eyes', date: day, time: '14:30', seen_version: seen.understood.seen_version })).status, 201);
  const after = await guide();
  assert.match(line(after), /eyes 08:00 10:30(?! 14:30)/);
  assert.match(after, /Retry once only/);
  assert.ok(after.split('\n').findIndex(l => l.includes('/book?')) < 4, 'the booking link format is near the top');
  assert.ok(after.length < 6000, 'guide stays short (about 1,500 tokens)');

  const taken = await resolution(app, link);
  assert.equal(taken.status, 'unavailable');
  assert.match(taken.issues[0].suggestions[0].url, /time=10:30/);
});

test('C-07/08/09: consent, stale review, replay, contention and private receipts', async t => {
  const { app, db } = fixture(t);
  const body = await reviewed(app);
  const key = randomUUID();
  assert.equal((await commit(app, body, key, 'https://elsewhere.example')).status, 403);
  const crossSiteForm = await request(app, '/book', {
    method: 'POST', headers: { origin: 'null', 'sec-fetch-site': 'cross-site' },
    body: new URLSearchParams({ ...body, idempotency_key: key }),
  });
  assert.equal(crossSiteForm.status, 403);
  assert.ok((await commit(app, body, '')).status >= 400);
  const stale = await commit(app, { ...body, seen_version: 'stale' });
  assert.equal(stale.status, 409);
  const conflict = await stale.json();
  assert.match(JSON.stringify(conflict), /"changed"/);
  assert.equal(count(db), 0);

  const created = await commit(app, body, key);
  assert.equal(created.status, 201);
  const record = await created.json();
  const replay = await commit(app, body, key);
  assert.ok(replay.ok);
  assert.equal((await replay.json()).id, record.id);
  assert.equal((await commit(app, body)).status, 409);
  assert.equal(count(db), 1);
  const receipt = new URL(record.receipt_url, origin);
  const html = await request(app, receipt);
  assert.equal(html.status, 200);
  assert.ok(!(await html.text()).includes(personalName));
  receipt.searchParams.set('lap', 'json');
  const machine = await (await request(app, receipt)).json();
  assert.equal(machine.id, record.id);
  assert.equal(machine.state, 'committed');
  assert.equal(machine.action, 'booking.create');
  assert.ok(!JSON.stringify(machine).includes(personalName));
});

test('C-11: a catalog code change propagates to all discovery surfaces', async t => {
  const marker = 'clinic-replacement';
  const config = services.map((s, i) => i === 0 ? { ...s, code: marker } : s);
  const { app } = fixture(t, { services: config });
  for (const path of ['/', '/llms.txt', '/.well-known/lap.json']) {
    const body = await (await request(app, path)).text();
    assert.ok(body.includes(marker), path + ' uses new config');
  }
});

test('C-21: reach every service and timestamped availability using verbatim fixed links', async t => {
  const { app } = fixture(t);
  const queue = ['/'];
  const visited = new Set();
  const fixedData = [];
  for (const path of queue) {
    if (visited.has(path)) continue;
    visited.add(path);
    const response = await request(app, path);
    assert.equal(response.status, 200, path);
    const body = (await response.text()).replaceAll('&amp;', '&');
    if (path !== '/' && path !== '/llms.txt' && !path.startsWith('/.well-known/')) {
      assert.ok(Buffer.byteLength(body) < 25_600, path);
      fixedData.push(body);
    }
    const links = [...body.matchAll(/https?:\/\/[^\s<>"'`{}]+|href=["'](\/[^"'<>]+)["']/g)];
    for (const found of links) {
      const target = new URL((found[1] ?? found[0]).replace(/[),.;]+$/, ''), origin);
      if (target.origin === origin && !target.search && /\.(?:txt|json)$/.test(target.pathname)) queue.push(target.pathname);
    }
  }
  const snapshots = fixedData.join('\n');
  for (const svc of services) {
    assert.ok(snapshots.includes(svc.code), svc.code);
    for (const time of svc.times) assert.ok(snapshots.includes(time), time);
  }
  assert.match(snapshots, /\d{4}-\d\d-\d\dT\d\d:\d\d/);
});

const browserPath = [
  process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium',
  '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(path => path && existsSync(path));

test('Chrome: fragment prefill, confirmation and receipt survive a reload', { skip: !browserPath && 'Set CHROME_PATH to run the browser test' }, async t => {
  let clinic;
  const server = serve({ fetch: request => clinic.app.fetch(request), hostname: '127.0.0.1', port: 0 });
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const site = 'http://127.0.0.1:' + server.address().port;
  clinic = fixture(t, { origin: site });
  const puppeteer = (await import('puppeteer-core')).default;
  const browser = await puppeteer.launch({ executablePath: browserPath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const discovery = await (await fetch(site + '/.well-known/lap.json')).json();
  const url = new URL(discovery.actions.find(a => a.id === 'booking.create').examples[0].url, site);
  url.hash = new URLSearchParams({ name: personalName }).toString();
  await page.goto(url.href);
  await page.waitForFunction(() => location.hash === '' && document.querySelector('#name')?.value);
  assert.equal(await page.$eval('#name', el => el.value), personalName);
  assert.equal(count(clinic.db), 0);
  await page.click('form button[type=submit], form button:not([type])');
  await page.waitForFunction(() => location.pathname.startsWith('/r/'));
  const receipt = new URL(page.url());
  await page.reload();
  assert.equal(count(clinic.db), 1);
  receipt.searchParams.set('lap', 'json');
  assert.equal((await (await fetch(receipt)).json()).state, 'committed');
});

test('SEC-7: one address cannot take every demo slot', async t => {
  const { app, db } = fixture(t);
  const m = await manifest(app);
  const open = (await (await request(app, '/slots?' + new URLSearchParams({ date: m.actions[0].examples[0].url.match(/date=([\d-]+)/)?.[1] ?? '' }), { headers: { accept: 'application/vnd.lap+json' } })).json());
  const links = open.understood.slots.map(s => new URL(s.url, origin)).slice(0, BOOKINGS_PER_HOUR + 1);
  assert.equal(links.length, BOOKINGS_PER_HOUR + 1, 'the fixture day needs enough open slots');
  const statuses = [];
  for (const url of links) {
    const r = await resolution(app, url);
    statuses.push((await commit(app, { ...Object.fromEntries(url.searchParams), seen_version: r.understood.seen_version })).status);
  }
  assert.deepEqual(statuses, [...Array(BOOKINGS_PER_HOUR).fill(201), 429]);
  assert.equal(count(db), BOOKINGS_PER_HOUR);
});

test('Demo bookings give their slot back after HOLD_MINUTES; the receipt says so', async t => {
  let clock = Date.parse('2026-12-01T03:00:00Z');
  const { app } = fixture(t, { now: () => new Date(clock) });
  const body = await reviewed(app);
  const first = await (await commit(app, body)).json();
  const slot = new URL(body.date ? `/slots?date=${body.date}&service=${body.service}` : '/', origin);
  const open = async () => (await resolution(app, slot)).understood.slots.map(s => s.time);
  assert.ok(!(await open()).includes(body.time));
  const state = async id => (await (await request(app, `/r/${id}?lap=json`)).json()).state;
  assert.equal(await state(first.id), 'committed');

  clock += HOLD_MINUTES * 60000;
  assert.ok((await open()).includes(body.time), 'the slot is open again');
  assert.equal(await state(first.id), 'expired');
  const again = await reviewed(app);
  assert.equal(again.time, body.time);
  assert.equal((await commit(app, again)).status, 201, 'someone else can book the released slot');
});
