// LAP Motion: the link language, the runtime, and LAP conformance for a propose provider (PROTOCOL 12.2).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { createMotionApp } from './src/app.js';
import { apply, docToOps, emptyDoc, parseOps } from './src/core/ops.js';
import { Machine, animFrame, boxes, frame, outlinePoints, simulate, solve, textLines } from './src/core/runtime.js';
import { bundle } from './src/bundle.js';
import { poseSvg } from './src/core/svg.js';
import { fileText } from './src/core/text.js';
import { OPS, PRESETS, PROPS, TYPE_PROPS } from './src/core/vocab.js';
import { SAMPLES } from './src/samples.js';
import { opsUrl } from './src/discovery.js';

const origin = 'http://motion.test';
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const schema = (file) => ajv.compile(JSON.parse(readFileSync(new URL('../spec/' + file, import.meta.url), 'utf8')));
const manifestValid = schema('lap.schema.json');
const resolutionValid = schema('resolution.schema.json');
const S = Object.fromEntries(SAMPLES.map((s) => [s.id, s]));

const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const build = (ops, from = emptyDoc()) => {
  const r = apply(from, ops);
  assert.deepEqual(r.issues.map((i) => i.message), [], ops.slice(0, 80));
  return r.doc;
};

function makeApp() {
  const app = createMotionApp({ origin });
  const req = (path, init = {}) => app.request(new URL(path, origin).href, init);
  const post = (path, form, headers = { 'sec-fetch-site': 'same-origin' }) => req(path, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(form).toString() });
  const field = (html, name) => new RegExp(`name="${name}" value="([^"]*)"`).exec(html)?.[1]?.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');
  /** Open a preview page and submit its form, as a person clicking the button would. */
  async function click(path) {
    const html = await (await req(path)).text();
    const action = /<form class="commit" method="post" action="([^"]+)"/.exec(html)?.[1];
    assert.ok(action, `no commit form on ${path}`);
    const form = { ops: field(html, 'ops'), token: field(html, 'token'), idem: field(html, 'idem') };
    const v = field(html, 'version');
    if (v !== undefined) form.version = v;
    return { res: await post(action, form), form, action };
  }
  return { app, req, post, click };
}
async function createProject(t, ops) {
  const r = await t.click('/new?ops=' + encodeURIComponent(ops));
  assert.equal(r.res.status, 303);
  const loc = r.res.headers.get('location');
  const id = /^\/p\/([a-z2-7]{12})\/r\//.exec(loc)[1];
  return { id, loc };
}

// The link language ---------------------------------------------------------------------------------------------
test('every sample builds without issues and rebuilds from its own ops', () => {
  for (const s of SAMPLES) {
    const doc = build(s.ops);
    // Baked motion (gait, spring) writes many keys, so the rebuild can be longer than a link: it is posted.
    const r = apply(emptyDoc(), docToOps(doc).join(';'), { post: true });
    assert.deepEqual(r.issues.map((i) => i.message), [], s.id);
    // Only the order among siblings draws anything; compare the parts in tree order.
    const tree = (d) => { const out = []; const walk = (p) => { for (const n of d.nodes.filter((x) => x.parent === p)) { out.push(n); walk(n.name); } }; walk(null); return { ...d, nodes: out }; };
    assert.deepEqual(sorted(tree(r.doc)), sorted(tree(doc)), s.id);
  }
});

test('typos come back as issues with a corrected link (INV-5)', () => {
  const r = apply(emptyDoc(), 'add:elipse,name=Arm;add:rect,name=Box,fil=red;set:Bxo,fill=red;ad:rect,name=Cup');
  assert.equal(r.issues.length, 4);
  assert.match(r.issues[0].message, /did you mean ellipse/);
  assert.match(r.issues[1].message, /did you mean fill/);
  // Later steps are checked against the corrected earlier ones, so one corrected link fixes them all.
  assert.match(r.issues[2].message, /did you mean Box/);
  assert.equal(r.fixed, 'add:ellipse,name=Arm;add:rect,name=Box,fill=red;set:Box,fill=red;add:rect,name=Cup');
  const fixed = apply(emptyDoc(), r.fixed);
  assert.deepEqual(fixed.issues, []);
});

test('a failed step leaves no half change, and limits hold', () => {
  const r = apply(emptyDoc(), 'add:rect,name=A,size=10/10,radius=-4');
  assert.equal(r.doc.nodes.length, 0);
  assert.equal(r.issues[0].code, 'out_of_range');
  assert.equal(apply(emptyDoc(), 'add:rect;'.repeat(200)).issues[0].code, 'out_of_range');
  assert.match(apply(emptyDoc(), 'x'.repeat(9000)).issues[0].message, /limit/);
  assert.equal(apply(emptyDoc(), 'add:rect,name=A;add:rect,name=A').issues[0].code, 'conflict');
});

test('quoted values may hold commas and semicolons', () => {
  const doc = build('add:text,name=T,text="Hi, there; friend"');
  assert.equal(doc.nodes[0].props.text, 'Hi, there; friend');
  assert.equal(parseOps('add:text,name=T,text="a,b"')[0].params[1][1], 'a,b');
});

test('copy with mirror flips positions, children, points and keys', () => {
  const doc = build('board:size=400/300;add:bone,name=ArmL,at=100/150,rot=20;add:rect,name=ArmL_Hand,parent=ArmL,size=10/40,offset=6/20;anim:Wave,dur=1;key:Wave,ArmL.rotation,0=20,1=-60;copy:ArmL,name=ArmR,mirror=x');
  const r = doc.nodes.find((n) => n.name === 'ArmR');
  assert.equal(r.props.x, 300);
  assert.equal(r.props.rotation, -20);
  const hand = doc.nodes.find((n) => n.name === 'ArmR_Hand');
  assert.equal(hand.parent, 'ArmR');
  assert.equal(hand.props.offset_x, -6);
  const track = doc.anims[0].tracks.find((t) => t.node === 'ArmR');
  assert.deepEqual(track.keys.map((k) => k.v), [-20, 60]);
});

test('behind draws a child before its parent; order moves siblings', () => {
  const doc = build('add:ellipse,name=Head;add:polygon,name=Ear,parent=Head,behind=1;add:ellipse,name=Eye,parent=Head;add:rect,name=Hat;order:Hat,to=back');
  assert.deepEqual(frame(doc).map((i) => i.name), ['Hat', 'Ear', 'Head', 'Eye']);
});

test('keys ease and overshoot, points morph, colours blend', () => {
  const doc = build('add:path,name=M,pts=0/0|10/0|10/10;add:rect,name=R,fill=000000;anim:A,dur=1;key:A,M.pts,0=0/0|10/0|10/10,1=0/0|20/0|20/20~linear;key:A,R.fill,0=000000~linear,1=ffffff;key:A,R.x,0=0~back,1=100');
  const half = animFrame(doc, 'A', 0.5);
  assert.deepEqual(half.get('M').pts[2], [15, 15]);
  const fill = half.get('R').fill;
  assert.ok(Math.abs(fill.stops[0][0] - 127.5) < 1);
  const xs = Array.from({ length: 20 }, (_, i) => animFrame(doc, 'A', (i + 1) / 21).get('R').x);
  assert.ok(Math.max(...xs) > 100, 'back easing overshoots');
});

