import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSite, computeLevel } from '../site/src/checker.js';
import { fixtureServer, siteHandler, goodManifest } from './helpers.js';

const opts = { fetchOptions: { allowPrivate: true, timeoutMs: 2000 } };

async function check(manifestFn, handlerOpts) {
  const s = await fixtureServer(siteHandler(manifestFn, handlerOpts));
  try { return { report: await checkSite(s.origin, opts), hits: s.hits }; } finally { s.close(); }
}

test('A conforming site passes at WFA Action, uses GET only and opens the declared example', async () => {
  const { report, hits } = await check((o) => goodManifest(o));
  assert.equal(report.ok, true, report.errors.join('; '));
  assert.equal(report.level, 'action');
  assert.equal(report.suggested_category, 'bookings');
  assert.ok(report.llms_txt);
  assert.ok(hits.every((h) => h.startsWith('GET ')), 'GET only');
  assert.ok(hits.includes('GET /book?slot=A'), 'opens the example without the part after #');
  assert.ok(!hits.some((h) => h.includes('0912345678')), 'never sends the phone number from the fragment');
});

test('Missing lap.json, broken JSON, schema errors: fails with a reason', async () => {
  assert.match((await check(() => null)).report.errors[0], /HTTP 404/);
  assert.match((await check(() => '{ broken')).report.errors.join(), /JSON/);
  const bad = await check((o) => ({ ...goodManifest(o), actions: [] }));
  assert.equal(bad.report.ok, false);
  assert.match(bad.report.errors.join(), /Schema/);
});

test('Sensitive parameters in links are rejected (INV-2)', async () => {
  for (const name of ['password', 'mat_khau', 'otp', 'so_the', 'cccd', 'api_key', 'history']) {
    const { report } = await check((o) => { const m = goodManifest(o); m.actions[0].params[name] = { type: 'string' }; return m; });
    assert.equal(report.ok, false, name);
    assert.match(report.errors.join(), new RegExp(name));
  }
});

test('A phone number or email in an example query is rejected (allowed only after #)', async () => {
  for (const q of ['tel=0912345678', 'tel=%2B14155550123', 'email=a%40b.com']) {
    const { report } = await check((o) => { const m = goodManifest(o); m.actions[0].examples[0].url = `${o}/book?slot=A&${q}`; return m; });
    assert.equal(report.ok, false, q);
  }
});

test('Example on another domain, provider on another domain, template outside: fails', async () => {
  const cases = [
    (o) => { const m = goodManifest(o); m.actions[0].examples[0].url = 'https://evil.example/book'; return m; },
    (o) => ({ ...goodManifest(o), provider: { name: 'X', url: 'https://other.example/' } }),
    (o) => { const m = goodManifest(o); m.actions[0].url_template = 'https://evil.example/book{?slot}'; return m; },
  ];
  for (const fn of cases) assert.equal((await check(fn)).report.ok, false);
});

test('A javascript: example link never reaches the report', async () => {
  const { report } = await check((o) => { const m = goodManifest(o); m.actions[0].examples[0].url = 'javascript:alert(1)'; return m; });
  assert.equal(report.ok, false);
  assert.equal(report.actions[0].example, null);
});

test('An example returning HTTP 500 fails', async () => {
  const { report } = await check((o) => goodManifest(o), { exampleStatus: 500 });
  assert.equal(report.ok, false);
  assert.match(report.errors.join(), /HTTP 500/);
});

test('A missing llms.txt is only a warning', async () => {
  const { report } = await check((o) => goodManifest(o), { llms: false });
  assert.equal(report.ok, true);
  assert.match(report.warnings.join(), /llms\.txt/);
});

test('WFA level follows the kinds of action', () => {
  const a = (kind, extra = {}) => ({ actions: [{ kind, ...extra }] });
  assert.equal(computeLevel(a('read')), 'read');
  assert.equal(computeLevel(a('render')), 'tool');
  assert.equal(computeLevel(a('propose')), 'action');
  assert.equal(computeLevel(a('propose', { resolve: { json: true }, receipt: { json: true } })), 'action_plus');
  assert.equal(computeLevel(a('execute')), 'autonomous');
});

test('A site that rejects tracking names chat apps add (utm_source) gets a warning; the clinic demo does not', async () => {
  const { createClinic } = await import('../clinic/app.js');
  const origin = 'https://clinic.example';
  // A strict provider: any undeclared name, utm_source included, makes the resolution invalid.
  const strict = createClinic({ origin });
  const strictFetch = async (url, { accept } = {}) => {
    const u = new URL(url);
    const tracked = u.searchParams.has('utm_source');
    u.searchParams.delete('utm_source');
    const r = await strict.app.request(u.href, { headers: accept ? { accept } : {} });
    let body = await r.text();
    if (tracked && u.searchParams.get('lap') === 'json') body = JSON.stringify({ ...JSON.parse(body), status: 'invalid' });
    return { status: r.status, headers: Object.fromEntries(r.headers), body, url };
  };
  const strictReport = await checkSite(origin, { fetchImpl: strictFetch });
  strict.db.close();
  assert.match(strictReport.warnings.join(), /utm_source=chatgpt\.com/);

  const clinic = createClinic({ origin });
  const clinicFetch = async (url, { accept } = {}) => {
    const r = await clinic.app.request(url, { headers: accept ? { accept } : {} });
    return { status: r.status, headers: Object.fromEntries(r.headers), body: await r.text(), url };
  };
  const report = await checkSite(origin, { fetchImpl: clinicFetch });
  clinic.db.close();
  assert.equal(report.ok, true, report.errors.join('; '));
  assert.deepEqual(report.warnings, []);
});
