// Nhà Mơ: LAP conformance for a render provider (PROTOCOL 12.2) and the plan rules behind the drawings.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { serve } from '@hono/node-server';
import { createHouseApp } from './src/app.js';
import { NUMBERS, OPTIONS, ROOFS, ROOMS, ROOM_CODES, floorWalls, planFields, planText, readPlan, readPlanText, stairFlights } from './src/core.js';
import { elevationSvg, roofPlanSvg } from './src/drawing.js';
import { roofShape } from './src/roof.js';
import { SAMPLES, planUrl } from './src/discovery.js';

const origin = 'http://house.test';
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const schema = (file) => ajv.compile(JSON.parse(readFileSync(new URL('../spec/' + file, import.meta.url), 'utf8')));
const manifestValid = schema('lap.schema.json');
const resolutionValid = schema('resolution.schema.json');
const app = createHouseApp({ origin });
const get = (path, headers = {}) => app.request(new URL(path, origin).href, { headers });
async function resolution(path) {
  const r = await get(path, { accept: 'application/vnd.lap+json' });
  assert.equal(r.status, 200, path);
  const body = await r.json();
  assert.ok(resolutionValid(body), path + ' ' + JSON.stringify(resolutionValid.errors));
  return body;
}
const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y));
function checkPlan(plan, label) {
  const [W, D] = plan.lot;
  plan.floors.forEach((rooms, i) => {
    for (const r of rooms) assert.ok(r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= W + 0.01 && r.y + r.d <= D + 0.01 && r.w > 0.4 && r.d > 0.4, `${label} f${i + 1} ${r.id} inside the lot`);
    for (let a = 0; a < rooms.length; a++) for (let b = a + 1; b < rooms.length; b++) assert.ok(overlapArea(rooms[a], rooms[b]) < 0.05, `${label} f${i + 1} ${rooms[a].id} / ${rooms[b].id} do not overlap`);
  });
}

test('C-01/02/06/10: manifest valid; every example opens read-only in HTML and as a ready resolution', async () => {
  const r = await get('/.well-known/lap.json');
  assert.match(r.headers.get('cache-control'), /no-cache/);
  const m = await r.json();
  assert.ok(manifestValid(m), JSON.stringify(manifestValid.errors));
  assert.deepEqual(m.actions.map((a) => a.id), ['plan.render']);
  for (const ex of m.actions[0].examples) {
    const html = await get(ex.url);
    assert.equal(html.status, 200);
    assert.equal(html.headers.get('referrer-policy'), 'no-referrer');
    assert.match(html.headers.get('x-robots-tag'), /noindex/);
    const page = await html.text();
    assert.match(page, /MẶT BẰNG TẦNG 1/, 'drawings are in the HTML, without JavaScript');
    const res = await resolution(ex.url);
    assert.equal(res.status, 'ready', ex.url + ' ' + JSON.stringify(res.issues));
    assert.equal(res.canonical_url.split('?')[0], origin + '/plan');
  }
});

test('Automatic layout: rooms stay inside the lot, never overlap, and stairs line up on every floor', () => {
  const codes = ['living', 'kitchen', 'dining', 'bedroom', 'bath', 'office', 'worship', 'storage', 'laundry', 'balcony'];
  for (let i = 0; i < 120; i++) {
    const W = 4 + (i % 9), D = 12 + (i % 13), floors = 1 + (i % 4);
    const fields = { lot: `${W}x${D}` };
    for (let f = 1; f <= floors; f++) fields[`f${f}`] = ['stairs', ...Array.from({ length: 2 + ((i + f) % 4) }, (_, k) => codes[(i * 3 + f * 5 + k) % codes.length])].join(';');
    const { plan } = readPlan(fields);
    checkPlan(plan, JSON.stringify(fields));
    const stairs = plan.floors.map((rooms) => rooms.find((r) => r.code === 'stairs'));
    for (let f = 1; f < floors; f++) assert.ok(overlapArea(stairs[f - 1], stairs[f]) > 0, `stairs line up ${JSON.stringify(fields)}`);
  }
});

