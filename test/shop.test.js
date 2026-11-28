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
  const login = async (user) => (await post('/api/dang-nhap', { user })).headers.get('set-cookie').split(';')[0];
  const count = (table) => app.db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n;
  /** Resolve a hold link, then commit it the way the page does. */
  const hold = async (mon, cn, extra = {}) => {
    const r = await json(`/giu?mon=${encodeURIComponent(mon)}&cn=${cn}`);
    return post('/api/giu', { mon, cn, version: r.understood.seen_version, ten: 'Khách thử', sdt: '0901234567', ...extra }, extra.key ? { key: extra.key } : {});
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
  assert.equal((await s.get('/api/giu')).status, 404, 'no GET commit endpoint');
});

test('C-06 resolutions validate and carry no personal data; C-04 soft failures come with suggestions', async () => {
  const s = makeShop();
  const links = [
    '/tim?loai=so-mi&mau=trang&size=M&cn=Q3', '/bo?mon=SM01-be-M,QK01-xanh-reu-M&co=sneaker-trang&cn=Q3&ngansach=900000',
    '/giu?mon=SM01-be-M&cn=Q3', '/giu?mon=SM99-be-M&cn=Q3', '/giu?mon=SM01-trang-M&cn=Q3', '/bo?mon=KH01-be-M,QT01-den-M&cn=Q3&ngansach=900000',
    '/ao-nhom/bao-gia?truoc=12A3&sl=32', '/ao-nhom/bao-gia?nen=tim&sl=0', '/ao-nhom/gui?truoc=12A3&sl=32', '/giu/huy?ma=GIU-NOPE', '/doi-size?don=DH-LAN-01&mon=SM02-trang-M&size=L&cn=Q3',
  ];
  for (const l of links) {
    const r = await s.json(l);
    assert.ok(validateResolution(r), `${l}: ${JSON.stringify(validateResolution.errors)}`);
    assert.ok(!/0900000001|Chị Lan|DH-LAN-01.*SM02/.test(JSON.stringify(r)), `${l} leaks personal data`);
    if (r.status !== 'ready') assert.ok(r.issues.some((i) => i.suggestions?.length) || r.issues.some((i) => i.code === 'needs_consent' || i.code === 'expired' || i.code === 'unknown_code' && i.param === 'ma' || i.param === 'sl' || i.param === 'nen'), `${l} has no suggestion`);
  }
  const wrong = await s.json('/giu?mon=SM99-be-M&cn=Q3');
  assert.ok(wrong.issues[0].suggestions.length, 'unknown code suggests real products');
  const sold = await s.json('/giu?mon=SM01-trang-M&cn=Q3');
  assert.equal(sold.status, 'unavailable');
  assert.ok(sold.issues[0].suggestions.some((x) => /khác màu|chi nhánh/.test(x.label)), 'out of size explains the difference');
  const over = await s.json('/bo?mon=KH01-be-M,QT01-den-M&cn=Q3&ngansach=900000');
  assert.ok(over.issues.some((i) => i.param === 'ngansach' && i.suggestions.length));
});

test('C-05 an agent-supplied total (trusted: false) never changes the outcome', async () => {
  const s = makeShop();
  const honest = await s.json('/giu?mon=SM01-be-M,QK01-xanh-reu-M&cn=Q3');
  const lied = await s.json('/giu?mon=SM01-be-M,QK01-xanh-reu-M&cn=Q3&tong=1000');
  assert.equal(lied.understood.total, honest.understood.total);
  assert.equal(lied.understood.seen_version, honest.understood.seen_version);
  assert.ok(lied.issues.some((i) => i.code === 'value_updated'));
});

