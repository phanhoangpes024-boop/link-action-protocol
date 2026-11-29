// Directory site icons: fetched at check time, identified by their bytes, served from our own origin, sandboxed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sniffImage, iconCandidates, fetchFavicon } from '../site/src/favicon.js';
import { openDb } from '../site/src/db.js';
import { createApp } from '../site/src/app.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const SVG = Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>');

test('sniffImage trusts bytes, not names: PNG, ICO, SVG pass; HTML and scripts do not', () => {
  assert.equal(sniffImage(PNG), 'image/png');
  assert.equal(sniffImage(Buffer.from([0, 0, 1, 0, 1, 0])), 'image/x-icon');
  assert.equal(sniffImage(SVG), 'image/svg+xml');
  assert.equal(sniffImage(Buffer.from('<!doctype html><html><svg></svg></html>')), null);
  assert.equal(sniffImage(Buffer.from('alert(1)')), null);
});

test('iconCandidates prefers declared SVG icons, then the usual locations', () => {
  const html = '<link rel="icon" href="/fav.png"><link rel="icon" type="image/svg+xml" href="/brand.svg"><link rel="stylesheet" href="/x.css">';
  const list = iconCandidates(html, 'https://a.example');
  assert.deepEqual(list.slice(0, 3), ['https://a.example/brand.svg', 'https://a.example/fav.png', 'https://a.example/favicon.svg']);
  assert.ok(!list.some((u) => u.endsWith('.css')));
});

test('fetchFavicon skips a fake image and returns the first real one', async () => {
  const pages = {
    'https://a.example/': { status: 200, body: '<link rel="icon" href="/fake.png">' },
    'https://a.example/fake.png': { status: 200, bytes: Buffer.from('<html>not an image</html>') },
    'https://a.example/favicon.svg': { status: 200, bytes: SVG },
  };
  const fetchImpl = async (url) => pages[url] ?? { status: 404, body: '' };
  const icon = await fetchFavicon('https://a.example', { fetchImpl });
  assert.equal(icon.type, 'image/svg+xml');
  assert.equal(await fetchFavicon('https://b.example', { fetchImpl: async () => ({ status: 404, body: '' }) }), null);
});

test('Approved sites show their stored icon from /icons/, sandboxed; others keep the letter', async () => {
  const db = openDb(':memory:');
  const now = Date.now();
  const add = (slug, status, icon) => db.prepare('INSERT INTO sites (slug, origin, name, description, category, status, level, report_json, created_at, updated_at, approved_at, checked_at, icon, icon_type) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(slug, `https://${slug}.example`, slug, 'A test site', 'tools', status, 'render', JSON.stringify({ actions: [] }), now, now, now, now, icon?.bytes ?? null, icon?.type ?? null);
  add('withicon', 'approved', { bytes: SVG, type: 'image/svg+xml' });
  add('noicon', 'approved', null);
  add('waiting', 'pending', { bytes: PNG, type: 'image/png' });
  const app = createApp({ db, config: { dbPath: ':memory:', publicBaseUrl: 'https://hub.example', sessionSecret: 's' }, checker: async () => ({}) });
  const home = await (await app.request('/directory')).text();
  assert.match(home, /<img class="result-icon" src="\/icons\/withicon\?v=\d+"/);
  assert.match(home, /result-initial[^>]*>n</, 'a site without an icon keeps its letter');
  const r = await app.request('/icons/withicon');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/svg+xml');
  assert.match(r.headers.get('content-security-policy'), /sandbox/);
  assert.doesNotMatch(r.headers.get('content-security-policy'), /script-src/);
  assert.equal((await app.request('/icons/waiting')).status, 404, 'icons of sites not approved are not served');
  const json = JSON.stringify(await (await app.request('/data/sites.json')).json());
  assert.ok(!json.includes('"icon":'), 'icon bytes never leak into the open data');
});