test('presets write ordinary keys for every preset', () => {
  for (const kind of Object.keys(PRESETS)) {
    const node = kind === 'draw' ? 'add:path,name=P,pts=0/0|10/10,closed=0' : 'add:rect,name=P';
    const doc = build(`${node};preset:${kind},node=P,anim=A`);
    assert.ok(doc.anims[0].tracks.length >= 1, kind);
    assert.ok(doc.anims[0].tracks.every((t) => t.keys.length >= 2), kind);
  }
});

test('the vocabulary is consistent', () => {
  for (const [type, props] of Object.entries(TYPE_PROPS)) for (const p of props) assert.ok(PROPS[p], `${type}.${p}`);
  const base = 'add:bone,name=Upper;add:bone,name=Lower,parent=Upper,at=80/0;add:group,name=Goal,at=100/100;anim:Wave,dur=1;add:group,name=Eyes;add:ellipse,name=EyeL,parent=Eyes;add:ellipse,name=Pupils;add:rect,name=Hat;add:ellipse,name=Body;anim:Blink,dur=1;key:Blink,EyeL.scale_y,0=1,1=0.2;anim:Talk,dur=1;machine:Main;input:Main,lookX,type=number;input:Main,talk,type=bool;input:Main,wave,type=trigger;state:Main,Idle;state:Main,Talk;add:path,name=Mouth,pts=0/0|1/1';
  for (const [name, op] of Object.entries(OPS)) {
    // Ops that work on a skeleton run on one: an animal has every bone the examples name (ElbowL, HipL, Tail1).
    const rig = ['part', 'gait', 'spring', 'layer', 'wear'].includes(name) ? ';skeleton:animal;gait:Walk;part:Spine,name=Shirt,coat=clothes,outfit=School' : '';
    const r = apply(build(name === 'add' ? base : `add:ellipse,name=Head;${base}${rig}`), op.example);
    assert.deepEqual(r.issues.map((i) => i.message), [], `${name} example: ${op.example}`);
  }
});

// The runtime ---------------------------------------------------------------------------------------------------
test('state machine layers, triggers, exit, fades, binds and pointer listeners', () => {
  const doc = SAMPLES[0].doc;
  const sim = simulate(doc, 'Main', [
    { t: 0.3, input: 'talk', value: true }, { t: 1, input: 'talk', value: false }, { t: 1.2, input: 'wave', value: true },
    { t: 1.3, event: 'click', node: 'Body' }, { t: 0.1, event: 'move', node: 'board', pos: [1, 0] },
  ], [0.5, 1.5, 3.5]);
  const moves = sim.trace.map((t) => `${t.layer}:${t.from}>${t.to}`);
  assert.deepEqual(moves, ['mouth:Quiet>Talking', 'mouth:Talking>Quiet', 'arm:Rest>Waving', 'fun:Calm>Jumping', 'fun:Jumping>Calm', 'arm:Waving>Rest']);
  assert.equal(sim.frames[0].status.find((s) => s.layer === 'mouth').state, 'Talking');
  assert.equal(sim.inputs.lookX, 1);
  // The bind moved the pupils by the full range.
  const base = doc.nodes.find((n) => n.name === 'EyeL_Pupil').props.x;
  assert.equal(sim.frames[2].pose.get('EyeL_Pupil').x, base + 7);
  // A click on a child reaches the listener on its parent (ArmR_Hand -> ArmR).
  const m = new Machine(doc, 'Main');
  assert.ok(m.pointer('click', 'ArmR_Hand'));
  m.advance(1 / 60);
  assert.equal(m.status().find((s) => s.layer === 'arm').state, 'Waving');
});

test('blend states mix animations by a number input', () => {
  const doc = build('add:rect,name=R;anim:Low,dur=1;key:Low,R.x,0=0,1=0;anim:High,dur=1;key:High,R.x,0=100,1=100;machine:M;input:M,amount,type=number;state:M,Mix,blend=amount:Low@0|High@1');
  const m = new Machine(doc, 'M');
  m.set('amount', 0.25);
  assert.equal(m.pose().get('R').x, 25);
});

test('boxes, text and SVG agree with the parts', () => {
  const doc = SAMPLES[0].doc;
  const b = boxes(doc).get('Body');
  assert.ok(b[0] > 100 && b[2] < 380 && b[1] > 50 && b[3] < 400, String(b));
  const svg = poseSvg(doc, null);
  assert.match(svg, /^<svg xmlns/);
  assert.match(svg, /linearGradient/);
  const txt = fileText(doc, { title: 't', version: 1, updated: 'now', urls: { board: 'B', edit: 'E', anim: (n) => n, machine: (n) => n, json: 'J' } });
  assert.match(txt, /- Char \[group\]/);
  assert.match(txt, /OPS THAT REBUILD THIS PROJECT/);
  assert.ok(txt.includes(docToOps(doc)[1]));
});

// LAP conformance -----------------------------------------------------------------------------------------------
test('C-01 manifest is valid; C-11 guide, manifest and samples come from one source', async () => {
  const { req } = makeApp();
  const manifest = await (await req('/.well-known/lap.json')).json();
  assert.ok(manifestValid(manifest), JSON.stringify(manifestValid.errors));
  const guide = await (await req('/llms.txt')).text();
  for (const name of Object.keys(OPS)) assert.ok(guide.includes(`${name}: ${OPS[name].example}`), name);
  for (const p of Object.keys(PRESETS)) assert.ok(guide.includes(p), p);
  // One read for an agent: the whole tool, skeleton workflow included, in about 4,000 tokens.
  assert.ok(guide.length < 16000, `guide is ${guide.length} characters`);
  const home = await (await req('/')).text();
  assert.ok(home.indexOf('agent-guide') < home.indexOf('class="hero"'), 'guide first in main');
  assert.match(home, /rel="describedby"/);
  const examples = await (await req('/examples.txt')).text();
  for (const s of SAMPLES) assert.ok(examples.includes(s.title));
});

test('C-02 every manifest example opens with no side effects; C-03 GET never commits', async () => {
  const { app, req } = makeApp();
  const manifest = await (await req('/.well-known/lap.json')).json();
  const sample = SAMPLES[0].pid;
  for (const a of manifest.actions) for (const ex of a.examples) {
    const url = ex.url.replace('PROJECT', sample);
    const r = await app.request(url);
    assert.ok([200, 302].includes(r.status), `${url} -> ${r.status}`);
  }
  // Opening /new many times creates nothing: a project only exists after the POST.
  const r = await req('/new?ops=' + encodeURIComponent(S.ball.ops));
  const html = await r.text();
  const token = /name="token" value="([^"]+)"/.exec(html)[1];
  assert.ok(token);
  assert.equal((await req('/p/aaaaaaaaaaaa')).status, 404);
});