test('Sample houses are clean, every room has a door, and the ground floor opens to the street', () => {
  for (const s of SAMPLES) {
    const { plan, issues } = readPlan(s.fields);
    assert.deepEqual(issues, [], s.title);
    checkPlan(plan, s.title);
    plan.floors.forEach((rooms, i) => {
      const walls = floorWalls(plan, i);
      const doors = walls.filter((w) => w.openings.some((o) => o.kind !== 'window'));
      for (const r of rooms.filter((x) => !ROOMS[x.code].open)) assert.ok(doors.some((w) => w.a === r.id || w.b === r.id), `${s.title}: ${r.id} has a door`);
      const frontY = Math.min(...rooms.filter((r) => !ROOMS[r.code].open).map((r) => r.y));
      if (i === 0) assert.ok(walls.some((w) => w.y1 === frontY && w.horizontal && w.openings.some((o) => o.kind === 'front' || o.kind === 'garage')), `${s.title}: street door`);
    });
  }
});

test('C-04: a broken plan gets issues and a suggestion that opens a clean plan', async () => {
  const cases = {
    '/plan?lot=6x15&f1=living:0,0,6,5;kitchen:0,4,6,4': /chồng lên/,
    '/plan?lot=6x15&f1=living:0,0,8,5': /ngoài lô đất/,
    '/plan?lot=6x15&f1=living:0,0,6,5;stairs:0,9,2,4&f2=bedroom:0,0,6,5;stairs:4,9,2,4': /không thẳng hàng/,
    '/plan?lot=5x20&f1=living;kitchen&f2=bedroom': /chưa có cầu thang/,
    '/plan?lot=5x20&f1=living;wc': /dùng "bath"/,
    '/plan?lot=5x20&f1=living;helipad': /chưa có/,
    '/plan?lot=5x20&f1=living&color=red': /không được hỗ trợ/,
    '/plan?lot=big&f1=living': /lot là rộng x sâu/,
    '/plan?lot=5x20&f1=living&roof=dome': /Mái chưa có/,
  };
  for (const [path, message] of Object.entries(cases)) {
    const res = await resolution(path);
    assert.notEqual(res.status, 'ready', path);
    assert.ok(res.issues.some((i) => message.test(i.message)), `${path}: ${JSON.stringify(res.issues.map((i) => i.message))}`);
    const fix = res.issues[0].suggestions?.[0];
    assert.ok(fix, path + ' has a suggestion');
    assert.equal((await get(fix.url.replace(origin, ''))).status, 200);
  }
  const empty = await resolution('/plan');
  assert.equal(empty.status, 'needs_input');
});

test('Roofs: every type builds closed slopes over the top floor, at the pitch asked, in 3D and in the drawings', () => {
  for (const roof of Object.keys(ROOFS)) for (const ridge of ['auto', 'width', 'depth']) {
    const { plan, issues } = readPlan({ lot: '10x14', f1: 'living:6x5;kitchen:4x5;bedroom:5x4;bedroom:5x4;yard:10x2', roof, ridge, pitch: '35', overhang: '0.8' });
    assert.deepEqual(issues, [], roof);
    const shape = roofShape(plan);
    if (roof === 'flat') { assert.equal(shape.faces.length, 0); continue; }
    const slopes = shape.faces.filter((f) => f.kind === 'roof');
    assert.ok(slopes.length >= 1, `${roof} has slopes`);
    for (const f of shape.faces) for (const [x, y, z] of f.pts) {
      assert.ok(x > -1.6 && x < 11.6 && z > -1.6 && z < 15.6 && y >= plan.height - 2.5 && y < plan.height + 12, `${roof}/${ridge} point inside the lot`);
    }
    assert.ok(shape.top > 0.5, `${roof} rises`);
    assert.match(elevationSvg(plan), /polygon/);
    assert.match(elevationSvg(plan, { side: 'side' }), /MẶT ĐỨNG BÊN PHẢI/);
    assert.match(roofPlanSvg(plan), /MẶT BẰNG MÁI/);
  }
  // The ridge follows the long side unless the link says otherwise.
  const long = readPlan({ lot: '6x20', f1: 'living;kitchen;bath', roof: 'gable' }).plan;
  assert.equal(roofShape(long).alongZ, true);
  assert.equal(roofShape({ ...long, ridge: 'width' }).alongZ, false);
});