test('C-07 the same idempotency key twice creates one hold; C-08 a stale version is rejected', async () => {
  const s = makeShop();
  const a = await s.hold('SM01-be-M', 'Q3', { key: 'same' });
  const b = await s.hold('SM01-be-M', 'Q3', { key: 'same' });
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.equal((await a.json()).id, (await b.json()).id);
  assert.equal(s.count('holds'), 1);
  const stale = await s.post('/api/giu', { mon: 'SM01-be-M', cn: 'Q3', version: 'old-version', ten: 'Khách', sdt: '0901234567' });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).error, 'changed');
  assert.equal(s.count('holds'), 1);
});

test('CSRF: commits from another origin or without an origin are refused', async () => {
  const s = makeShop();
  const r = await s.json('/giu?mon=SM01-be-M&cn=Q3');
  const body = { mon: 'SM01-be-M', cn: 'Q3', version: r.understood.seen_version, ten: 'Khách', sdt: '0901234567' };
  assert.equal((await s.post('/api/giu', body, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await s.post('/api/giu', body, { origin: null })).status, 403);
  assert.equal(s.count('holds'), 0);
});

test('Two customers race for the last item: exactly one wins, the other gets a clear 409', async () => {
  const s = makeShop();
  // QT01-den-L at Quan 3 has exactly one left in the demo data.
  const [a, b] = await Promise.all([s.hold('QT01-den-L', 'Q3'), s.hold('QT01-den-L', 'Q3')]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  const loser = a.status === 409 ? await a.json() : await b.json();
  assert.equal(loser.error, 'unavailable');
  assert.match(loser.message, /vừa hết/);
  assert.equal(s.count('holds'), 1);
});

test('A set is held whole or not at all', async () => {
  const s = makeShop();
  const r = await s.json('/giu?mon=SM01-be-M,QT01-den-L&cn=Q3');
  await s.hold('QT01-den-L', 'Q3'); // someone takes the last trousers
  const res = await s.post('/api/giu', { mon: 'SM01-be-M,QT01-den-L', cn: 'Q3', version: r.understood.seen_version, ten: 'Khách', sdt: '0901234567' });
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.ok(body.issues.some((i) => i.value === 'QT01-den-L' && i.suggestions.length), 'names the missing item and offers a replacement');
  assert.equal(s.app.db.prepare("SELECT COUNT(*) n FROM hold_items WHERE variant = 'SM01-be-M'").get().n, 0, 'the shirt was not held alone');
});

test('C-09 receipts: state, JSON, unguessable ids; cancel returns stock exactly once; expiry needs no visitor', async () => {
  const s = makeShop();
  const stock = async () => (await (await s.get('/data/catalog.json')).json()).products.find((p) => p.code === 'SM01').variants.find((v) => v.code === 'SM01-be-M').stock.Q3;
  const start = await stock();
  const a = await (await s.hold('SM01-be-M', 'Q3')).json();
  const b = await (await s.hold('SM01-be-M', 'Q3')).json();
  assert.match(a.id, /^GIU-[A-Z0-9x]{8}$/i);
  assert.notEqual(a.id.slice(4), b.id.slice(4));
  assert.equal(await stock(), start - 2);
  const receipt = await s.json(`/giu/${a.id}`);
  assert.equal(receipt.state, 'committed');
  assert.ok(receipt.links.undo);
  assert.ok(!JSON.stringify(receipt).includes('0901234567'));
  assert.equal((await s.post(`/api/giu/${a.id}/huy`, {})).status, 200);
  assert.equal((await s.post(`/api/giu/${a.id}/huy`, {})).status, 409, 'second cancel does nothing');
  assert.equal(await stock(), start - 1, 'stock came back exactly once');
  assert.equal((await s.json(`/giu/${a.id}`)).state, 'cancelled');
  // Expiry: move the server clock past the hold window; nobody opens the receipt first.
  s.clock.t += (SHOP.holdHours + 1) * HOUR;
  assert.equal(await stock(), start, 'expired hold released stock by itself');
  assert.equal((await s.json(`/giu/${b.id}`)).state, 'expired');
  assert.equal((await s.post(`/api/giu/${b.id}/huy`, {})).status, 409);
});

test('C-10 resolve pages and receipts are not cached or indexed and send no referrer', async () => {
  const s = makeShop();
  for (const p of ['/giu?mon=SM01-be-M&cn=Q3', '/bo?mon=SM01-be-M', '/ao-nhom/gui?sl=32']) {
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
    const page = await (await s.get('/giu?mon=SM01-be-M&cn=Q3')).text();
    assert.match(m.actions.find((a) => a.id === 'hold.create').summary, /36 hours/);
    assert.equal(m.actions.find((a) => a.id === 'hold.create').undo.within_seconds, 36 * 3600);
    assert.match(llms, /Giữ cả bộ 36 giờ/);
    assert.match(await (await s.get('/')).text(), /Giữ cả bộ 36 giờ/);
    assert.match(page, /36 giờ/);
  } finally {
    SHOP.holdHours = original;
  }
});

test('Story A: two different outfits under budget in stock at Quan 3; swap only the trousers; hold the set', async () => {
  const s = makeShop();
  const html = await (await s.get('/phoi?dip=dam-cuoi&co=sneaker-trang&ngansach=900000&cn=Q3&size=M')).text();
  const sets = [...html.matchAll(/href="([^"]*\/bo\?[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  assert.equal(sets.length, 2);
  const first = new URL(sets[0]);
  const outfit = await s.json(first.pathname + first.search);
  assert.equal(outfit.status, 'ready');
  assert.ok(outfit.understood.total <= 900000);
  assert.deepEqual(outfit.understood.owned, ['sneaker-trang']);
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
  const res = await s.hold(hold.searchParams.get('mon'), hold.searchParams.get('cn'));
  assert.equal(res.status, 201);
});

test('Story B: tee design link, tiered quote that follows the quantity, quote request with receipt', async () => {
  const s = makeShop();
  const design = 'nen=den&chu=trang&truoc=12A3&vt=nguc-trai&co=nho&sau=08&cosau=lon';
  const q32 = await s.json(`/ao-nhom/bao-gia?${design}&sl=32`);
  assert.equal(q32.status, 'ready');
  assert.equal(q32.understood.per_tee, 99000 + 15000 + 30000);
  assert.equal(q32.understood.total, 144000 * 32);
  assert.equal(q32.understood.setup, 0);
  const q12 = await s.json(`/ao-nhom/bao-gia?${design}&sl=12`);
  assert.equal(q12.understood.total, (115000 + 15000 + 30000) * 12 + 2 * 80000);
  assert.ok((await s.get('/ao-nhom/gui?' + design + '&sl=32')).ok);
  const changed = await s.post('/api/bao-gia', { ...Object.fromEntries(new URLSearchParams(design)), sl: 32, total: 1, ten: 'Lớp trưởng', sdt: '0901234567' });
  assert.equal(changed.status, 409);
  const ok = await s.post('/api/bao-gia', { ...Object.fromEntries(new URLSearchParams(design)), sl: 32, total: q32.understood.total, ten: 'Lớp trưởng', sdt: '0901234567' });
  assert.equal(ok.status, 201);
  const { id } = await ok.json();
  const receipt = await s.json(`/bao-gia/${id}`);
  assert.equal(receipt.result.total, 144000 * 32);
  assert.equal(receipt.result.design.truoc, '12A3');
});

test('Size exchange: sign-in required, other customers\' orders look like missing ones, rules and stock checked', async () => {
  const s = makeShop();
  const body = { don: 'DH-LAN-01', mon: 'SM02-trang-M', size: 'L', cn: 'Q3' };
  assert.equal((await s.post('/api/doi-size', body)).status, 401);
  const minh = await s.login('khach-minh');
  const foreign = await s.post('/api/doi-size', body, { cookie: minh });
  assert.equal(foreign.status, 404);
  assert.doesNotMatch(await foreign.text(), /SM02|Lan/);
  const lan = await s.login('khach-lan');
  const late = await s.post('/api/doi-size', { don: 'DH-LAN-02', mon: 'AT01-den-M', size: 'L', cn: 'Q1' }, { cookie: lan });
  assert.equal(late.status, 409);
  assert.match((await late.json()).message, /30 ngày/);
  const ok = await s.post('/api/doi-size', body, { cookie: lan });
  assert.equal(ok.status, 201);
  const { id } = await ok.json();
  assert.equal((await s.app.request(`/doi-size/${id}?lap=json`, { headers: { cookie: minh } })).status, 404, 'receipt is private');
  assert.equal((await s.app.request(`/doi-size/${id}?lap=json`, { headers: { cookie: lan } })).status, 200);
  assert.equal((await s.post('/api/doi-size', body, { cookie: lan })).status, 409, 'no second pending exchange for the same item');
});

test('Owner area: owner only; stock question and an internal draft with an honest status', async () => {
  const s = makeShop();
  assert.equal((await s.get('/chu-shop')).status, 303);
  const lan = await s.login('khach-lan');
  assert.equal((await s.post('/api/chu-shop/nhap', { bai: 'Q3' }, { cookie: lan })).status, 401);
  const owner = await s.login('chu-shop');
  const page = await (await s.app.request('/chu-shop?size=M&cn=Q3&bai=Q1', { headers: { cookie: owner } })).text();
  assert.match(page, /Áo thun cotton dày, đen, size M/);
  assert.match(page, /Lưu nháp nội bộ/);
  const saved = await s.post('/api/chu-shop/nhap', { bai: 'Q1' }, { cookie: owner });
  assert.equal(saved.status, 201);
  assert.equal(s.app.db.prepare('SELECT status FROM drafts').get().status, 'Nháp nội bộ (chưa kết nối kênh đăng)');
});

test('Ask box understands the two demo stories without a model', async () => {
  const s = makeShop();
  const a = await (await s.get('/hoi?q=' + encodeURIComponent('Thứ Bảy mình đi đám cưới ngoài trời, muốn đi đôi sneaker trắng đang có. Phối cho mình cả bộ dưới 900.000đ, còn size ở Quận 3 để thử.'))).text();
  assert.match(a, /\/phoi\?dip=dam-cuoi&amp;co=sneaker-trang&amp;ngansach=900000&amp;cn=Q3/);
  const b = await (await s.get('/hoi?q=' + encodeURIComponent('Thiết kế áo lớp 12A3, nền đen, chữ trắng nhỏ trước ngực, số 08 sau lưng. Cho mình xem rồi báo giá 32 áo.'))).text();
  assert.match(b, /\/ao-nhom#nen=den&amp;chu=trang&amp;truoc=12A3/);
  assert.match(b, /sau=08/);
  assert.match(b, /sl=32/);
});

test('Mixed baskets preserve every line, give a subtotal and require a full repair', async () => {
  const s = makeShop();
  for (const path of ['/bo', '/giu']) {
    const url = path + '?cn=Q3&mon=SM01-be-M,DM02-typo-M:2';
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
    assert.match(fix.searchParams.get('mon'), /^SM01-be-M,DM02-[a-z-]+-M:2$/);
    assert.equal(fix.searchParams.get('cn'), 'Q3');
    const html = await (await s.get(url)).text();
    assert.match(html, /Tạm tính các dòng hợp lệ/);
    assert.doesNotMatch(html, /id="hold-form"|>Giữ cả bộ tại/);
    for (const darker of r.understood.items[0].darker ?? []) {
      assert.ok(new URL(darker).searchParams.get('mon').includes('DM02-typo-M:2'));
    }
  }
  assert.equal((await s.hold('SM01-be-M,DM02-typo-M:2', 'Q3')).status, 409);
  assert.equal(s.count('holds'), 0);
});

test('Hold price comparison has signed VND difference and malformed amounts stay unknown', async () => {
  const s = makeShop();
  const url = '/giu?cn=Q3&mon=SM01-be-M';
  const total = (await s.json(url)).understood.total;
  for (const delta of [-40000, 0, 40000]) {
    const expected = total - delta;
    const r = await s.json(url + '&tong=' + expected);
    assert.equal(r.status, 'ready');
    assert.deepEqual(r.understood.price_comparison, { expected, official: total, delta, currency: 'VND' });
  }
  assert.equal((await s.json(url + '&tong=abc')).understood.price_comparison, undefined);
});

test('Dresses suggested for two units keep size, quantity and local stock before other branches', async () => {
  const s = makeShop();
  s.app.db.exec("UPDATE stock SET on_hand=1 WHERE branch='Q3' AND variant LIKE 'DM%-M'");
  s.app.db.exec("UPDATE stock SET on_hand=2 WHERE branch='Q3' AND variant='DM03-kem-M'");
  for (const path of ['/bo', '/giu']) {
    const r = await s.json(path + '?cn=Q3&mon=DM02-xanh-nhat-M:2');
    assert.equal(r.status, 'unavailable');
    const fix = new URL(r.issues.find((i) => i.value === 'DM02-xanh-nhat-M').suggestions[0].url);
    assert.equal(fix.searchParams.get('mon'), 'DM03-kem-M:2');
    assert.equal(fix.searchParams.get('cn'), 'Q3');
    assert.equal((await s.json(fix.pathname + fix.search)).status, 'ready');
  }
});

test('A missing outfit list has no quoted price and offers a labeled manifest example', async () => {
  const s = makeShop();
  const manifest = await (await s.get('/.well-known/lap.json')).json();
  const example = manifest.actions.find((a) => a.id === 'outfit.view').examples[0].url;
  for (const path of ['/bo', '/bo?mon=', '/bo?mon=%20&cn=Q3']) {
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
  assert.ok(brief.length < 4500, `brief is ${brief.length} characters`);
  const html = await (await s.get('/')).text();
  const main = html.slice(html.indexOf('<main>'));
  assert.ok(main.indexOf('cho-tro-ly-ai') < main.indexOf('class="hero"'), 'brief comes before the hero');
  assert.ok(html.includes('SM01-be-M'), 'brief text is in the HTML');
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
  db.prepare("UPDATE stock SET on_hand = 42 WHERE variant = 'SM01-be-M' AND branch = 'Q3'").run();
  db.prepare("DELETE FROM stock WHERE variant LIKE 'AT02-%'").run(); // as if AT02 were new in the catalog
  db.close();
  db = openDb(file);
  assert.ok(db.prepare("SELECT COUNT(*) n FROM stock WHERE variant LIKE 'AT02-%'").get().n > 0, 'new variants seeded');
  assert.equal(db.prepare("SELECT on_hand FROM stock WHERE variant = 'SM01-be-M' AND branch = 'Q3'").get().on_hand, 42, 'old stock untouched');
  db.close();
});

test('Past briefMaxProducts the brief lists categories with a lap=json link that returns the codes', async () => {
  const s = makeShop();
  const original = SHOP.briefMaxProducts;
  try {
    SHOP.briefMaxProducts = 10;
    const brief = agentBrief(BASE);
    // One line per category, so the length no longer grows with the number of products.
    assert.ok(brief.length < 4500, `category brief is ${brief.length} characters`);
    assert.ok(!brief.includes('SM04 '), 'not every product is listed');
    const u = new URL(brief.match(/https?:\/\/\S*\/tim\?loai=so-mi&lap=json/)[0]);
    const r = await (await s.get(u.pathname + u.search)).text();
    assert.ok(r.includes('SM04'), 'the category link lists the remaining codes');
  } finally {
    SHOP.briefMaxProducts = original;
  }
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