test('C-04 resolution JSON is valid, has corrected links, and carries pictures when ready', async () => {
  const { req } = makeApp();
  const bad = await (await req('/new?lap=json&ops=' + encodeURIComponent('add:elipse,name=A'))).json();
  assert.ok(resolutionValid(bad), JSON.stringify(resolutionValid.errors));
  assert.equal(bad.status, 'invalid');
  assert.match(bad.issues[0].suggestions[0].url, /add:ellipse,name=A/);
  const good = await (await req('/new?lap=json&ops=' + encodeURIComponent(SAMPLES[0].ops))).json();
  assert.ok(resolutionValid(good), JSON.stringify(resolutionValid.errors));
  assert.equal(good.status, 'ready');
  assert.ok(good.next.some((n) => new URL(n.url).pathname === '/new/anim/Talk.png' && new URL(n.url).searchParams.has('ops')));
  const png = await req(good.next[0].url.replace(origin, ''));
  assert.equal(png.headers.get('content-type'), 'image/png');
  const empty = await (await req('/new?lap=json')).json();
  assert.ok(resolutionValid(empty));
  assert.equal(empty.status, 'needs_input');
});

test('checked links report missing steps and truncated values without offering to save', async () => {
  const { req } = makeApp();
  const intact = opsUrl('/new', 'add:ellipse,name=Ball;set:Ball,fill=orange');
  const full = await (await req(intact + '&lap=json')).json();
  assert.equal(full.status, 'ready');
  for (const [path, message] of [[intact.split(';')[0], /1\/2 bước/], [intact.slice(0, -2), /độ dài dự kiến/]]) {
    const html = await (await req(path)).text();
    assert.match(html, message);
    assert.doesNotMatch(html, /class="commit"/);
    const result = await (await req(path + '&lap=json')).json();
    assert.equal(result.status, 'invalid');
    assert.ok(resolutionValid(result), JSON.stringify(resolutionValid.errors));
    assert.match(result.issues[0].message, message);
    assert.equal(result.next, undefined);
  }
  assert.equal((await (await req('/new?ops=add:ellipse,name=Ball&lap=json')).json()).status, 'ready');
});

test('blink preview reports the real shortened cycle and input labels survive editing and export', async () => {
  const { req } = makeApp();
  const fixture = S.ti;
  const edit = opsUrl(`/p/${fixture.pid}/edit`, 'preset:blink,node=Eyes,anim=Blink,every=2', { version: 1 });
  const html = await (await req(edit)).text();
  assert.match(html, /chu kỳ từ 3\.6 xuống 2 giây/);
  assert.match(html, /Nhờ AI chỉnh tiếp/);
  const review = await (await req(edit.replace('version=1', 'version=2') + '&lap=json')).json();
  assert.equal(review.status, 'invalid');
  assert.equal(review.issues[0].code, 'changed');
  const doc = build('machine:Main;input:Main,fast,type=bool,label=Bay vút;input:Main,fast,type=bool,value=1');
  assert.equal(doc.machines[0].inputs[0].label, 'Bay vút');
  assert.deepEqual(build(docToOps(doc).join(';')), doc);
});

test('create, edit, C-07 idempotency, C-08 stale preview, C-09 receipts, undo', async () => {
  const t = makeApp();
  const { id, loc } = await createProject(t, S.ball.ops);
  const receipt = await (await t.req(loc + '?lap=json')).json();
  assert.equal(receipt.status, 'committed');
  assert.equal(receipt.kind, 'create');
  // Edit through the preview page.
  const edit = `/p/${id}/edit?ops=${encodeURIComponent('set:Ball,fill=red')}`;
  const first = await t.click(edit);
  assert.equal(first.res.status, 303);
  const again = await t.post(first.action, first.form); // same idempotency key
  assert.equal(again.headers.get('location'), first.res.headers.get('location'));
  const p1 = await (await t.req(`/p/${id}/project.json`)).json();
  assert.equal(p1.version, 2);
  assert.equal(p1.doc.nodes.find((n) => n.name === 'Ball').props.fill, 'e5484d');
  // A preview made at version 2, committed after another change, is refused (INV-3).
  const html = await (await t.req(`/p/${id}/edit?ops=${encodeURIComponent('set:Ball,fill=blue')}`)).text();
  await t.click(`/p/${id}/edit?ops=${encodeURIComponent('set:Ball,fill=green')}`);
  const stale = await t.post(`/p/${id}/apply`, { ops: 'set:Ball,fill=blue', token: /name="token" value="([^"]+)"/.exec(html)[1], idem: 'x1', version: '2' });
  assert.equal(stale.status, 409);
  // Undo the newest change.
  const p2 = await (await t.req(`/p/${id}/project.json`)).json();
  const page = await (await t.req(`/p/${id}`)).text();
  const undoAction = /action="(\/p\/[a-z2-7]+\/r\/[a-z2-7]+\/undo)"/.exec(page)[1];
  const undone = await t.post(undoAction, {});
  assert.equal(undone.status, 303);
  const p3 = await (await t.req(`/p/${id}/project.json`)).json();
  assert.equal(p3.version, p2.version + 1);
  assert.equal(p3.doc.nodes.find((n) => n.name === 'Ball').props.fill, 'e5484d');
});