test('Options: codes and numbers are checked, kept in the plan text, and the lift lines up like the stairs', () => {
  const fields = { lot: '12x22', f1: 'garage;living;stairs;elevator;kitchen;pool', f2: 'bedroom;stairs;elevator;bedroom;bath' };
  for (const [key, spec] of Object.entries(OPTIONS)) for (const code of Object.keys(spec.codes)) {
    const { plan, issues } = readPlan({ ...fields, [key]: code });
    assert.deepEqual(issues, [], `${key}=${code}`);
    assert.equal(plan[key], code);
    if (code !== spec.default) assert.equal(planFields(plan)[key], code, `${key}=${code} kept in the plan text`);
  }
  const bad = readPlan({ ...fields, roof_color: 'pink', pitch: '80', facade: 'glass' }).issues.map((i) => i.param);
  assert.deepEqual(bad.sort(), ['facade', 'pitch', 'roof_color']);
  const { plan } = readPlan(fields);
  const lifts = plan.floors.map((f) => f.find((r) => r.code === 'elevator'));
  assert.deepEqual([lifts[0].x, lifts[0].y], [lifts[1].x, lifts[1].y]);
  const moved = readPlan({ lot: '12x22', f1: 'living:0,0,12,6;stairs:0,6,3,4;elevator:3,6,2,2', f2: 'bedroom:0,0,12,6;stairs:0,6,3,4;elevator:9,6,2,2' }).issues;
  assert.ok(moved.some((i) => /Thang máy tầng 1 và tầng 2 không thẳng hàng/.test(i.message)));
  // U stairs: two flights and a landing, all inside the stair room.
  const st = stairFlights({ x: 0, y: 9, w: 5, d: 3 }, 3.3, 'u');
  assert.equal(st.flights.length, 2);
  for (const f of [...st.flights, st.landing]) assert.ok(f.x >= 0 && f.x + f.w <= 5.001 && f.y >= 9 && f.y + f.d <= 12.001);
  assert.ok(NUMBERS.pitch.default > 0);
});

test('Upper floors start over the ground floor, not over the front yard (a balcony may stick out)', () => {
  const { plan } = readPlan({ lot: '10x20', f1: 'yard:10x5;living;stairs;kitchen', f2: 'balcony:10x1.5;bedroom;stairs;bedroom' });
  const front = Math.min(...plan.floors[0].filter((r) => r.code !== 'yard').map((r) => r.y));
  for (const r of plan.floors[1]) assert.ok(r.y >= front - (r.code === 'balcony' ? 1.6 : 0.01), `${r.id} at ${r.y}`);
});

