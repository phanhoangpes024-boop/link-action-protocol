// Mê Lộ: LAP conformance for a render provider (PROTOCOL 12.2) and the game rules behind it.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { serve } from '@hono/node-server';
import { createMazeApp } from './src/app.js';
import { THEME_CODES, THEMES, compactMoves, expandMoves, generate, levelPlan, medal, publicMap, repairGrid, replay, solve } from './src/core.js';
import { SAMPLES, discovery } from './src/discovery.js';

const origin = 'http://maze.test';
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const schema = (file) => ajv.compile(JSON.parse(readFileSync(new URL('../spec/' + file, import.meta.url), 'utf8')));
const manifestValid = schema('lap.schema.json');
const resolutionValid = schema('resolution.schema.json');
const app = createMazeApp({ origin });
const get = (path, headers = {}) => app.request(new URL(path, origin).href, { headers });
async function resolution(path) {
  const r = await get(path, { accept: 'application/vnd.lap+json' });
  assert.equal(r.status, 200, path);
  const body = await r.json();
  assert.ok(resolutionValid(body), path + ' ' + JSON.stringify(resolutionValid.errors));
  return body;
}

test('GEN 1 is frozen: a shared link opens the same maze forever', () => {
  // If this hash changes, links people already sent open a different maze. Change GEN instead.
  // Stars are bonus pickups added later on dead ends; the walls, keys and doors are what must never move.
  const layout = (level) => level.grid.map((row) => row.replaceAll('*', '.'));
  const digest = createHash('sha256').update(JSON.stringify([
    layout(generate({ seed: 'lan', size: 8 })), layout(generate({ seed: 'neon-dem', size: 12, keys: 2 })), layout(generate({ seed: 'Mê cung của Minh', size: 20, keys: 3 })),
  ])).digest('hex');
  assert.equal(digest, FROZEN);
  assert.deepEqual(generate({ seed: 'abc', size: 7 }), generate({ seed: 'abc', size: 7 }));
  assert.notDeepEqual(generate({ seed: 'abc', size: 7 }).grid, generate({ seed: 'abd', size: 7 }).grid);
});

test('Every generated maze is solvable, and keys are really needed', () => {
  for (let i = 0; i < 240; i++) {
    const size = 3 + (i % 18), keys = i % 4;
    const { grid, keys: placed } = generate({ seed: 'seed-' + i, size, keys });
    assert.equal(grid.length, 2 * size + 1);
    assert.ok(solve(grid), `seed-${i} size ${size} solvable`);
    assert.equal(placed, keys, `seed-${i} size ${size} gets all ${keys} keys`);
    if (keys) assert.equal(solve(grid.map((r) => r.replace(/[abc]/g, '.'))), null, `seed-${i}: doors cannot be passed without keys`);
  }
});

test('A broken drawing is repaired into a playable maze', () => {
  for (const text of ['xxxxx-xs.ex-xxxxx', 'xxxx-xs-x.ex', 'xxxxxxx-xsx.xex-xxxxxxx', '.....-.....', 'abc', 'x'.repeat(30)]) {
    const { grid } = repairGrid(text);
    assert.ok(solve(grid), text);
    assert.ok(grid.every((r) => r.length === grid[0].length), 'rows are equal');
  }
  assert.deepEqual(repairGrid('xxxxx-xs.ex-xxxxx').problems, []);
});

test('Moves: compact and long forms, and the page decides whether a solution is right', () => {
  assert.deepEqual(expandMoves('R3D2l'), ['R', 'R', 'R', 'D', 'D', 'L']);
  assert.deepEqual(expandMoves('n e s w'), ['U', 'R', 'D', 'L']);
  assert.equal(expandMoves('R3X'), null);
  assert.equal(compactMoves('RRRDDL'), 'R3D2L');
  const { grid } = generate({ seed: 'check', size: 6, keys: 2 });
  const best = solve(grid);
  assert.deepEqual(replay(grid, expandMoves(compactMoves(best.moves))), { solved: true, steps: best.moves.length, extra: 0 });
  assert.equal(replay(grid, ['U']).reason, 'wall');
  assert.equal(replay(grid, best.moves.slice(0, 3).split('')).reason, 'not_exit');
});