test('commits need the preview page: other origins and forged tokens are refused', async () => {
  const t = makeApp();
  const { id } = await createProject(t, S.ball.ops);
  const { form, action } = await (async () => {
    const html = await (await t.req(`/p/${id}/edit?ops=${encodeURIComponent('set:Ball,fill=red')}`)).text();
    return { action: `/p/${id}/apply`, form: { ops: 'set:Ball,fill=red', token: /name="token" value="([^"]+)"/.exec(html)[1], idem: 'z', version: '1' } };
  })();
  assert.equal((await t.post(action, form, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await t.post(action, form, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await t.post(action, { ...form, ops: 'delete:Ball' })).status, 403);
  assert.equal((await t.post(action, form)).status, 303);
  // Samples never change; editing one makes a copy.
  const sample = S.button.pid;
  const fork = await t.click(`/p/${sample}/edit?ops=${encodeURIComponent('set:Face,fill=green')}`);
  assert.equal(fork.action, `/p/${sample}/fork`);
  assert.equal(fork.res.status, 303);
  assert.notEqual(/\/p\/([a-z2-7]+)\//.exec(fork.res.headers.get('location'))[1], sample);
  assert.equal((await t.post(`/p/${sample}/apply`, form)).status, 403);
});

test('grants: only the page creates them; agents apply with a key, counted and revocable', async () => {
  const t = makeApp();
  const { id } = await createProject(t, S.ball.ops);
  assert.equal((await t.post(`/p/${id}/grant`, { minutes: '15', applies: '10' }, { origin: 'https://evil.example' })).status, 403);
  const html = await (await t.post(`/p/${id}/grant`, { minutes: '15', applies: '10' })).text();
  const key = /Bearer (lm_[A-Za-z0-9_-]+)/.exec(html)[1];
  const agent = (body, headers = {}) => t.req(`/p/${id}/apply`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const ok = await agent({ ops: 'set:Ball,fill=purple', version: 1 }, { 'idempotency-key': 'k1' });
  assert.equal(ok.status, 201);
  const rec = await ok.json();
  assert.equal(rec.grant_left, 9);
  assert.match(rec.undo_url, /\/undo$/);
  assert.equal((await agent({ ops: 'set:Ball,fill=purple', version: 1 }, { 'idempotency-key': 'k1' })).status, 200);
  assert.equal((await agent({ ops: 'set:Ball,fill=red', version: 1 })).status, 409);
  const bad = await agent({ ops: 'set:Bal,fill=red' });
  assert.equal(bad.status, 422);
  assert.equal((await bad.json()).fixed_ops, 'set:Ball,fill=red');
  assert.equal((await t.req(`/p/${id}/apply`, { method: 'POST', headers: { authorization: 'Bearer lm_wrong', 'content-type': 'application/json' }, body: '{"ops":"set:Ball,fill=red"}' })).status, 403);
  assert.equal((await t.post(`/p/${id}/grant/revoke`, {})).status, 303);
  assert.equal((await agent({ ops: 'set:Ball,fill=red' })).status, 403);
});

test('C-10 headers; pictures and runs for agents', async () => {
  const { req } = makeApp();
  const pid = SAMPLES[0].pid;
  const page = await req(`/p/${pid}`);
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.equal(page.headers.get('x-robots-tag'), 'noindex');
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  for (const path of [`/p/${pid}/board.png`, `/p/${pid}/anim/Wave.png`, `/p/${pid}/machine/Main.png?do=0.2:talk=1|0.8:wave`]) {
    const r = await req(path);
    assert.equal(r.status, 200, path);
    const buf = Buffer.from(await r.arrayBuffer());
    assert.equal(buf.subarray(1, 4).toString(), 'PNG', path);
  }
  const trace = await (await req(`/p/${pid}/machine/Main.txt?do=0.2:talk=1|0.8:wave|1:click=Body|1.1:tlak=1`)).text();
  assert.match(trace, /mouth: Quiet > Talking/);
  assert.match(trace, /arm: Rest > Waving/);
  assert.match(trace, /no input tlak in Main; did you mean talk\?/);
  const file = await (await req(`/p/${pid}/file.txt`)).text();
  assert.match(file, /STATE MACHINES \(1\)/);
  assert.ok(file.includes(`${origin}/p/${pid}/anim/Talk.png`));
  assert.equal((await req('/p/sampleti2222/anim/Nope.png')).status, 404);
});

// Rigging, effects, events, text, embedding, big posts ----------------------------------------------------------
test('IK puts the bone tip on a reachable target; aim, follow and limit work', () => {
  const doc = build('add:group,name=Rig,at=100/300;add:bone,name=Upper,parent=Rig,rot=-60,length=100;add:bone,name=Lower,parent=Upper,at=100/0,rot=40,length=90;add:group,name=Goal,at=240/220;constrain:Lower,type=ik,target=Goal');
  const { W } = solve(doc);
  const l = W.get('Lower');
  const tip = [l[0] * 90 + l[4], l[1] * 90 + l[5]];
  assert.ok(Math.hypot(tip[0] - 240, tip[1] - 220) < 0.5, String(tip));
  // Out of reach: the arm points straight at the goal.
  const far = build('add:bone,name=Upper,at=0/0,length=100;add:bone,name=Lower,parent=Upper,at=100/0,length=100;add:group,name=Goal,at=1000/0;constrain:Lower,type=ik,target=Goal');
  const f = solve(far).W.get('Lower');
  assert.ok(Math.abs(f[4] - 100) < 0.5 && Math.abs(f[5]) < 0.5 && Math.abs(Math.atan2(f[1], f[0])) < 0.01);
  const aim = solve(build('add:rect,name=Eye,at=0/0;add:group,name=T,at=0/50;constrain:Eye,type=aim,target=T')).W.get('Eye');
  assert.ok(Math.abs(Math.atan2(aim[1], aim[0]) - Math.PI / 2) < 1e-6);
  const fol = solve(build('add:group,name=P,at=10/10,rot=30;add:rect,name=R,parent=P;add:group,name=T,at=200/80;constrain:R,type=follow,target=T')).W.get('R');
  assert.ok(Math.abs(fol[4] - 200) < 1e-6 && Math.abs(fol[5] - 80) < 1e-6);
  const lim = build('add:rect,name=R,rot=80;constrain:R,type=limit,min=-30,max=30');
  assert.ok(Math.abs(Math.atan2(solve(lim).W.get('R')[1], solve(lim).W.get('R')[0]) * 180 / Math.PI - 30) < 1e-6);
  assert.match(apply(build('add:rect,name=R;add:group,name=T'), 'constrain:R,type=ik,target=T').issues[0].message, /ik goes on a bone/);
});

test('skin bends an outline with its bones and leaves it alone at rest', () => {
  const restDoc = build([
    'add:group,name=Rig,at=120/300',
    'add:bone,name=Upper,parent=Rig,rot=-70,length=120',
    'add:bone,name=Lower,parent=Upper,at=120/0,rot=60,length=110',
    'add:path,name=Limb,parent=Rig,pts=15/5.5|34.6/-51.3|50/-102|97.3/-110.5|151.5/-120.1|163.2/-134.3|147.3/-143.7|93.1/-134.2|32/-123.5|6.4/-61.5|-15/-5.5|-5.5/15,smooth=1,skin=Upper/Lower',
  ].join(';'));
  const restItem = frame(restDoc).find((i) => i.name === 'Limb');
  // At rest the skinned outline sits exactly where it was drawn (Rig at 120/300).
  assert.ok(Math.abs(restItem.segs[0][1] - (120 + 15)) < 0.01 && Math.abs(restItem.segs[0][2] - (300 + 5.5)) < 0.01, JSON.stringify(restItem.segs[0]));
  const bent = frame(restDoc, new Map([['Lower', { rotation: 120 }]])).find((i) => i.name === 'Limb');
  assert.ok(Math.abs(bent.segs[0][1] - restItem.segs[0][1]) < 2, 'points near the shoulder barely move');
  const tipRest = restItem.segs[6].slice(-2), tipBent = bent.segs[6].slice(-2);
  assert.ok(Math.hypot(tipRest[0] - tipBent[0], tipRest[1] - tipBent[1]) > 50, 'points near the hand follow the lower bone');
  assert.match(apply(build('add:bone,name=B;add:path,name=P,parent=B,pts=0/0|1/1'), 'set:P,skin=B').issues[0].message, /is inside B/);
});

test('the published AX-02 arm reaches the work-area corners with a level wrist and holds its grip', async () => {
  const { req } = makeApp();
  const { doc, id } = await (await req('/p/samplearm222/project.json')).json();
  assert.equal(id, S.arm.pid);
  assert.equal(doc.board.name, S.arm.title);
  const m = new Machine(doc, 'Main');
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    m.set('gx', x);
    m.set('gy', y);
    const { W } = solve(doc, m.pose());
    const wrist = W.get('Wrist');
    const target = W.get('Target');
    assert.ok(Math.hypot(wrist[4] - target[4], wrist[5] - target[5]) < 0.001);
    assert.ok(Math.abs(wrist[1]) < 0.001 && wrist[0] > 0);
  }
  const jawY = () => solve(doc, m.pose()).value(doc.nodes.find(n => n.name === 'JawA'), 'y');
  m.fire('grip');
  m.advance(0.5);
  m.advance(0.5);
  assert.equal(jawY(), -8);
  m.fire('grip');
  m.advance(0.5);
  m.advance(0.5);
  assert.equal(jawY(), -16);
});

test('weighted path pins exact vertices, blends the middle and round-trips through ops', () => {
  const doc = build([
    'add:group,name=Rig,at=100/100',
    'add:bone,name=Root,parent=Rig,length=40',
    'add:bone,name=Tip,parent=Root,at=40/0,length=20',
    'add:path,name=Wing,parent=Rig,pts=0/0|20/0|60/0,closed=0,smooth=1,skin=Root/Tip,skin_weights=0:1/0|1:1/1|2:0/1',
  ].join(';'));
  const pose = new Map([['Tip', { rotation: 90 }]]);
  const wing = doc.nodes.find(n => n.name === 'Wing');
  const points = outlinePoints(doc, wing, solve(doc, pose));
  assert.deepEqual(points, [[100, 100], [130, 90], [140, 120]]);
  assert.deepEqual(frame(doc, pose).find(n => n.name === 'Wing').segs.map(s => s.slice(-2)), points);
  assert.deepEqual(build(docToOps(doc).join(';')), doc);
  const mirror = build('copy:Rig,name=Mirror,mirror=x;rename:Tip,to=Outer', doc);
  const mirrored = mirror.nodes.find(n => n.name === 'Wing_Mirror');
  assert.deepEqual(mirrored.props.skin_weights, wing.props.skin_weights);
  assert.deepEqual(mirrored.props.skin, ['Root_Mirror', 'Tip_Mirror']);
  assert.deepEqual(mirror.nodes.find(n => n.name === 'Wing').props.skin, ['Root', 'Outer']);
  const reduced = build('delete:Tip', doc).nodes.find(n => n.name === 'Wing');
  assert.deepEqual(reduced.props.skin_weights, [[0, [1]], [1, [1]]]);
  for (const op of ['set:Wing,skin_weights=0:0/0', 'set:Wing,skin_weights=0:1|2:1', 'set:Wing,skin_weights=3:1/0',
    'set:Wing,skin=Tip/Root', 'key:A,Wing.pts,0=0/0|1/1', 'parent:Wing,to=Tip']) {
    const r = apply(doc, op);
    assert.ok(r.issues.length, op);
    assert.deepEqual(r.doc, doc);
  }
});

test('clip, shadow, blur, dash and multi-line text reach the SVG', () => {
  const doc = build('add:ellipse,name=Mask,at=100/100,size=80/80,visible=0;add:group,name=G,clip=Mask;add:rect,name=R,parent=G,at=100/100,dash=8/4,stroke=ink,shadow=0/4/8/00000066,blur=2;add:text,name=T,text="one\\ntwo three four five",wrap=60,font_size=20');
  const svg = poseSvg(doc, null);
  assert.match(svg, /<clipPath id="[^"]*c_Mask"><path d="M0 -40[^"]*" transform="matrix\(1 0 0 1 100 100\)"/);
  assert.match(svg, /<g clip-path="url\(#[^"]*c_Mask\)"><g filter="url/);
  assert.match(svg, /feDropShadow[^>]*flood-opacity="0.4"/);
  assert.match(svg, /feGaussianBlur in="SourceGraphic" stdDeviation="2"/);
  assert.match(svg, /stroke-dasharray="8 4"/);
  assert.equal((svg.match(/<tspan/g) ?? []).length, 5);
  assert.deepEqual(textLines('one two three', 20, 0), ['one two three']);
});

test('events from timelines, state entry and pointer listeners', () => {
  const doc = build('add:rect,name=R;anim:A,dur=1,loop=loop;key:A,R.x,0=0,1=10;event:A,at=0.5,name=half;event:A,at=0,name=start;machine:M;input:M,go,type=trigger;state:M,Idle;state:M,Run,anim=A,enter=running;go:M,Idle>Run,when=go;on:R,click,emit=poke');
  const sim = simulate(doc, 'M', [{ t: 0.1, input: 'go', value: true }, { t: 0.2, event: 'click', node: 'R' }], [2.4]);
  const names = sim.events.map((e) => e.name);
  assert.deepEqual(names.slice(0, 4), ['running', 'start', 'poke', 'half']);
  assert.equal(names.filter((n) => n === 'half').length, 2);
  const m = new Machine(doc, 'M');
  m.fire('go');
  m.advance(0.6);
  assert.deepEqual(m.takeEvents().map((e) => e.name), ['running', 'start']);
  assert.deepEqual(m.takeEvents(), []);
});

test('text inputs drive text parts and conditions', () => {
  const doc = build('add:text,name=Cap,text=x;machine:M;input:M,caption,type=text,value="Xin chào, bạn";state:M,Quiet;state:M,Speak;go:M,Quiet>Speak,when=caption;go:M,Speak>Quiet,when=!caption;bind:Cap.text,input=caption');
  const m = new Machine(doc, 'M');
  assert.equal(m.pose().get('Cap').text, 'Xin chào, bạn');
  m.advance(0.02);
  assert.equal(m.status()[0].state, 'Speak');
  m.set('caption', '');
  m.advance(0.02);
  assert.equal(m.status()[0].state, 'Quiet');
  assert.ok(docToOps(doc).includes('input:M,caption,type=text,value="Xin chào, bạn"'));
});

test('the bundle runs, embeds and exports', async () => {
  const code = bundle();
  assert.match(code, /customElements\.define\('lap-motion'/);
  // The bundle carries the runtime only (no ops): it draws what the server built, item for item, layers included.
  const runtimeOnly = code.replace(/\nconst \{ Player \} = __player;[\s\S]*$/, '\nexport const M = __runtime.Machine, F = __runtime.frame, N = __doc.normalize;');
  const mod = await import('data:text/javascript;base64,' + Buffer.from(runtimeOnly).toString('base64'));
  for (const doc of [...SAMPLES.map((s) => s.doc), apply(emptyDoc(), 'skeleton:animal,body=1;layer:LegR,to=front').doc]) {
    assert.deepEqual(mod.F(mod.N(structuredClone(doc))).map((it) => it.name), frame(doc).map((it) => it.name));
  }
  const { req } = makeApp();
  const js = await req('/js/lap-motion.js');
  assert.equal(js.headers.get('access-control-allow-origin'), '*');
  const json = await req(`/p/${SAMPLES[0].pid}/project.json`);
  assert.equal(json.headers.get('access-control-allow-origin'), '*');
  const html = await req(`/p/${SAMPLES[0].pid}/export.html`);
  assert.match(html.headers.get('content-disposition'), /attachment; filename="Ti\.html"/);
  const page = await html.text();
  assert.match(page, /<lap-motion><\/lap-motion>/);
  assert.ok(!/<\/script[^>]*>[\s\S]*<\/script>/.test(page.slice(0, page.lastIndexOf('</script>'))), 'no early </script>');
});

test('agents post the edit link itself, with far more steps than a link holds', async () => {
  const t = makeApp();
  const { id } = await createProject(t, S.ball.ops);
  const html = await (await t.post(`/p/${id}/grant`, { minutes: '15', applies: '10' })).text();
  const key = /Bearer (lm_[A-Za-z0-9_-]+)/.exec(html)[1];
  assert.equal((await t.req(`/p/${id}/edit?ops=set:Ball,fill=red`, { method: 'POST' })).status, 401);
  const viaLink = await t.req(`/p/${id}/edit?ops=set:Ball,fill=red&version=1`, { method: 'POST', headers: { authorization: `Bearer ${key}` } });
  assert.equal(viaLink.status, 201);
  const many = Array.from({ length: 400 }, (_, i) => `add:ellipse,name=Dot${i},at=${i % 40 * 10}/${Math.floor(i / 40) * 10},size=6/6`).join(';');
  assert.equal(apply(emptyDoc(), many).issues[0].code, 'out_of_range');
  const big = await t.req(`/p/${id}/apply`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ ops: many }) });
  assert.equal(big.status, 201);
  const p = await (await t.req(`/p/${id}/project.json`)).json();
  assert.equal(p.doc.nodes.length, 402);
});