test('Copying a drawing: street=top|bottom|left|right turns the drawing so the same house comes out, labels and doors kept', () => {
  const front = { lot: '6x10', f1: 'garage:0,0,4,4;bath:4,0,2,2;hall:4,2,2,2:S.CHUNG;family:0,4,6,6:P.SHC', o1: 'garage:2,0,3;door:5,2;window:6,7,1.2' };
  const want = readPlan(front);
  const key = (p) => p.floors[0].map((r) => [r.code, r.x, r.y, r.w, r.d, r.label].join()).sort().join('|');
  const doors = (p) => floorWalls(p, 0).flatMap((w) => w.openings.map((o) => `${o.kind}:${w.x1 + (w.horizontal ? o.at : 0)},${w.y1 + (w.horizontal ? 0 : o.at)}`)).sort().join('|');
  // How the same house looks on paper with the street on each side (x right, y down from the top-left corner).
  const draw = {
    top: ({ x, y, w, d }) => ({ x: 6 - x - w, y, w, d }), bottom: ({ x, y, w, d }) => ({ x, y: 10 - y - d, w, d }),
    left: ({ x, y, w, d }) => ({ x: y, y: x, w: d, d: w }), right: ({ x, y, w, d }) => ({ x: 10 - y - d, y: 6 - x - w, w: d, d: w }),
  };
  for (const [street, f] of Object.entries(draw)) {
    const rooms = want.plan.floors[0].map((r) => { const q = f(r); return `${r.code}:${q.x},${q.y},${q.w},${q.d}${r.custom ? ':' + r.custom : ''}`; }).join(';');
    const pt = (x, y) => { const q = f({ x, y, w: 0, d: 0 }); return `${q.x},${q.y}`; };
    const o1 = `garage:${pt(2, 0)},3;door:${pt(5, 2)};window:${pt(6, 7)},1.2`;
    const got = readPlan({ lot: street === 'left' || street === 'right' ? '10x6' : '6x10', street, f1: rooms, o1 });
    assert.deepEqual(got.issues, [], street);
    assert.equal(key(got.plan), key(want.plan), street);
    assert.equal(doors(got.plan), doors(want.plan), street + ' doors');
  }
  assert.equal(want.plan.floors[0].find((r) => r.code === 'family').label, 'P.SHC');
  assert.match(planFields(want.plan).f1, /hall:4,2,2,2:S\.CHUNG/);
});

test('Drawn openings sit on their walls, replace the automatic ones, and a point off every wall is reported', () => {
  const { plan, issues } = readPlan({ lot: '6x10', f1: 'living:0,0,6,5;bedroom:0,5,6,5', o1: 'front:3,0,1.4;door:3,5;window:9,9', wall_t: '220,110' });
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /không nằm trên bức tường nào/);
  const kinds = floorWalls(plan, 0).flatMap((w) => w.openings.map((o) => o.kind)).sort();
  assert.deepEqual(kinds, ['door', 'front']);
  assert.deepEqual(plan.wallT, { outer: 0.22, inner: 0.11 });
  assert.equal(planFields(plan).wall_t, '0.22,0.11');
  assert.ok(readPlan({ lot: '6x10', f1: 'living', wall_t: 'thick' }).issues.some((i) => i.param === 'wall_t'));
  assert.ok(readPlan({ lot: '6x10', f1: 'living', street: 'north' }).issues.some((i) => i.param === 'street'));
});

test('PROTOCOL 3.4: tracking names chat apps add do not break a link', async () => {
  const link = planUrl(SAMPLES[0].fields);
  const tracked = await resolution(link + '&utm_source=chatgpt.com&fbclid=x');
  assert.equal(tracked.status, 'ready');
  assert.ok(!tracked.canonical_url.includes('utm_'));
});

test('The plan text round-trips: what the page gives an agent to copy rebuilds the same house', () => {
  for (const s of SAMPLES) {
    const { plan } = readPlan(s.fields);
    const again = readPlan(readPlanText(planText(planFields(plan)))).plan;
    assert.deepEqual(again.floors.map((f) => f.map((r) => [r.code, r.x, r.y, r.w, r.d])), plan.floors.map((f) => f.map((r) => [r.code, r.x, r.y, r.w, r.d])), s.title);
  }
  assert.deepEqual(readPlanText('https://h.example/plan?lot=5x20&f1=living;bath#x'), { lot: '5x20', f1: 'living;bath' });
  assert.deepEqual(readPlanText('lot=5x20\nf1=living;kitchen\n  bath:2x2'), { lot: '5x20', f1: 'living;kitchen;bath:2x2' });
});

test('C-11 / INV-9: room codes and sample houses reach every surface from one source', async () => {
  const [home, guide, manifest, examples] = await Promise.all(['/', '/llms.txt', '/.well-known/lap.json', '/examples.txt'].map(async (p) => (await get(p)).text()));
  for (const code of ROOM_CODES) assert.ok(home.includes(code) && guide.includes(code), code);
  for (const s of SAMPLES) assert.ok(examples.includes(s.title) && manifest.includes(s.fields.lot), s.title);
});