test('C-01/02/06/10: manifest valid; every example opens read-only in HTML and as a valid resolution', async () => {
  const r = await get('/.well-known/lap.json');
  assert.match(r.headers.get('cache-control'), /no-cache/);
  const m = await r.json();
  assert.ok(manifestValid(m), JSON.stringify(manifestValid.errors));
  assert.deepEqual(m.actions.map((a) => a.id), ['maze.play', 'maze.check']);
  for (const action of m.actions) for (const ex of action.examples) {
    const html = await get(ex.url);
    assert.equal(html.status, 200, ex.url);
    assert.equal(html.headers.get('referrer-policy'), 'no-referrer');
    assert.match(html.headers.get('x-robots-tag'), /noindex/);
    assert.match(html.headers.get('content-security-policy'), /script-src 'self'/);
    const res = await resolution(ex.url);
    assert.equal(res.status, 'ready', ex.url);
    assert.equal(res.action, action.id);
    if (action.id === 'maze.check') assert.equal(res.understood.result.solved, true, 'the sample solution solves its maze');
  }
});

test('The resolution gives the map to solve but never the solution', async () => {
  const res = await resolution('/play?seed=lan&size=8&keys=1');
  const best = solve(res.understood.map);
  assert.equal(res.understood.shortest, best.moves.length);
  const text = JSON.stringify(res);
  assert.ok(!text.includes(best.moves) && !text.includes(compactMoves(best.moves)));
  const page = await (await get('/play?seed=lan&size=8&keys=1')).text();
  assert.ok(page.includes(res.understood.map.join('\n')), 'the page shows the text map for agents');
  assert.ok(!page.includes(compactMoves(best.moves)), 'the page does not give the way out');
});

test('C-04: bad input gets an issue and a working suggestion, never a blank page', async () => {
  const cases = {
    '/play?seed=lan&theme=lava': 'unknown_code',
    '/play?seed=lan&size=99': 'out_of_range',
    '/play?seed=lan&size=big': 'invalid_param',
    '/play?seed=lan&keys=9': 'out_of_range',
    '/play?grid=xxxx-xs-x.ex': 'invalid_param',
    '/play?seed=lan&colour=red': 'invalid_param',
    '/play?seed=lan&moves=R3X': 'invalid_param',
    '/play': 'missing_param',
  };
  for (const [path, code] of Object.entries(cases)) {
    const res = await resolution(path);
    assert.notEqual(res.status, 'ready', path);
    assert.ok(res.issues.some((i) => i.code === code), `${path} -> ${code}`);
    const suggestion = res.issues[0].suggestions?.[0];
    assert.ok(suggestion, path + ' has a suggestion');
    const fixed = await resolution(suggestion.url.replace(origin, ''));
    assert.ok(fixed.understood, path + ' suggestion opens a maze');
    assert.equal((await get(path)).status, 200);
  }
  const wrong = await resolution('/play?seed=lan&size=4&moves=U');
  assert.equal(wrong.status, 'ready');
  assert.equal(wrong.understood.result.reason, 'wall');
});

test('seed=random sends every visit to a new, fixed maze link and keeps the other parameters', async () => {
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const r = await get('/play?seed=random&size=6&theme=neon&level=2&utm_source=chatgpt.com');
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const to = new URL(r.headers.get('location'));
    assert.equal(to.origin, origin);
    assert.notEqual(to.searchParams.get('seed'), 'random');
    assert.equal(to.searchParams.get('theme'), 'neon');
    assert.equal(to.searchParams.get('level'), '2');
    seen.add(to.searchParams.get('seed'));
  }
  assert.equal(seen.size, 20, 'twenty visits, twenty different seeds');
  const json = await get('/play?seed=RANDOM&size=5&lap=json');
  assert.equal(json.status, 302);
  const landed = await resolution(new URL(json.headers.get('location')).pathname + new URL(json.headers.get('location')).search);
  assert.equal(landed.status, 'ready');
  const guide = await (await get('/llms.txt')).text();
  assert.match(guide.split('\n').slice(0, 4).join('\n'), /seed=random/);
});

test('PROTOCOL 3.4: tracking names chat apps add do not break a link', async () => {
  const plain = await resolution('/play?seed=lan&size=6');
  const tracked = await resolution('/play?seed=lan&size=6&utm_source=chatgpt.com&fbclid=x');
  assert.equal(tracked.status, 'ready');
  assert.equal(tracked.canonical_url, plain.canonical_url);
  assert.ok(!tracked.canonical_url.includes('utm_'));
});