// Characters from a drawing ------------------------------------------------------------------------------------
import { traceLineArt } from './src/core/trace.js';
import { BODY_ROWS, CLOTHES_ROWS, RIG_PARTS, SHEET_PARTS, STYLES, autoRig, bodyPrompt, clothesPrompt, reach, sheetKind, sheetPrompt } from './src/core/rig.js';
import { decodePng } from './src/images.js';
import { DRAWN } from './src/samples.js';

/** A grey image with filled boxes: value 0 = ink, 255 = paper. */
function canvas(w, h) {
  const data = new Uint8Array(w * h).fill(255);
  const fill = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data[y * w + x] = v; };
  return { img: { width: w, height: h, data, channels: 1 }, fill };
}

test('trace: a coloured sheet keeps its colours; black outlines stay ink, dark brown stays a fill', () => {
  const W = 120, H = 60, data = new Uint8Array(W * H * 3).fill(255);
  const fill = (x0, y0, x1, y1, [r, g, b]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([r, g, b], (y * W + x) * 3); };
  fill(10, 10, 50, 50, [17, 17, 17]); fill(15, 15, 45, 45, [91, 58, 41]); // a dark brown area inside a black outline
  fill(70, 10, 110, 50, [17, 17, 17]); fill(75, 15, 105, 45, [230, 75, 75]);
  const t = traceLineArt({ width: W, height: H, data, channels: 3 });
  assert.equal(t.colored, true);
  assert.deepEqual(t.parts.map((p) => p.shapes.map((s) => (s.ink ? 'I' : s.color)).join(' ')), ['I 5b3a29', 'I e64b4b']);
});