test('C-20 / C-21: the guide comes first, is short, and every link in it opens', async () => {
  const guide = await (await get('/llms.txt')).text();
  const lines = guide.split('\n');
  assert.match(lines[0], /^Updated \d{4}-\d\d-\d\dT/);
  assert.ok(lines.findIndex((l) => l.includes('/plan?lot=')) < 4, 'the link format is near the top');
  assert.match(guide, /Retry once only/);
  assert.ok(guide.length < 6000);
  const home = await (await get('/')).text();
  const main = home.slice(home.indexOf('<main>'));
  assert.ok(main.indexOf('agent-guide') < main.indexOf('hero'));
  for (const url of guide.match(/https?:\/\/\S+/g)) assert.equal((await get(url.replace(/[).,]+$/, ''))).status, 200, url);
});

test('Static files revalidate and every three.js name the view uses is in the bundle', async () => {
  const r = await get('/vendor/three.js');
  assert.equal(r.headers.get('cache-control'), 'no-cache');
  assert.equal((await get('/vendor/three.js', { 'if-none-match': r.headers.get('etag') })).status, 304);
  const view = readFileSync(new URL('./public/js/view3d.js', import.meta.url), 'utf8');
  const entry = readFileSync(new URL('./scripts/three-entry.js', import.meta.url), 'utf8');
  for (const name of new Set([...view.matchAll(/THREE\.([A-Z]\w+)/g)].map((m) => m[1]))) assert.ok(entry.split(/[^A-Za-z0-9]+/).includes(name), name);
  for (const p of ['/js/core.js', '/js/drawing.js', '/js/resolve.js', '/js/panels.js', '/js/discovery.js', '/js/page.js', '/js/paste.js', '/js/view3d.js']) assert.equal((await get(p)).status, 200, p);
});

const browserPath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));

test('Chrome: the 3D house builds, a floor can be cut open, .glb export works, and a pasted plan stays in the browser', { skip: !browserPath && 'Set CHROME_PATH to run the browser test' }, async (t) => {
  const server = serve({ fetch: (req) => live.fetch(req), hostname: '127.0.0.1', port: 0 });
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const site = 'http://127.0.0.1:' + server.address().port;
  const live = createHouseApp({ origin: site });
  const puppeteer = (await import('puppeteer-core')).default;
  const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.setViewport({ width: 1100, height: 760 });

  await page.goto(site + planUrl({ ...SAMPLES[1].fields, title: SAMPLES[1].title }), { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__house && window.__house.stats().frames > 2, { timeout: 30000 });
  const stats = await page.evaluate(() => window.__house.stats());
  assert.ok(stats.meshes > 100, `meshes ${stats.meshes}`);
  await page.select('#floor-pick', '1');
  // Walk-through and the hour of day work without errors.
  await page.click('[data-act=walk]');
  assert.equal(await page.evaluate(() => window.__house.stats().walking), true);
  await page.evaluate(() => { const h = document.getElementById('hour-pick'); h.value = '20'; h.dispatchEvent(new Event('input')); });
  await page.click('[data-act=walk]');
  const glb = await page.evaluate(async () => (await window.__house.exportGlb()).size);
  assert.ok(glb > 10000, `glb ${glb} bytes`);

  await page.goto(site + '/paste', { waitUntil: 'networkidle0' });
  await page.type('#paste-text', 'lot=5x18\nf1=garage;living;stairs;kitchen;bath:2x2\nf2=bedroom;stairs;bedroom;balcony\ntitle=Nhà dán thử');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('#paste-form button[type=submit]')]);
  assert.match(page.url(), /\/plan#local=[a-z0-9]{6}$/);
  await page.waitForFunction(() => window.__house, { timeout: 30000 });
  assert.equal(await page.$eval('#plan-title', (el) => el.textContent), 'Nhà dán thử');
  assert.match(await page.$eval('[data-panel=plans]', (el) => el.innerHTML), /MẶT BẰNG TẦNG 2/);
  await page.goto(site + '/paste', { waitUntil: 'networkidle0' });
  assert.match(await page.$eval('#saved', (el) => el.textContent), /Nhà dán thử/);
  assert.deepEqual(errors, []);
});