test('C-11 / INV-9: themes and examples reach every surface from one source', async () => {
  const surfaces = await Promise.all(['/', '/llms.txt', '/.well-known/lap.json', '/levels.txt'].map(async (p) => (await get(p)).text()));
  for (const code of THEME_CODES) assert.ok(surfaces.slice(0, 3).every((s) => s.includes(code)), code);
  for (const sample of SAMPLES) assert.ok(surfaces[3].includes(sample.title), sample.title);
  const css = await (await get('/css/themes.css')).text();
  for (const code of THEME_CODES) assert.ok(css.includes(`.t-${code}{--sky:${THEMES[code].sky}`));
  const other = discovery('https://x.example', 'now', [{ seed: 'only-one', size: 5, theme: 'ice', title: 'One' }, { seed: 'b', size: 5, theme: 'ice', title: 'B' }, { seed: 'c', size: 5, theme: 'neon', title: 'C' }, { grid: 'xxxxx-xs.ex-xxxxx', theme: 'ice', title: 'D' }]);
  assert.ok(other.guide.includes('seed=only-one') && other.manifest.actions[0].examples[0].url.includes('seed=only-one') && other.levels.includes('seed=only-one'));
});

test('C-20 / C-21: the guide comes first, is short, and an agent can write every link from it', async () => {
  const guide = await (await get('/llms.txt')).text();
  const lines = guide.split('\n');
  assert.match(lines[0], /^Updated \d{4}-\d\d-\d\dT/);
  assert.ok(lines.findIndex((l) => l.includes('/play?seed=')) < 4, 'the link format is near the top');
  assert.match(guide, /Retry once only/);
  assert.ok(guide.length < 6000, 'about 1,500 tokens');
  for (const code of THEME_CODES) assert.ok(guide.includes(code));
  const home = await (await get('/')).text();
  const main = home.slice(home.indexOf('<main>'));
  assert.ok(main.indexOf('agent-guide') < main.indexOf('hero'), 'guide is the first content of <main>');
  assert.ok(!/<details/.test(main.slice(0, main.indexOf('hero'))), 'guide is plain visible text, not collapsed');
  for (const url of guide.match(/https?:\/\/\S+/g)) {
    if (url.includes('WORD') || url.includes('TEXT')) continue;
    let r = await get(url.replace(/[).,]+$/, ''));
    // seed=random is a redirect to the fixed link of a new maze; that page must open.
    if (url.includes('seed=random')) { assert.equal(r.status, 302, url); r = await get(r.headers.get('location')); }
    assert.equal(r.status, 200, url);
  }
});

const browserPath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));