test('trace: outlines nest (outline, paper inside, ink inside that) and parts are read in rows', () => {
  const { img, fill } = canvas(200, 120);
  // Part one: a ring with a dot inside (an eye). Part two, same row: a plain ring. Part three, next row: a bar.
  fill(10, 10, 60, 60, 0); fill(16, 16, 54, 54, 255); fill(30, 30, 40, 40, 0);
  fill(100, 12, 150, 58, 0); fill(106, 18, 144, 52, 255);
  fill(20, 90, 180, 104, 0);
  fill(170, 5, 172, 7, 0); // a speck: noise
  fill(30, 70, 34, 74, 0); // a dot under the eye (lash mark): joins the eye
  fill(190, 112, 194, 116, 0); // a lone dot far from everything: dropped
  const t = traceLineArt(img);
  assert.deepEqual(t.rows, [2, 1]);
  assert.equal(t.merged, 1);
  assert.deepEqual(t.parts.map((p) => p.shapes.map((s) => (s.ink ? 'I' : 'P')).join('')), ['IPII', 'IP', 'I']);
  const [ring] = t.parts[0].shapes;
  const xs = ring.pts.map((p) => p[0]), ys = ring.pts.map((p) => p[1]);
  assert.ok(Math.min(...xs) <= 10.5 && Math.max(...xs) >= 59.5 && Math.min(...ys) <= 10.5 && Math.max(...ys) >= 59.5, 'outer edge follows the pixels');
  assert.ok(ring.pts.length <= 12, `a square needs few points, got ${ring.pts.length}`);
});

test('rig: the older dressed sheet still becomes a rigged character whose ops apply cleanly', () => {
  const t = traceLineArt(decodePng(readFileSync(new URL('./public/img/sheet-sample.png', import.meta.url))));
  assert.deepEqual(t.rows, [4, 6, 6, 6, 1]);
  assert.equal(t.colored, true);
  const r = autoRig(t, { name: 'Bi' });
  assert.ok(r.ok, r.notes.join(' '));
  const res = apply(emptyDoc(), r.ops, { post: true });
  assert.deepEqual(res.issues.map((i) => i.message), []);
  const names = new Set(res.doc.nodes.map((n) => n.name));
  for (const p of [...SHEET_PARTS, 'Char', 'HeadRig', 'HipL', 'HipR', 'ShoulderL', 'ElbowL', 'ShoulderR', 'ElbowR']) assert.ok(names.has(p), p);
  assert.deepEqual(res.doc.anims.map((a) => a.name).sort(), ['Blink', 'Dance', 'Happy', 'Idle', 'Point', 'Surprise', 'Talk', 'Think', 'Walk', 'Wave']);
  const m = new Machine(res.doc, 'Main');
  m.set('talk', true); m.set('dance', true); m.fire('wave');
  for (let i = 0; i < 12; i++) m.advance(0.05);
  assert.deepEqual(m.status().map((s) => s.state), ['Dancing', 'Blinking', 'Talking', 'Waving', 'Calm']);
  // Feet on the ground and the head on top: every part inside the board.
  const b = boxes(res.doc);
  const node = (n) => res.doc.nodes.find((x) => x.name === n);
  assert.equal(node('Reference').props.visible, false, 'the reference is hidden');
  assert.equal(node('Torso_2').props.fill, 'ffcf3f', 'colours come from the sheet');
  for (const [n, [x0, y0, x1, y1]] of b) assert.ok(x0 >= 0 && y0 >= 0 && x1 <= res.doc.board.w && y1 <= res.doc.board.h, `${n} leaves the board`);
  // Skeleton first: the ops build skeleton:human before any part, and every part sits on its layer.
  assert.match(r.ops.split('\n')[1], /^skeleton:human,/);
  assert.equal(res.doc.layers.map((l) => l.name).join(' '), 'Back LegL LegR Body Head ArmL ArmR Reference');
});

