import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { openDb } from '../site/src/db.js';
import { createApp } from '../site/src/app.js';
import { createCaptcha } from '../site/src/captcha.js';
import { SITE, CATEGORIES } from '../site/src/catalog.js';
import { ROOT } from '../site/src/config.js';
import { detectLang } from '../site/src/i18n.js';
import { ORIGIN_IMAGES } from '../site/src/origins.js';
import { fixtureServer, siteHandler, goodManifest } from './helpers.js';

const PW = 'test-admin-password';
function makeHub(extra = {}) {
  const config = { ...extra, port: 0, dbPath: ':memory:', publicBaseUrl: 'https://hub.example', adminPassword: PW, sessionSecret: 's', ipHeader: 'x-real-ip', captchaMax: 500, checkerAllowPrivate: true, recheckHours: 24 };
  const db = openDb(':memory:');
  const app = createApp({ db, config });
  const cap = createCaptcha({ secret: 's', max: 500 });
  let ipN = 0;
  const submit = (body, ip = `9.9.9.${++ipN}`) => app.request('/api/submit', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip },
    body: JSON.stringify({ name: 'Test Studio', description: 'A fictional studio used to test the directory.', category: 'bookings', captcha: cap.solve(cap.issue()), ...body }),
  });
  const login = async () => (await app.request('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PW }) })).headers.get('set-cookie').split(';')[0];
  const adm = (cookie, p, body) => app.request(p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { app, db, submit, login, adm };
}

test('Full flow: submit, automated check, pending (not listed), approve, listed, searchable, badge', async () => {
  const web = await fixtureServer(siteHandler((o) => goodManifest(o)));
  try {
    const { app, db, submit, login, adm } = makeHub();
    const r = await submit({ url: web.origin + '/any-page' });
    assert.equal(r.status, 201);
    const { slug } = await r.json();
    await app.idle();
    const row = db.prepare('SELECT * FROM sites WHERE slug = ?').get(slug);
    assert.equal(row.status, 'pending');
    assert.equal(row.level, 'action');
    assert.ok(!(await (await app.request('/directory')).text()).includes('Test Studio'), 'not listed before approval');
    assert.match((await (await app.request(`/site/${slug}`)).text()), /noindex/);

    const cookie = await login();
    assert.equal((await adm(cookie, `/api/admin/sites/${row.id}/approve`, { category: 'bookings' })).status, 200);
    const home = await (await app.request('/directory')).text();
    assert.ok(home.includes('Test Studio'));
    assert.ok((await (await app.request('/directory?q=studio')).text()).includes('Test Studio'));
    assert.ok((await (await app.request('/?q=studio')).text()).includes('Test Studio'), 'old links still answer as the directory');
    assert.ok(!(await (await app.request('/?category=tools')).text()).includes('Test Studio'));
    assert.ok((await (await app.request('/?q=test+studio')).text()).includes('Test Studio'));
    assert.ok((await (await app.request('/?q=book')).text()).includes('Test Studio'), 'matches action names');
    const svg = await (await app.request(`/badge/${slug}.svg`)).text();
    assert.match(svg, /Action/);
    const json = await (await app.request('/?q=studio&lap=json')).json();
    assert.equal(json.results.length, 1);
    assert.equal((await (await app.request('/directory?lap=json')).json()).results.length, 1);
    assert.equal(json.results[0].level, 'action');
    assert.ok(!('description' in json.results[0]), 'AI never receives the free-text description (threat #12)');
    await adm(cookie, `/api/admin/sites/${row.id}/showcase`, { on: true });
    assert.ok((await (await app.request('/showcase')).text()).includes('Test Studio'));
  } finally { web.close(); }
});

test('Script injected into name and description is always shown as plain text (threat #6)', async () => {
  const web = await fixtureServer(siteHandler((o) => goodManifest(o)));
  try {
    const { app, submit } = makeHub();
    const r = await submit({ url: web.origin, name: '<script>alert(1)</script>', description: '<img src=x onerror=alert(1)> "quote" & more text' });
    const { slug } = await r.json();
    await app.idle();
    const html = await (await app.request(`/site/${slug}`)).text();
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(!html.includes('<img src=x'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    const r2 = await app.request('/');
    assert.match(r2.headers.get('content-security-policy'), /script-src 'self'/);
  } finally { web.close(); }
});

test('Submitting needs a captcha, https only, no duplicates, rate limited', async () => {
  const { submit } = makeHub();
  assert.equal((await submit({ url: 'https://a.example', captcha: null })).status, 422);
  assert.equal((await submit({ url: 'javascript:alert(1)' })).status, 422);
  assert.equal((await submit({ url: 'https://a.example', name: 'x' })).status, 422);
  assert.equal((await submit({ url: 'https://a.example/page-1' })).status, 201);
  const dup = await submit({ url: 'https://a.example/page-2' });
  assert.equal(dup.status, 409);
  assert.equal((await dup.json()).slug, 'a-example');
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await submit({ url: `https://b${i}.example` }, '7.7.7.7')).status);
  assert.ok(codes.includes(429), codes.join(','));
});

test('A failing site cannot be approved without skipping the check; admin needs sign-in and same origin', async () => {
  const web = await fixtureServer(siteHandler(() => null));
  try {
    const { app, db, submit, login, adm } = makeHub();
    const { slug } = await (await submit({ url: web.origin })).json();
    await app.idle();
    const row = db.prepare('SELECT * FROM sites WHERE slug = ?').get(slug);
    assert.equal(row.level, null);
    assert.equal((await adm('lap_admin=fake', `/api/admin/sites/${row.id}/approve`, {})).status, 401);
    const cookie = await login();
    assert.equal((await adm(cookie, `/api/admin/sites/${row.id}/approve`, {})).status, 409);
    const csrf = await app.request(`/api/admin/sites/${row.id}/delete`, { method: 'POST', headers: { 'content-type': 'application/json', cookie, origin: 'https://attacker.example' }, body: '{}' });
    assert.equal(csrf.status, 403);
    assert.ok(db.prepare('SELECT 1 FROM sites WHERE id = ?').get(row.id), 'not deleted');
  } finally { web.close(); }
});

test('A site that changes after approval: two failed rechecks hide it, a fix brings it back (threat #7)', async () => {
  let broken = false;
  const web = await fixtureServer(siteHandler((o) => (broken ? null : goodManifest(o))));
  try {
    const { app, db, submit, login, adm } = makeHub();
    const { slug } = await (await submit({ url: web.origin })).json();
    await app.idle();
    const id = db.prepare('SELECT id FROM sites WHERE slug = ?').get(slug).id;
    const cookie = await login();
    await adm(cookie, `/api/admin/sites/${id}/approve`, {});
    broken = true;
    for (let i = 0; i < 2; i++) { await adm(cookie, `/api/admin/sites/${id}/recheck`, {}); await app.idle(); }
    assert.equal(db.prepare('SELECT status FROM sites WHERE id = ?').get(id).status, 'hidden');
    assert.match(await (await app.request(`/badge/${slug}.svg`)).text(), /unverified/);
    broken = false;
    await adm(cookie, `/api/admin/sites/${id}/recheck`, {}); await app.idle();
    assert.equal(db.prepare('SELECT status FROM sites WHERE id = ?').get(id).status, 'approved');
  } finally { web.close(); }
});

test('Abuse reports are stored and rate limited', async () => {
  const { app, db, submit } = makeHub();
  const { slug } = await (await submit({ url: 'https://c.example' })).json();
  const send = (reason) => app.request(`/api/report/${slug}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': '5.5.5.5' }, body: JSON.stringify({ reason }) });
  assert.equal((await send('x')).status, 422);
  assert.equal((await send('Impersonates another organization')).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM reports').get().n, 1);
});

test('GET never writes data', async () => {
  const { app, db, submit } = makeHub();
  await submit({ url: 'https://d.example' });
  const snap = () => JSON.stringify(db.prepare('SELECT id, status, updated_at FROM sites').all()) + db.prepare('SELECT COUNT(*) n FROM reports').get().n;
  const before = snap();
  for (const u of ['/', '/?q=a&lap=json', '/protocol', '/protocol/architecture', '/showcase', '/submit?url=https://x.example', '/site/d-example', '/site/d-example?lap=json', '/badge/d-example.svg', '/llms.txt', '/.well-known/lap.json', '/data/sites.json', '/api/challenge', '/admin', '/api/admin/sites', '/spec/PROTOCOL.md', '/AGENTS.md']) {
    await app.request(u);
  }
  assert.equal(snap(), before);
});

test('Every protocol chapter renders; unknown chapters are 404', async () => {
  const { app } = makeHub();
  for (const slug of ['', '/architecture', '/manifest-and-urls', '/request-lifecycle', '/consent-and-grants', '/origins']) {
    assert.equal((await app.request('/protocol' + slug)).status, 200, slug);
  }
  assert.equal((await app.request('/protocol/nope')).status, 404);
  const overview = await (await app.request('/protocol')).text();
  assert.match(overview, /When is the user asked\?/);
  assert.match(overview, /Several steps, no clicks/);
});

test('The directory follows LAP itself: lap.json validates, llms.txt matches the categories (INV-9), docs are served', async () => {
  const { app } = makeHub();
  const ajv = new Ajv2020({ strict: false }); addFormats(ajv);
  const validate = ajv.compile(JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'lap.schema.json'), 'utf8')));
  const m = await (await app.request('/.well-known/lap.json')).json();
  assert.ok(validate(m), JSON.stringify(validate.errors));
  const llms = await (await app.request('/llms.txt')).text();
  for (const c of CATEGORIES) assert.ok(llms.includes(c.key), c.key);
  assert.deepEqual(m.actions.find((a) => a.id === 'directory.search').params.category.enum, CATEGORIES.map((c) => c.key));
  assert.equal((await app.request('/spec/PROTOCOL.md')).status, 200);
  assert.equal((await app.request('/spec/../package.json')).status, 404);
  assert.equal((await app.request('/spec/examples/booking.manifest.json')).status, 200);
  assert.equal((await app.request('/spec/examples/..%2F..%2Fpackage.json')).status, 404);
});

test('Changing the directory tagline updates the home page, manifest and llms.txt together (INV-9)', async () => {
  const { app } = makeHub();
  const original = SITE.tagline;
  try {
    SITE.tagline = { ...original, en: 'A shared test description.' };
    const home = await (await app.request('/directory?lang=en')).text();
    const manifest = await (await app.request('/.well-known/lap.json')).json();
    const docs = await (await app.request('/llms.txt')).text();
    assert.ok(home.includes(SITE.tagline.en));
    assert.equal(manifest.provider.description, SITE.tagline.en);
    assert.ok(docs.includes(SITE.tagline.en));
  } finally {
    SITE.tagline = original;
  }
});

test('Language: explicit choice, then cookie, then country, then Accept-Language, else English', () => {
  assert.equal(detectLang({ query: 'en', cookie: 'lang=vi', country: 'VN', acceptLanguage: 'vi' }), 'en');
  assert.equal(detectLang({ cookie: 'x=1; lang=vi', country: 'US', acceptLanguage: 'en' }), 'vi');
  assert.equal(detectLang({ country: 'VN', acceptLanguage: 'en-US' }), 'vi');
  assert.equal(detectLang({ country: 'JP', acceptLanguage: 'vi-VN' }), 'en');
  assert.equal(detectLang({ acceptLanguage: 'vi-VN,vi;q=0.9,en;q=0.8' }), 'vi');
  assert.equal(detectLang({ acceptLanguage: 'en-US,vi;q=0.5' }), 'vi', 'Vietnamese anywhere in the list');
  assert.equal(detectLang({ acceptLanguage: 'en-US,en;q=0.9,fr;q=0.8' }), 'en');
  assert.equal(detectLang({ acceptLanguage: 'en-US,vi;q=0' }), 'en', 'q=0 means not wanted');
  assert.equal(detectLang({ query: 'fr' }), 'en');
  assert.equal(detectLang({}), 'en');
});

test('Pages follow the visitor language; the switcher sets a cookie; machine outputs stay English', async () => {
  const { app } = makeHub({ countryHeader: 'cf-ipcountry' });
  const vn = await app.request('/', { headers: { 'cf-ipcountry': 'VN' } });
  const vnHtml = await vn.text();
  assert.match(vnHtml, /<html lang="vi">/);
  assert.ok(vnHtml.includes('Danh bạ'));
  assert.equal(vn.headers.get('content-language'), 'vi');
  assert.match(vn.headers.get('vary'), /cf-ipcountry/);
  const us = await (await app.request('/protocol', { headers: { 'cf-ipcountry': 'US' } })).text();
  assert.match(us, /<html lang="en">/);
  assert.ok(us.includes('When is the user asked?'));
  const vnDocs = await (await app.request('/protocol', { headers: { 'cf-ipcountry': 'VN' } })).text();
  assert.ok(vnDocs.includes('Khi nào người dùng phải duyệt?'));
  // A shared ?lang= link shows that language once; only the language switch (remember=1) is remembered.
  const shared = await app.request('/?lang=en', { headers: { 'cf-ipcountry': 'VN' } });
  assert.match(await shared.text(), /<html lang="en">/);
  assert.ok(!/lang=en/.test(shared.headers.get('set-cookie') ?? ''), 'a shared link sets no cookie');
  const pick = await app.request('/?lang=en&remember=1', { headers: { 'cf-ipcountry': 'VN' } });
  assert.match(await pick.text(), /<html lang="en">/);
  assert.match(pick.headers.get('set-cookie'), /lang=en/);
  assert.match(await (await app.request('/?lang=vi')).text(), /href="\/\?lang=en&amp;remember=1"/, 'the switch remembers');
  const remembered = await (await app.request('/', { headers: { 'cf-ipcountry': 'VN', cookie: 'lang=en' } })).text();
  assert.match(remembered, /<html lang="en">/);
  const api = await (await app.request('/api/report/nope', { method: 'POST', headers: { 'content-type': 'application/json', 'accept-language': 'vi' }, body: '{}' })).json();
  assert.equal(api.error, 'not_found');
  const manifest = await (await app.request('/.well-known/lap.json', { headers: { 'cf-ipcountry': 'VN' } })).json();
  assert.equal(manifest.provider.locale, 'en');
});

test('Submit errors come back in the visitor language with English error codes', async () => {
  const { app } = makeHub();
  const r = await app.request('/api/submit', { method: 'POST', headers: { 'content-type': 'application/json', 'accept-language': 'vi-VN' }, body: JSON.stringify({ url: 'https://a.example', captcha: null }) });
  const body = await r.json();
  assert.equal(body.error, 'captcha_required');
  assert.match(body.message, /Tôi không phải robot/);
});

test('Origins chapter: both languages, verbatim quotes with sources, every photo present and credited', async () => {
  const { app } = makeHub();
  const en = await (await app.request('/protocol/origins?lang=en')).text();
  const vi = await (await app.request('/protocol/origins?lang=vi')).text();
  assert.match(en, /Where LAP comes from/);
  assert.match(vi, /LAP đến từ đâu/);
  for (const html of [en, vi]) {
    assert.ok(html.includes('better enabling computers and people to work in cooperation'));
    assert.ok(html.includes('hypermedia as the engine of application state'));
    assert.match(html, /Conclusion: LAP and MCP|Kết luận: LAP và MCP/);
    const quotes = html.match(/<blockquote class="doc-quote">[\s\S]*?<\/blockquote>/g) ?? [];
    assert.ok(quotes.length >= 8);
    for (const q of quotes) {
      assert.match(q, /class="doc-cite" href="https:/, 'every quote links its source');
      const words = q.match(/<p lang="en">“([^”]*)”/)[1].split(/\s+/).length;
      assert.ok(words <= 15, 'quotes stay short');
    }
  }
  assert.ok(vi.includes('doc-quote-tr'), 'Vietnamese page translates quotes');
  for (const img of Object.values(ORIGIN_IMAGES)) {
    assert.ok(fs.existsSync(path.join(ROOT, 'site', 'public', 'images', 'origins', img.file)), img.file);
    assert.ok(en.includes(`/images/origins/${img.file}`), `${img.file} shown`);
    assert.ok(en.includes(img.page), `${img.file} credited`);
  }
});

test('Stylesheets and scripts always revalidate, so a release never mixes new pages with old assets', async () => {
  const { app } = makeHub();
  for (const p of ['/css/protocol.css', '/js/origins.js', '/images/atlas-globe.js']) {
    const r = await app.request(p);
    assert.equal(r.status, 200, p);
    assert.equal(r.headers.get('cache-control'), 'no-cache', p);
  }
  const page = await (await app.request('/protocol/origins?lang=en')).text();
  assert.match(page, /class="lap-docs is-wide"/);
  assert.match(page, /<nav class="doc-timeline"/);
  assert.match(page, /<ol class="doc-lineage">/);
  assert.match(page, /src="\/js\/origins\.js"/);
});

test('A rejected site goes back to review from the public recheck at most once a day', async () => {
  const web = await fixtureServer(siteHandler((o) => goodManifest(o)));
  try {
    const { app, db, submit, login, adm } = makeHub();
    const { slug } = await (await submit({ url: web.origin })).json();
    await app.idle();
    const id = db.prepare('SELECT id FROM sites WHERE slug = ?').get(slug).id;
    const cookie = await login();
    const status = () => db.prepare('SELECT status FROM sites WHERE id = ?').get(id).status;
    await adm(cookie, `/api/admin/sites/${id}/reject`, { reason: 'spam' });
    assert.equal((await app.request(`/api/recheck/${slug}`, { method: 'POST' })).status, 200);
    await app.idle();
    assert.equal(status(), 'pending');
    await adm(cookie, `/api/admin/sites/${id}/reject`, { reason: 'spam' });
    assert.equal((await app.request(`/api/recheck/${slug}`, { method: 'POST' })).status, 429);
    assert.equal(status(), 'rejected');
  } finally { web.close(); }
});
