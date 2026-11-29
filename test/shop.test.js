// The "nep." demo shop: LAP conformance (PROTOCOL 12.2) and the business rules behind the two demo stories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { createShop } from '../shop/src/app.js';
import { SHOP, PRODUCTS } from '../shop/src/catalog-data.js';
import { agentBrief } from '../shop/src/lap.js';
import { openDb } from '../shop/src/db.js';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const validateManifest = ajv.compile(JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'lap.schema.json'), 'utf8')));
const validateResolution = ajv.compile(JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'resolution.schema.json'), 'utf8')));
const BASE = 'http://shop.test';
const HOUR = 3600000;

function makeShop() {
  const clock = { t: Date.parse('2026-11-27T09:00:00+07:00') };
  const app = createShop({ publicBaseUrl: BASE, now: () => clock.t });
  let n = 0;
  const get = (p, headers = {}) => app.request(p, { headers });
  const json = async (p) => (await get(p + (p.includes('?') ? '&' : '?') + 'lap=json')).json();
  const post = (p, body, { key = `k${++n}`, cookie = '', origin = BASE } = {}) => app.request(p, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': key, ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const login = async (user) => (await post('/api/login', { user })).headers.get('set-cookie').split(';')[0];
  const count = (table) => app.db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n;
  /** Resolve a hold link, then commit it the way the page does. */
  const hold = async (mon, cn, extra = {}) => {
    const r = await json(`/hold?items=${encodeURIComponent(mon)}&branch=${cn}`);
    return post('/api/hold', { items: mon, branch: cn, seen_version: r.understood.seen_version, name: 'Khách thử', phone: '0901234567', ...extra }, extra.key ? { key: extra.key } : {});
  };
  return { app, clock, get, json, post, login, count, hold };
}

test('C-01 manifest validates; C-11 every action has an example; llms.txt lists every action', async () => {
  const s = makeShop();
  const m = await (await s.get('/.well-known/lap.json')).json();
  assert.ok(validateManifest(m), JSON.stringify(validateManifest.errors));
  assert.equal(new URL(m.provider.url).origin, BASE);
  const ids = m.actions.map((a) => a.id);
  assert.deepEqual(ids, ['catalog.search', 'outfit.view', 'size.compare', 'hold.create', 'hold.cancel', 'tee.design', 'tee.quote', 'quote.request', 'exchange.request']);
  const llms = await (await s.get('/llms.txt')).text();
  for (const id of ids) assert.ok(llms.includes(id), id);
  const hold = m.actions.find((a) => a.id === 'hold.create');
  assert.deepEqual(hold.undo, { action: 'hold.cancel', within_seconds: SHOP.holdHours * 3600 });
});

test('C-02 every example link opens without side effects; C-03 GET never commits', async () => {
  const s = makeShop();
  const m = await (await s.get('/.well-known/lap.json')).json();
  const before = ['holds', 'quotes', 'exchanges', 'drafts', 'idempotency'].map(s.count).join();
  for (const a of m.actions) for (const ex of a.examples) {
    const u = new URL(ex.url);
    for (let i = 0; i < 2; i++) assert.equal((await s.get(u.pathname + u.search)).status, 200, ex.url);
  }
  assert.equal(['holds', 'quotes', 'exchanges', 'drafts', 'idempotency'].map(s.count).join(), before);
  assert.equal((await s.get('/api/hold')).status, 404, 'no GET commit endpoint');
});

test('C-06 resolutions validate and carry no personal data; C-04 soft failures come with suggestions', async () => {
  const s = makeShop();
  const links = [
    '/search?category=shirt&color=white&size=M&branch=Q3', '/outfit?items=SM01-beige-M,QK01-olive-M&owned=white-sneakers&branch=Q3&budget=900000',
    '/hold?items=SM01-beige-M&branch=Q3', '/hold?items=SM99-beige-M&branch=Q3', '/hold?items=SM01-white-M&branch=Q3', '/outfit?items=KH01-beige-M,QT01-black-M&branch=Q3&budget=900000',
    '/tee/quote?front_text=12A3&qty=32', '/tee/quote?shirt_color=tim&qty=0', '/tee/send?front_text=12A3&qty=32', '/hold/cancel?id=HOLD-NOPE', '/exchange?order=ORDER-LAN-01&item=SM02-white-M&size=L&branch=Q3',
  ];
  for (const l of links) {
    const r = await s.json(l);
    assert.ok(validateResolution(r), `${l}: ${JSON.stringify(validateResolution.errors)}`);
    assert.ok(!/0900000001|Chị Lan|ORDER-LAN-01.*SM02/.test(JSON.stringify(r)), `${l} leaks personal data`);
    if (r.status !== 'ready') assert.ok(r.issues.some((i) => i.suggestions?.length) || r.issues.some((i) => i.code === 'needs_consent' || i.code === 'expired' || i.code === 'unknown_code' && i.param === 'id' || i.param === 'qty' || i.param === 'shirt_color'), `${l} has no suggestion`);
  }
  const wrong = await s.json('/hold?items=SM99-beige-M&branch=Q3');
  assert.ok(wrong.issues[0].suggestions.length, 'unknown code suggests real products');
  const sold = await s.json('/hold?items=SM01-white-M&branch=Q3');
  assert.equal(sold.status, 'unavailable');
  assert.ok(sold.issues[0].suggestions.some((x) => /khác màu|chi nhánh/.test(x.label)), 'out of size explains the difference');
  const over = await s.json('/outfit?items=KH01-beige-M,QT01-black-M&branch=Q3&budget=900000');
  assert.ok(over.issues.some((i) => i.param === 'budget' && i.suggestions.length));
});

test('C-05 an agent-supplied total (trusted: false) never changes the outcome', async () => {
  const s = makeShop();
  const honest = await s.json('/hold?items=SM01-beige-M,QK01-olive-M&branch=Q3');
  const lied = await s.json('/hold?items=SM01-beige-M,QK01-olive-M&branch=Q3&expected_total=1000');
  assert.equal(lied.understood.total, honest.understood.total);
  assert.equal(lied.understood.seen_version, honest.understood.seen_version);
  assert.ok(lied.issues.some((i) => i.code === 'value_updated'));
});

test('C-07 the same idempotency key twice creates one hold; C-08 a stale version is rejected', async () => {
  const s = makeShop();
  const a = await s.hold('SM01-beige-M', 'Q3', { key: 'same' });
  const b = await s.hold('SM01-beige-M', 'Q3', { key: 'same' });
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.equal((await a.json()).id, (await b.json()).id);
  assert.equal(s.count('holds'), 1);
  const stale = await s.post('/api/hold', { items: 'SM01-beige-M', branch: 'Q3', seen_version: 'old-version', name: 'Khách', phone: '0901234567' });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).error, 'changed');
  assert.equal(s.count('holds'), 1);
});