const sheetOf = (file) => traceLineArt(decodePng(readFileSync(new URL(`./public/img/${file}`, import.meta.url))));
test('rig in coats: a body sheet is the bare body, each clothes sheet an outfit over it', () => {
  const body = sheetOf('sheet-body.png'), clothes = sheetOf('sheet-clothes.png');
  assert.equal(sheetKind(body), 'body');
  assert.equal(sheetKind(clothes), 'clothes');
  assert.deepEqual(body.rows, BODY_ROWS.map((r) => r.length));
  assert.deepEqual(clothes.rows, CLOTHES_ROWS.map((r) => r.length));
  const r = autoRig(body, { name: 'Bi', clothes: [clothes, clothes], outfits: ['School'] });
  assert.ok(r.ok, r.notes.join(' '));
  assert.deepEqual(r.outfits, ['School', 'Outfit2']);
  const res = apply(emptyDoc(), r.ops, { post: true });
  assert.deepEqual(res.issues.map((i) => i.message), []);
  const doc = res.doc, node = (n) => doc.nodes.find((x) => x.name === n);
  assert.equal(node('Torso').props.coat, 'base');
  assert.equal(node('LegL').props.coat, 'base');
  assert.equal(node('EyeL').props.coat, 'skin');
  assert.equal(node('SchoolTop').props.coat, 'clothes');
  assert.equal(node('SchoolTop').props.outfit, 'School');
  assert.equal(node('SchoolHairBack').props.layer, 'Back');
  assert.deepEqual(node('SchoolSleeveL_1').props.skin, ['ShoulderL', 'ElbowL'], 'sleeves bend at the elbow');
  assert.deepEqual(node('SchoolPantsR_1').props.skin, ['HipR', 'KneeR'], 'trouser legs bend at the knee');
  assert.equal(doc.wearing, 'School');
  // Three views: the bare body (grey, no face), with skin, dressed; and only the worn outfit shows.
  const names = (opts) => new Set(frame(doc, null, opts).map((i) => i.name));
  const bare = frame(doc, null, { coats: ['base'] });
  assert.ok(bare.every((i) => !/^(Eye|Mouth|Brow|School|Outfit2)/.test(i.name)), 'no face, no clothes');
  assert.ok(bare.filter((i) => i.name.startsWith('Torso_')).every((i) => /^([0-9a-f]{2})\1\1$/.test(i.fill) || i.fill === '1f2430'), 'grey mannequin');
  assert.ok(names({ coats: ['base', 'skin'] }).has('EyeL_1'));
  const dressed = frame(doc);
  assert.ok(dressed.some((i) => i.name.startsWith('SchoolTop')) && !dressed.some((i) => i.name.startsWith('Outfit2')));
  // In the Body layer the top draws over the torso: base < skin < clothes.
  const order = dressed.map((i) => i.name);
  assert.ok(order.findIndex((n) => n.startsWith('SchoolTop')) > order.findIndex((n) => n.startsWith('Torso_')));
  const other = apply(doc, 'wear:Outfit2').doc;
  assert.ok(frame(other).some((i) => i.name.startsWith('Outfit2Top')) && !frame(other).some((i) => i.name.startsWith('SchoolTop')));
  assert.ok(!frame(apply(doc, 'wear:none').doc).some((i) => /^(School|Outfit2)/.test(i.name)), 'wear:none takes everything off');
  // The drawn sample on the home page is this character with one outfit.
  assert.equal(DRAWN[0].ops, autoRig(body, { name: 'Bi', clothes: [clothes] }).ops);
  // A clothes sheet alone cannot be rigged: it says to drop the body first.
  const alone = autoRig(clothes);
  assert.equal(alone.ok, false);
  assert.match(alone.notes[0], /body sheet first/);
});

test('skeleton first: templates, parts on bones, layers, gait and spring', () => {
  for (const [ops, bones] of [['skeleton:human', 10], ['skeleton:human,facing=left', 10], ['skeleton:animal', 13], ['skeleton:bird', 12], ['skeleton:snake,segments=6', 6]]) {
    const r = apply(emptyDoc(), ops);
    assert.deepEqual(r.issues.map((i) => i.message), [], ops);
    assert.equal(r.doc.nodes.filter((n) => n.type === 'bone').length, bones, ops);
    assert.ok(r.doc.layers.length >= 2, ops);
    assert.match(r.notes.join(' '), /nothing drawn on them yet/, 'bare bones are reported');
    assert.ok(frame(r.doc, null, { bones: 'bare' }).every((i) => i.kind === 'bone'), 'a bare skeleton shows its bones');
  }
  // A part runs along its bone and moves with it.
  let r = apply(emptyDoc(), 'skeleton:human;part:ElbowL,name=ForearmL,thick=30,fill=skin;part:ShoulderL,name=UpperArmL,thick=34,fill=yellow');
  assert.deepEqual(r.issues, []);
  const fore = r.doc.nodes.find((n) => n.name === 'ForearmL'), elbow = r.doc.nodes.find((n) => n.name === 'ElbowL');
  assert.equal(fore.parent, 'ElbowL');
  assert.equal(fore.props.x, Math.round((elbow.props.length / 2) * 100) / 100);
  // Drawn after the elbow bone was made, the upper arm still draws under the forearm (chain order).
  const order = frame(r.doc).map((i) => i.name);
  assert.ok(order.indexOf('UpperArmL') < order.indexOf('ForearmL'));
  // Layers decide what is in front, apart from the tree: the left arm behind the body.
  r = apply(r.doc, 'part:Spine,name=Torso,thick=120,fill=red');
  const front = frame(r.doc).map((i) => i.name);
  assert.ok(front.indexOf('ForearmL') > front.indexOf('Torso'));
  const behind = frame(apply(r.doc, 'layer:ArmL,below=Body').doc).map((i) => i.name);
  assert.ok(behind.indexOf('ForearmL') < behind.indexOf('Torso'));
  assert.ok(!frame(apply(r.doc, 'layer:ArmL,visible=0').doc).some((i) => i.name === 'ForearmL'));
  // A typo in a layer name is caught; a new name makes a new layer on top.
  assert.match(apply(r.doc, 'set:Torso,layer=Bdy').issues[0].message, /did you mean Body/);
  assert.equal(apply(r.doc, 'set:Torso,layer=Cape').doc.layers.at(-1).name, 'Cape');
  // A second character needs a prefix; the corrected link gives it one.
  const twice = apply(emptyDoc(), 'skeleton:human;skeleton:human');
  assert.match(twice.issues[0].message, /prefix/);
  assert.deepEqual(apply(emptyDoc(), twice.fixed).issues, []);
  // Gait: feet stay on the ground while planted (IK), keys you can edit, no reach problems with the defaults.
  const walk = apply(emptyDoc(), 'board:size=700/450;skeleton:animal,height=300;gait:Walk;spring:Walk,node=Tail1');
  assert.deepEqual(walk.issues, []);
  assert.ok(!walk.notes.some((n) => /cannot reach/.test(n)), walk.notes.join(' '));
  const W = walk.doc, a = W.anims.find((x) => x.name === 'Walk');
  for (const leg of ['ElbowL', 'KneeR']) {
    const ys = [];
    for (let t = 0; t < a.dur; t += a.dur / 20) {
      const s = solve(W, animFrame(W, 'Walk', t));
      const m = s.W.get(leg), L = W.nodes.find((n) => n.name === leg).props.length;
      ys.push(m[1] * L + m[5]);
    }
    const ground = Math.max(...ys);
    assert.ok(ys.filter((y) => Math.abs(y - ground) < 1.5).length >= 8, `${leg} is planted for a good part of the cycle`);
  }
  assert.ok(a.tracks.some((tr) => tr.node === 'Tail3' && tr.prop === 'rotation'), 'the spring reaches the tail tip');
  assert.match(apply(emptyDoc(), 'gait:Walk').issues[0].message, /build one first/);
});

