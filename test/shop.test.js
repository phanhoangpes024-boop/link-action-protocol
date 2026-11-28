// The "nep." demo shop: LAP conformance (PROTOCOL 12.2) and the business rules behind the two demo stories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { createShop } from '../shop/src/app.js';
import { SHOP } from '../shop/src/catalog-data.js';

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
    assert.match(llms, /36 hours/);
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