test('CSRF: commits from another origin or without an origin are refused', async () => {
  const s = makeShop();
  const r = await s.json('/hold?items=SM01-beige-M&branch=Q3');
  const body = { items: 'SM01-beige-M', branch: 'Q3', seen_version: r.understood.seen_version, name: 'Khách', phone: '0901234567' };
  assert.equal((await s.post('/api/hold', body, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await s.post('/api/hold', body, { origin: null })).status, 403);
  assert.equal(s.count('holds'), 0);
});

test('Two customers race for the last item: exactly one wins, the other gets a clear 409', async () => {
  const s = makeShop();
  // QT01-black-L at Quan 3 has exactly one left in the demo data.
  const [a, b] = await Promise.all([s.hold('QT01-black-L', 'Q3'), s.hold('QT01-black-L', 'Q3')]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  const loser = a.status === 409 ? await a.json() : await b.json();
  assert.equal(loser.error, 'unavailable');
  assert.match(loser.message, /vừa hết/);
  assert.equal(s.count('holds'), 1);
});

test('A set is held whole or not at all', async () => {
  const s = makeShop();
  const r = await s.json('/hold?items=SM01-beige-M,QT01-black-L&branch=Q3');
  await s.hold('QT01-black-L', 'Q3'); // someone takes the last trousers
  const res = await s.post('/api/hold', { items: 'SM01-beige-M,QT01-black-L', branch: 'Q3', seen_version: r.understood.seen_version, name: 'Khách', phone: '0901234567' });
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.ok(body.issues.some((i) => i.value === 'QT01-black-L' && i.suggestions.length), 'names the missing item and offers a replacement');
  assert.equal(s.app.db.prepare("SELECT COUNT(*) n FROM hold_items WHERE variant = 'SM01-beige-M'").get().n, 0, 'the shirt was not held alone');
});

test('C-09 receipts: state, JSON, unguessable ids; cancel returns stock exactly once; expiry needs no visitor', async () => {
  const s = makeShop();
  const stock = async () => (await (await s.get('/data/catalog.json')).json()).products.find((p) => p.code === 'SM01').variants.find((v) => v.code === 'SM01-beige-M').stock.Q3;
  const start = await stock();
  const a = await (await s.hold('SM01-beige-M', 'Q3')).json();
  const b = await (await s.hold('SM01-beige-M', 'Q3')).json();
  assert.match(a.id, /^HOLD-[A-Z0-9x]{8}$/i);
  assert.notEqual(a.id.slice(4), b.id.slice(4));
  assert.equal(await stock(), start - 2);
  const receipt = await s.json(`/hold/${a.id}`);
  assert.equal(receipt.state, 'committed');
  assert.ok(receipt.links.undo);
  assert.ok(!JSON.stringify(receipt).includes('0901234567'));
  assert.equal((await s.post(`/api/hold/${a.id}/cancel`, {})).status, 200);
  assert.equal((await s.post(`/api/hold/${a.id}/cancel`, {})).status, 409, 'second cancel does nothing');
  assert.equal(await stock(), start - 1, 'stock came back exactly once');
  assert.equal((await s.json(`/hold/${a.id}`)).state, 'cancelled');
  // Expiry: move the server clock past the hold window; nobody opens the receipt first.
  s.clock.t += (SHOP.holdHours + 1) * HOUR;
  assert.equal(await stock(), start, 'expired hold released stock by itself');
  assert.equal((await s.json(`/hold/${b.id}`)).state, 'expired');
  assert.equal((await s.post(`/api/hold/${b.id}/cancel`, {})).status, 409);
});

test('C-10 resolve pages and receipts are not cached or indexed and send no referrer', async () => {
  const s = makeShop();
  for (const p of ['/hold?items=SM01-beige-M&branch=Q3', '/outfit?items=SM01-beige-M', '/tee/send?qty=32']) {
    const r = await s.get(p);
    assert.equal(r.headers.get('cache-control'), 'no-cache', p);
    assert.match(r.headers.get('x-robots-tag'), /noindex/, p);
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer', p);
  }
});

test('C-11 one config value changes the manifest, llms.txt and the page together (INV-9)', async () => {
  const s = makeShop();
  const original = SHOP.holdHours;
  try {
    SHOP.holdHours = 36;
    const m = await (await s.get('/.well-known/lap.json')).json();
    const llms = await (await s.get('/llms.txt')).text();
    const page = await (await s.get('/hold?items=SM01-beige-M&branch=Q3')).text();
    assert.match(m.actions.find((a) => a.id === 'hold.create').summary, /36 hours/);
    assert.equal(m.actions.find((a) => a.id === 'hold.create').undo.within_seconds, 36 * 3600);
    assert.match(llms, /Hold the whole set for 36 hours/);
    assert.match(await (await s.get('/')).text(), /Hold the whole set for 36 hours/);
    assert.match(page, /36 giờ/);
  } finally {
    SHOP.holdHours = original;
  }
});

test('Story A: two different outfits under budget in stock at Quan 3; swap only the trousers; hold the set', async () => {
  const s = makeShop();
  const html = await (await s.get('/stylist?occasion=wedding&owned=white-sneakers&budget=900000&branch=Q3&size=M')).text();
  const sets = [...html.matchAll(/href="([^"]*\/outfit\?[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  assert.equal(sets.length, 2);
  const first = new URL(sets[0]);
  const outfit = await s.json(first.pathname + first.search);
  assert.equal(outfit.status, 'ready');
  assert.ok(outfit.understood.total <= 900000);
  assert.deepEqual(outfit.understood.owned, ['white-sneakers']);
  assert.ok(!outfit.understood.items.some((i) => /sneaker/i.test(i.variant)), 'owned sneakers are not priced');
  assert.ok(outfit.understood.full_set_at.includes('Q3'));
  // Darker trousers: only that piece changes.
  const trousers = outfit.understood.items.find((i) => /^Q/.test(i.variant));
  const darker = new URL(trousers.darker.at(-1));
  const swapped = await s.json(darker.pathname + darker.search);
  const keep = outfit.understood.items.filter((i) => i !== trousers).map((i) => i.variant);
  for (const v of keep) assert.ok(swapped.understood.items.some((i) => i.variant === v), 'other pieces kept');
  assert.notEqual(swapped.understood.items.find((i) => /^Q/.test(i.variant)).variant, trousers.variant);
  const hold = new URL(swapped.next[0].url);
  const res = await s.hold(hold.searchParams.get('items'), hold.searchParams.get('branch'));
  assert.equal(res.status, 201);
});

test('Story B: tee design link, tiered quote that follows the quantity, quote request with receipt', async () => {
  const s = makeShop();
  const design = 'shirt_color=black&text_color=white&front_text=12A3&position=left-chest&front_size=small&back_text=08&back_size=large';
  const q32 = await s.json(`/tee/quote?${design}&qty=32`);
  assert.equal(q32.status, 'ready');
  assert.equal(q32.understood.per_tee, 99000 + 15000 + 30000);
  assert.equal(q32.understood.total, 144000 * 32);
  assert.equal(q32.understood.setup, 0);
  const q12 = await s.json(`/tee/quote?${design}&qty=12`);
  assert.equal(q12.understood.total, (115000 + 15000 + 30000) * 12 + 2 * 80000);
  assert.ok((await s.get('/tee/send?' + design + '&qty=32')).ok);
  const changed = await s.post('/api/quote', { ...Object.fromEntries(new URLSearchParams(design)), qty: 32, total: 1, name: 'Lớp trưởng', phone: '0901234567' });
  assert.equal(changed.status, 409);
  const ok = await s.post('/api/quote', { ...Object.fromEntries(new URLSearchParams(design)), qty: 32, total: q32.understood.total, name: 'Lớp trưởng', phone: '0901234567' });
  assert.equal(ok.status, 201);
  const { id } = await ok.json();
  const receipt = await s.json(`/quote/${id}`);
  assert.equal(receipt.result.total, 144000 * 32);
  assert.equal(receipt.result.design.front_text, '12A3');
});

test('Size exchange: sign-in required, other customers\' orders look like missing ones, rules and stock checked', async () => {
  const s = makeShop();
  const body = { order: 'ORDER-LAN-01', item: 'SM02-white-M', size: 'L', branch: 'Q3' };
  assert.equal((await s.post('/api/exchange', body)).status, 401);
  const minh = await s.login('customer-minh');
  const foreign = await s.post('/api/exchange', body, { cookie: minh });
  assert.equal(foreign.status, 404);
  assert.doesNotMatch(await foreign.text(), /SM02|Lan/);
  const lan = await s.login('customer-lan');
  const late = await s.post('/api/exchange', { order: 'ORDER-LAN-02', item: 'AT01-black-M', size: 'L', branch: 'Q1' }, { cookie: lan });
  assert.equal(late.status, 409);
  assert.match((await late.json()).message, /30 ngày/);
  const ok = await s.post('/api/exchange', body, { cookie: lan });
  assert.equal(ok.status, 201);
  const { id } = await ok.json();
  assert.equal((await s.app.request(`/exchange/${id}?lap=json`, { headers: { cookie: minh } })).status, 404, 'receipt is private');
  assert.equal((await s.app.request(`/exchange/${id}?lap=json`, { headers: { cookie: lan } })).status, 200);
  assert.equal((await s.post('/api/exchange', body, { cookie: lan })).status, 409, 'no second pending exchange for the same item');
});

test('Owner area: owner only; stock question and an internal draft with an honest status', async () => {
  const s = makeShop();
  assert.equal((await s.get('/owner')).status, 303);
  const lan = await s.login('customer-lan');
  assert.equal((await s.post('/api/owner/draft', { post: 'Q3' }, { cookie: lan })).status, 401);
  const owner = await s.login('owner');
  const page = await (await s.app.request('/owner?size=M&branch=Q3&post=Q1', { headers: { cookie: owner } })).text();
  assert.match(page, /Áo thun cotton dày, đen, size M/);
  assert.match(page, /Lưu nháp nội bộ/);
  const saved = await s.post('/api/owner/draft', { post: 'Q1' }, { cookie: owner });
  assert.equal(saved.status, 201);
  assert.equal(s.app.db.prepare('SELECT status FROM drafts').get().status, 'Nháp nội bộ (chưa kết nối kênh đăng)');
});

test('Ask box understands the two demo stories without a model', async () => {
  const s = makeShop();
  const a = await (await s.get('/ask?q=' + encodeURIComponent('Thứ Bảy mình đi đám cưới ngoài trời, muốn đi đôi sneaker trắng đang có. Phối cho mình cả bộ dưới 900.000đ, còn size ở Quận 3 để thử.'))).text();
  assert.match(a, /\/stylist\?occasion=wedding&amp;owned=white-sneakers&amp;budget=900000&amp;branch=Q3/);
  const b = await (await s.get('/ask?q=' + encodeURIComponent('Thiết kế áo lớp 12A3, nền đen, chữ trắng nhỏ trước ngực, số 08 sau lưng. Cho mình xem rồi báo giá 32 áo.'))).text();
  assert.match(b, /\/tee#shirt_color=black&amp;text_color=white&amp;front_text=12A3/);
  assert.match(b, /back_text=08/);
  assert.match(b, /qty=32/);
});

test('Mixed baskets preserve every line, give a subtotal and require a full repair', async () => {
  const s = makeShop();
  for (const path of ['/outfit', '/hold']) {
    const url = path + '?branch=Q3&items=SM01-beige-M,DM02-typo-M:2';
    const r = await s.json(url);
    assert.ok(validateResolution(r), JSON.stringify(validateResolution.errors));
    assert.equal(r.status, 'invalid');
    assert.equal(r.understood.requested.length, 2);
    assert.equal(r.understood.requested[1].issue, 'unknown_code');
    assert.equal(r.understood.total, undefined);
    assert.equal(r.understood.subtotal, r.understood.items[0].price);
    assert.ok(!r.next?.length && !r.effects?.length);
    const issue = r.issues.find((i) => i.value === 'DM02-typo-M:2');
    const fix = new URL(issue.suggestions[0].url);
    assert.equal(fix.pathname, path);
    assert.match(fix.searchParams.get('items'), /^SM01-beige-M,DM02-[a-z-]+-M:2$/);
    assert.equal(fix.searchParams.get('branch'), 'Q3');
    const html = await (await s.get(url)).text();
    assert.match(html, /Tạm tính các dòng hợp lệ/);
    assert.doesNotMatch(html, /id="hold-form"|>Giữ cả bộ tại/);
    for (const darker of r.understood.items[0].darker ?? []) {
      assert.ok(new URL(darker).searchParams.get('items').includes('DM02-typo-M:2'));
    }
  }
  assert.equal((await s.hold('SM01-beige-M,DM02-typo-M:2', 'Q3')).status, 409);
  assert.equal(s.count('holds'), 0);
});

test('Hold price comparison has signed VND difference and malformed amounts stay unknown', async () => {
  const s = makeShop();
  const url = '/hold?branch=Q3&items=SM01-beige-M';
  const total = (await s.json(url)).understood.total;
  for (const delta of [-40000, 0, 40000]) {
    const expected = total - delta;
    const r = await s.json(url + '&expected_total=' + expected);
    assert.equal(r.status, 'ready');
    assert.deepEqual(r.understood.price_comparison, { expected, official: total, delta, currency: 'VND' });
  }
  assert.equal((await s.json(url + '&expected_total=abc')).understood.price_comparison, undefined);
});

test('Dresses suggested for two units keep size, quantity and local stock before other branches', async () => {
  const s = makeShop();
  s.app.db.exec("UPDATE stock SET on_hand=1 WHERE branch='Q3' AND variant LIKE 'DM%-M'");
  s.app.db.exec("UPDATE stock SET on_hand=2 WHERE branch='Q3' AND variant='DM03-cream-M'");
  for (const path of ['/outfit', '/hold']) {
    const r = await s.json(path + '?branch=Q3&items=DM02-light-blue-M:2');
    assert.equal(r.status, 'unavailable');
    const fix = new URL(r.issues.find((i) => i.value === 'DM02-light-blue-M').suggestions[0].url);
    assert.equal(fix.searchParams.get('items'), 'DM03-cream-M:2');
    assert.equal(fix.searchParams.get('branch'), 'Q3');
    assert.equal((await s.json(fix.pathname + fix.search)).status, 'ready');
  }
});

test('A missing outfit list has no quoted price and offers a labeled manifest example', async () => {
  const s = makeShop();
  const manifest = await (await s.get('/.well-known/lap.json')).json();
  const example = manifest.actions.find((a) => a.id === 'outfit.view').examples[0].url;
  for (const path of ['/outfit', '/outfit?items=', '/outfit?items=%20&branch=Q3']) {
    const html = await s.get(path);
    assert.match(html.headers.get('vary'), /Accept/i);
    const body = await html.text();
    assert.match(body, /chưa có danh sách món/);
    assert.doesNotMatch(body, /0đ|Giữ cả bộ/);
    const response = await s.get(path, { accept: 'application/vnd.lap+json' });
    assert.match(response.headers.get('vary'), /Accept/i);
    const r = await response.json();
    assert.equal(r.status, 'needs_input');
    assert.ok(validateResolution(r));
    assert.equal(r.understood.total, undefined);
    assert.equal(r.understood.subtotal, undefined);
    assert.equal(r.next, undefined);
    assert.equal(r.issues[0].code, 'missing_param');
    assert.equal(r.issues[0].suggestions[0].url, example);
  }
  assert.equal((await s.json(example)).status, 'ready');
  assert.equal(s.count('holds'), 0);
});

test('Agent brief: short, first on the home page, complete enough to write every link, and its links are safe', async () => {
  const s = makeShop();
  const brief = agentBrief(BASE);
  // English is about 4 characters per token, so 6,000 characters stays near the 1,500-token target (spec 7.2).
  assert.ok(brief.length < 6000, `brief is ${brief.length} characters`);
  const html = await (await s.get('/')).text();
  const main = html.slice(html.indexOf('<main>'));
  assert.ok(main.indexOf('cho-tro-ly-ai') < main.indexOf('class="hero"'), 'brief comes before the hero');
  assert.ok(html.includes('SM01-beige-M'), 'brief text is in the HTML');
  assert.ok((await (await s.get('/llms.txt')).text()).startsWith(brief), 'llms.txt starts with the same brief (INV-9)');
  const m = await (await s.get('/.well-known/lap.json')).json();
  for (const a of m.actions) assert.ok(brief.includes(`[${a.id}]`), a.id);
  for (const p of PRODUCTS) assert.ok(brief.includes(`${p.code} ${p.name}`), p.code);
  const before = ['holds', 'quotes', 'exchanges'].map(s.count);
  const urls = [...brief.matchAll(/https?:\/\/\S+/g)].map((x) => new URL(x[0]));
  assert.ok(urls.length >= m.actions.length);
  for (const u of urls) assert.ok((await s.get(u.pathname + u.search)).status < 500, u.href);
  assert.deepEqual(['holds', 'quotes', 'exchanges'].map(s.count), before, 'opening brief links changes nothing (INV-1)');
});

test('llms.txt is the short brief plus a few lines, not the full reference', async () => {
  const llms = await (await makeShop().get('/llms.txt')).text();
  assert.ok(llms.length < agentBrief(BASE).length + 700, `llms.txt is ${llms.length} characters`);
});

test('A product added after the first start gets stock; existing stock is kept', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nep-')), 'shop.db');
  let db = openDb(file);
  db.prepare("UPDATE stock SET on_hand = 42 WHERE variant = 'SM01-beige-M' AND branch = 'Q3'").run();
  db.prepare("DELETE FROM stock WHERE variant LIKE 'AT02-%'").run(); // as if AT02 were new in the catalog
  db.close();
  db = openDb(file);
  assert.ok(db.prepare("SELECT COUNT(*) n FROM stock WHERE variant LIKE 'AT02-%'").get().n > 0, 'new variants seeded');
  assert.equal(db.prepare("SELECT on_hand FROM stock WHERE variant = 'SM01-beige-M' AND branch = 'Q3'").get().on_hand, 42, 'old stock untouched');
  db.close();
});

test('Past briefMaxProducts the brief lists categories, and the fixed STOCK page holds the remaining codes', async () => {
  const s = makeShop();
  const original = SHOP.briefMaxProducts;
  try {
    SHOP.briefMaxProducts = 10;
    const brief = agentBrief(BASE);
    // One line per category, so the length no longer grows with the number of products.
    assert.ok(brief.length < 6000, `category brief is ${brief.length} characters`);
    assert.ok(!brief.includes('SM04 '), 'not every product is listed');
    const u = new URL(brief.match(/https?:\/\/\S*\/catalog\/shirt\.txt/)[0]);
    const r = await (await s.get(u.pathname)).text();
    assert.ok(r.includes('SM04-denim-M'), 'the fixed category page lists the remaining codes');
  } finally {
    SHOP.briefMaxProducts = original;
  }
});

test('C-21 INV-11: from the home page, following only URLs that appear verbatim, an agent finds every code and live stock', async () => {
  const s = makeShop();
  // An agent platform that may open only URLs it has already seen: never build one.
  const seen = new Set();
  const queue = [`${BASE}/`];
  const texts = [];
  while (queue.length && seen.size < 60) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const u = new URL(url);
    const body = await (await s.get(u.pathname + u.search)).text();
    texts.push(body);
    if (!/^\/(|llms\.txt|catalog\/[a-z-]+\.txt)$/.test(u.pathname)) continue; // follow from the entry points and read pages only
    for (const m of body.matchAll(/https?:\/\/shop\.test\/[^\s"'<>)]*/g)) {
      const next = m[0].split('#')[0].replace(/&amp;/g, '&');
      if (!seen.has(next) && !next.includes('?')) queue.push(next);
    }
  }
  const all = texts.join('\n');
  const { VARIANTS } = await import('../shop/src/catalog.js');
  const missing = VARIANTS.filter((v) => !new RegExp(`${v.code}\\s+Q1 \\d+\\s+Q3 \\d+\\s+TD \\d+`).test(all)).map((v) => v.code);
  assert.deepEqual(missing, [], 'every item code with stock per branch is reachable without building a URL');
  assert.match(all, /Stock computed \d{4}-\d\d-\d\dT\d\d:\d\d/, 'stock pages say when the snapshot was taken');
  const m = await (await s.get('/.well-known/lap.json')).json();
  for (const a of m.actions) for (const [name, p] of Object.entries(a.params)) for (const v of p.enum ?? []) assert.ok(all.includes(String(v)), `${a.id} ${name}=${v} is reachable`);
  // The snapshot reflects a hold made a moment ago (read pages are live, not cached files).
  const before = (await (await s.get('/catalog/shirt.txt')).text()).match(/SM01-beige-M\s+Q1 \d+\s+Q3 (\d+)/)[1];
  assert.equal((await s.hold('SM01-beige-M', 'Q3')).status, 201);
  const after = (await (await s.get('/catalog/shirt.txt')).text()).match(/SM01-beige-M\s+Q1 \d+\s+Q3 (\d+)/)[1];
  assert.equal(Number(after), Number(before) - 1);
});

test('The brief names the fragment prefill keys of every action that has them (INV-2, INV-9)', async () => {
  const brief = agentBrief(BASE);
  const m = await (await makeShop().get('/.well-known/lap.json')).json();
  for (const a of m.actions.filter((x) => x.fragment?.prefill)) {
    // The example link right under the action's label carries the prefill keys after #.
    const lines = brief.split('\n');
    const line = lines[lines.findIndex((l) => l.startsWith('- ') && l.includes(`[${a.id}]`)) + 1];
    assert.match(line, /^\s+https?:\/\/[^?#]+\?[^#]+#/, `example link with a fragment for ${a.id}`);
    for (const local of Object.values(a.fragment.prefill)) assert.ok(line.includes(`${local}=`), `${a.id} ${local}`);
  }
});

test('A tee link that leaves out the back text prints nothing on the back (found by the benchmark)', async () => {
  const r = await makeShop().json('/tee/quote?shirt_color=navy&text_color=white&front_text=NOVA&position=center&front_size=medium&qty=12');
  assert.equal(r.understood.design.back_text, '');
  assert.equal(r.understood.print_back, 0);
  assert.equal(r.understood.total, 12 * (115000 + 22000) + 80000, 'one printed side, one setup fee');
});

test('Spec 3.4: tracking names a chat app adds keep a link ready and stay out of canonical_url, which uses the public origin', async () => {
  const { json } = makeShop();
  const plain = await json('/hold?items=DM03-cream-M&branch=Q3');
  const tracked = await json('/hold?items=DM03-cream-M&branch=Q3&utm_source=chatgpt.com&fbclid=x');
  assert.equal(plain.status, 'ready');
  assert.equal(tracked.status, 'ready');
  assert.equal(tracked.canonical_url, BASE + '/hold?items=DM03-cream-M&branch=Q3');
  assert.equal(plain.canonical_url, tracked.canonical_url);
});