test('coats and outfits: wear picks one, pictures and file.txt show them', async () => {
  const r = apply(emptyDoc(), 'skeleton:human,body=1;part:Spine,name=Shirt,thick=130,fill=red,coat=clothes,outfit=School;part:Spine,name=Robe,thick=140,fill=blue,coat=clothes,outfit=Sleep');
  assert.deepEqual(r.issues, []);
  assert.equal(r.doc.nodes.find((n) => n.name === 'SpinePart').props.coat, 'base');
  const shown = (doc, opts) => frame(doc, null, opts).map((i) => i.name);
  assert.ok(shown(r.doc).includes('Shirt') && !shown(r.doc).includes('Robe'), 'the first outfit is worn');
  assert.ok(shown(apply(r.doc, 'wear:Sleep').doc).includes('Robe'));
  assert.match(apply(r.doc, 'wear:Sleap').issues[0].message, /did you mean Sleep/);
  assert.match(apply(emptyDoc(), 'wear:School').issues[0].message, /no outfit yet/);
  const again = apply(emptyDoc(), docToOps(apply(r.doc, 'wear:none').doc).join(';'), { post: true });
  assert.equal(again.doc.wearing, '', 'wear:none survives a rebuild');
  const text = fileText(r.doc, { title: 'T', version: 1, updated: 'now', urls: { board: 'B', edit: 'E', anim: (n) => n, machine: (n) => n, json: 'J' } });
  assert.match(text, /OUTFITS \(wear:NAME[^\n]*worn now: School\)/);
  assert.match(text, /- Sleep: Robe/);
  assert.match(text, /DRAW LAYERS/);
});

test('rig: a sheet without the 22 parts is kept as drawn, with a note', () => {
  const { img, fill } = canvas(200, 80);
  fill(10, 10, 60, 60, 0); fill(16, 16, 54, 54, 255);
  const r = autoRig(traceLineArt(img));
  assert.equal(r.ok, false);
  assert.match(r.notes[0], /Found 1 parts/);
  assert.deepEqual(apply(emptyDoc(), r.ops, { post: true }).issues, []);
});

test('rig: two-bone reach lands on the target with the elbow low', () => {
  const S = [0, 0], T = [30, -20];
  const { upper, lower } = reach(S, 20, 25, T);
  const rad = (d) => (d * Math.PI) / 180;
  const E = [20 * Math.cos(rad(upper)), 20 * Math.sin(rad(upper))];
  const H = [E[0] + 25 * Math.cos(rad(upper + lower)), E[1] + 25 * Math.sin(rad(upper + lower))];
  assert.ok(Math.hypot(H[0] - T[0], H[1] - T[1]) < 0.01);
  assert.ok(E[1] > -20 * 0.5, 'elbow below the straight line');
});

test('draw and import: prompt pages read only; POST /import needs the page and creates a project once', async () => {
  const t = makeApp();
  const prompt = await (await t.req('/draw.txt?style=pet&look=' + encodeURIComponent('mèo cam áo xanh'))).text();
  assert.match(prompt, /Character: mèo cam áo xanh\./);
  assert.equal(prompt, bodyPrompt('mèo cam áo xanh', 'pet'), 'the body sheet comes first');
  for (const role of ['NO clothes', 'bald', '21 parts', 'Flat colours', 'Row 5', STYLES.pet.rules]) assert.ok(prompt.includes(role), role);
  const second = await (await t.req('/draw.txt?sheet=clothes&style=pet')).text();
  assert.equal(second, clothesPrompt('', 'pet'));
  for (const role of ['10 parts', 'NO sleeves', 'ONE piece from the shoulder', 'left shoe', 'Row 4']) assert.ok(second.includes(role), role);
  assert.equal(await (await t.req('/draw.txt?sheet=dressed')).text(), sheetPrompt('', 'mascot'));
  assert.ok((await (await t.req('/draw.txt?style=nope')).text()).includes(STYLES.mascot.rules), 'unknown styles fall back');
  const drawn = await (await t.req('/draw?style=chibi')).text();
  for (const k of Object.keys(STYLES)) assert.ok(drawn.includes(`href="/draw?style=${k}"`), k);
  const page = await (await t.req('/draw?look=' + encodeURIComponent('<b>x</b>'))).text();
  assert.ok(page.includes('&lt;b&gt;x&lt;/b&gt;') && !page.includes('<b>x</b>'), 'look is escaped');
  assert.equal((await t.req('/import')).status, 200);
  for (const f of ['sheet-sample', 'sheet-body', 'sheet-clothes']) assert.equal((await t.req(`/img/${f}.png`)).headers.get('content-type'), 'image/png', f);
  for (const id of ['prompt-body', 'prompt-clothes']) assert.ok(drawn.includes(`id="${id}"`), id);
  for (const f of ['/js/import.js', '/js/core/trace.js', '/js/core/rig.js']) assert.equal((await t.req(f)).status, 200, f);

  const ops = DRAWN[0].ops;
  const send = (headers) => t.req('/import', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ ops }) });
  assert.equal((await send({ 'sec-fetch-site': 'cross-site' })).status, 403);
  const first = await send({ 'sec-fetch-site': 'same-origin', 'idempotency-key': 'k-import-1' });
  assert.equal(first.status, 201);
  const { url, project } = await first.json();
  const again = await (await send({ 'sec-fetch-site': 'same-origin', 'idempotency-key': 'k-import-1' })).json();
  assert.equal(again.url, url, 'same key, same project');
  const file = await (await t.req(`${project}/file.txt`)).text();
  assert.match(file, /- Torso \[group\]/);
  assert.match(file, /pts=\(\d+ points\)/, 'long outlines are summed up in the parts list');
  const bad = await t.req('/import', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ ops: 'add:blob,name=X' }) });
  assert.equal(bad.status, 422);
  const guide = await (await t.req('/llms.txt')).text();
  assert.ok(guide.includes(`${origin}/draw?style=`) && guide.includes(`${origin}/import`) && guide.includes('builds skeleton:human') && guide.includes('Reference'));
  // Every part the rig makes is named in the guide, with the bone it sits on.
  for (const part of RIG_PARTS.filter((p) => !p.startsWith('Mouth') && !/[LR]$/.test(p))) assert.ok(guide.includes(part), part);
});

test('SEC: only the player may be framed; rate limits ignore an address the client picks', async () => {
  const t = makeApp();
  const csp = async (path) => (await t.req(path)).headers.get('content-security-policy');
  const { id } = await createProject(t, 'add:rect,name=Box');
  assert.match(await csp(`/p/${id}/embed`), /frame-ancestors \*/);
  for (const path of ['/', `/p/${id}`, `/p/${id}/edit?ops=` + encodeURIComponent('set:Box,fill=red'), '/new?ops=add:rect']) assert.match(await csp(path), /frame-ancestors 'none'/, path);

  // Behind the proxy the client's own X-Real-IP or first X-Forwarded-For entry must not change the key.
  const app = createMotionApp({ origin });
  const statuses = [];
  for (let i = 0; i < 31; i++) {
    const html = await (await app.request(origin + '/new?ops=add:rect')).text();
    const token = /name="token" value="([^"]*)"/.exec(html)[1].replaceAll('&amp;', '&');
    const res = await app.request(origin + '/new', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin', 'x-real-ip': `9.9.9.${i}`, 'x-forwarded-for': `8.8.8.${i}, 203.0.113.7` }, body: new URLSearchParams({ ops: 'add:rect', token }).toString() });
    statuses.push(res.status);
  }
  assert.equal(statuses.filter((s) => s === 303).length, 30);
  assert.equal(statuses.at(-1), 429);
});