test('Chrome: the 3D game loads, moves with the keyboard, and a solution link replays to the exit', { skip: !browserPath && 'Set CHROME_PATH to run the browser test' }, async (t) => {
  const server = serve({ fetch: (req) => live.fetch(req), hostname: '127.0.0.1', port: 0 });
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const site = 'http://127.0.0.1:' + server.address().port;
  const live = createMazeApp({ origin: site });
  const puppeteer = (await import('puppeteer-core')).default;
  const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.setViewport({ width: 1000, height: 700 });

  await page.goto(site + '/play?seed=browser&size=4&keys=1&theme=forest', { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__maze);
  const start = await page.evaluate(() => ({ r: window.__maze.state.r, c: window.__maze.state.c }));
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__maze.state.steps === 1, { timeout: 3000 });
  assert.notDeepEqual(await page.evaluate(() => ({ r: window.__maze.state.r, c: window.__maze.state.c })), start);

  const best = solve(generate({ seed: 'browser', size: 4, keys: 1 }).grid);
  await page.goto(site + `/play?seed=browser&size=4&keys=1&theme=forest&moves=${compactMoves(best.moves)}`, { waitUntil: 'networkidle0' });
  assert.match(await page.$eval('.verdict', (el) => el.textContent), /Lời giải đúng/);
  await page.click('.verdict [data-act=replay]');
  await page.waitForFunction(() => !document.getElementById('win').hidden, { timeout: 30000 });
  assert.equal(await page.evaluate(() => window.__maze.state.steps), best.moves.length);

  // Mechanics in the real game: a plate lifts its gate, a pad moves you, a secret wall lets you through, stars count.
  const rich = '/play?seed=browser-rich&size=7&theme=ice&rooms=2&extras=plates,teleport,secret';
  const level = generate({ seed: 'browser-rich', size: 7, rooms: 2, extras: ['plates', 'teleport', 'secret'] });
  assert.ok(level.plates && level.teleport, 'the test level has a plate and pads');
  await page.goto(site + rich, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__maze);
  const run = await page.evaluate(async () => {
    const g = window.__maze; const { solve } = await import('/js/core.js');
    const at = (ch) => { for (let r = 0; r < g.H; r++) for (let c = 0; c < g.W; c++) if (g.cellAt(r, c) === ch) return [r, c]; return null; };
    const STEP = { U: [-1, 0], R: [0, 1], D: [1, 0], L: [0, -1] };
    // Walk next to the first pad and step on it: you must arrive on the other one.
    const pad = at('t'), other = at('T');
    const side = Object.entries(STEP).find(([, [dr, dc]]) => !['x', 'h'].includes(g.cellAt(pad[0] - dr, pad[1] - dc)));
    g.standAt(pad[0] - side[1][0], pad[1] - side[1][1], ['U', 'R', 'D', 'L'].indexOf(side[0]));
    g.input('up');
    await new Promise((r) => { const t = setInterval(() => { if (!g.debug().tween) { clearInterval(t); r(); } }, 50); });
    const teleported = g.state.r === other[0] && g.state.c === other[1];
    // Then the whole shortest way from the start, which needs the plate before the gate.
    const best = solve(g.base.map((r) => r.join('')));
    g.replay([...best.moves]);
    await new Promise((r) => { const t = setInterval(() => { if (g.state.finished) { clearInterval(t); r(); } }, 100); });
    return { teleported, plate: (g.state.held & 8) !== 0, steps: g.state.steps, best: best.moves.length, stars: g.state.stars };
  });
  assert.equal(run.teleported, true);
  assert.equal(run.plate, true);
  assert.equal(run.steps, run.best);
  assert.match(await page.$eval('#win-medal', (el) => el.textContent), /Huy chương Vàng/);

  await page.goto(site + '/', { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.getElementById('hero-canvas').classList.contains('on'));
  assert.deepEqual(errors, []);
});

test('Mechanics: pads, plates and secrets keep every level solvable, locks stay required, and the chain grows', () => {
  for (let L = 1; L <= 20; L++) {
    const plan = levelPlan(L);
    const lvl = generate({ seed: `chain/L${L}`, ...plan });
    const best = solve(lvl.grid);
    assert.ok(best, `level ${L} solvable`);
    assert.deepEqual(replay(lvl.grid, best.moves.split('')), { solved: true, steps: best.moves.length, extra: 0 }, `level ${L} replays`);
    const shown = solve(publicMap(lvl.grid));
    assert.ok(shown && shown.moves.length >= best.moves.length, `level ${L}: secrets are only shortcuts`);
    if (lvl.keys || lvl.plates) assert.equal(solve(lvl.grid.map((r) => r.replace(/[abcp]/g, '.'))), null, `level ${L}: locks needed`);
    assert.ok(lvl.stars <= 3);
    if (L > 1) assert.ok(plan.size >= levelPlan(L - 1).size);
  }
  assert.deepEqual([medal(10, 10).code, medal(15, 10).code, medal(30, 10).code], ['gold', 'silver', 'bronze']);
});

test('Level chain and extras through links: next level is offered, codes are checked', async () => {
  const res = await resolution('/play?seed=hanh-trinh&level=3&theme=forest');
  assert.equal(res.status, 'ready');
  assert.equal(res.understood.level, 3);
  assert.match(res.next[0].url_template, /level=4/);
  const rich = await resolution('/play?seed=x&size=10&rooms=3&extras=plates,teleport');
  assert.equal(rich.status, 'ready');
  assert.ok(rich.understood.map.some((row) => row.includes('p')) && rich.understood.map.some((row) => row.includes('t')));
  const bad = await resolution('/play?seed=x&extras=lava');
  assert.equal(bad.issues[0].code, 'unknown_code');
  const mixed = await resolution('/play?seed=x&level=2&size=9');
  assert.ok(mixed.issues.some((i) => i.param === 'size'));
});

const FROZEN = 'e5adb9121ebb751b83ee94659a80150f73f1c0ad27b3d0906c7af8c69236589e';

test('Static files revalidate (ETag, no-cache) and every three.js name the game uses is in the bundle', async () => {
  const r = await get('/vendor/three.js');
  assert.equal(r.headers.get('cache-control'), 'no-cache');
  const etag = r.headers.get('etag');
  assert.ok(etag);
  assert.equal((await get('/vendor/three.js', { 'if-none-match': etag })).status, 304);
  const game = readFileSync(new URL('./public/js/game.js', import.meta.url), 'utf8');
  const entry = readFileSync(new URL('./scripts/three-entry.js', import.meta.url), 'utf8');
  for (const name of new Set([...game.matchAll(/THREE\.([A-Z]\w+)/g)].map((m) => m[1]))) assert.ok(entry.split(/[^A-Za-z0-9]+/).includes(name), `three-entry.js exports ${name}`);
  for (const n of ['torch_mounted', 'barrel_large']) assert.equal((await get(`/assets/kaykit/${n}.glb`)).status, 200);
});
