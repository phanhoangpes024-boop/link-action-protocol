// LAP Motion: an animation tool for AI agents, as a LAP provider.
// GET pages only read and preview (INV-1); POST commits after recomputing against the current version (INV-3);
// agents never commit without the person's click or a grant the person created (INV-4).
import { createHash, timingSafeEqual } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { BRAND, LIMITS } from './core/vocab.js';
import { apply, emptyDoc, serializeStep } from './core/ops.js';
import { fileText } from './core/text.js';
import { ACTIONS, discovery, opsUrl } from './discovery.js';
import { animPng, boardPng, machinePng, machineText, parseScript, runMachine } from './images.js';
import { bundle, exportHtml } from './bundle.js';
import { drawPage, e, embedPage, homePage, importPage, messagePage, previewPage, projectPage, receiptPage } from './pages.js';
import { DRAWN, SAMPLES, SAMPLE_BY_PID } from './samples.js';
import { LOOK_MAX, bodyPrompt, clothesPrompt, sheetPrompt, styleOf } from './core/rig.js';
import { createStore, isId, newId } from './store.js';
import { createDrafts, DRAFT_PATH, DRAFTS_PER_SENDER } from './drafts.js';
import { parseChecks } from './measure.js';

const wantsJson = (c) => c.req.query('lap') === 'json' || /application\/vnd\.lap\+json/.test(c.req.header('accept') ?? '');
const JS = 'text/javascript; charset=utf-8';
const STATIC = {
  '/js/core/vocab.js': './core/vocab.js', '/js/core/values.js': './core/values.js', '/js/core/ops.js': './core/ops.js', '/js/core/doc.js': './core/doc.js', '/js/core/skeleton.js': './core/skeleton.js',
  '/js/core/runtime.js': './core/runtime.js', '/js/core/svg.js': './core/svg.js', '/js/core/trace.js': './core/trace.js', '/js/core/rig.js': './core/rig.js',
  '/js/player.js': '../public/js/player.js', '/js/page.js': '../public/js/page.js', '/js/import.js': '../public/js/import.js', '/css/motion.css': '../public/css/motion.css',
  '/img/sheet-sample.png': '../public/img/sheet-sample.png', '/img/sheet-body.png': '../public/img/sheet-body.png', '/img/sheet-clothes.png': '../public/img/sheet-clothes.png',
};
const TYPES = { css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', png: 'image/png' };
const FAVICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1f2430"/><circle cx="16" cy="17" r="9" fill="#2bb3a3"/><circle cx="12.5" cy="15.5" r="2.4" fill="#fff"/><circle cx="19.5" cy="15.5" r="2.4" fill="#fff"/><path d="M13 20.5q3 2.4 6 0" stroke="#1f2430" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';

/** Per-address limits on costly calls. */
function limiter() {
  const hits = new Map();
  return (key, max, windowMs) => {
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= max) { hits.set(key, list); return false; }
    list.push(now);
    hits.set(key, list);
    if (hits.size > 20000) hits.delete(hits.keys().next().value);
    return true;
  };
}

export function createMotionApp({ origin, dataDir = null, now = () => Date.now(), ipHeader = 'x-forwarded-for', hubSecret = '' } = {}) {
  const app = new Hono();
  const store = createStore({ dir: dataDir, now });
  const allow = limiter();
  // Animated previews run in worker threads: two at a time, one per sender (the hub may use both).
  const RENDER_SLOTS = 2;
  const rendering = new Map(); // sender -> clips in progress
  const createdByKey = new Map(); // idempotency for project.create: key -> receipt url
  const base = (c) => origin || new URL(c.req.url).origin;
  const surfaces = (c) => discovery(base(c), new Date(now()).toISOString());
  // SEC-7: rate limits key on the address the reverse proxy saw. Only the header the proxy overwrites can be trusted
  // (Caddy replaces X-Forwarded-For from untrusted clients; X-Real-IP passes through unless the proxy sets it), and
  // the entry the nearest proxy wrote is the last one, so a client cannot pick its own key.
  const ip = (c) => (ipHeader && c.req.header(ipHeader)?.split(',').pop().trim()) || c.env?.incoming?.socket?.remoteAddress || 'local';
  // The hosted LAP MCP calls from one address for everyone who uses it (every claude.ai user arrives from the same
  // servers). It proves itself with a shared secret and gets its own, larger quota instead of one person's.
  const sha = (v) => createHash('sha256').update(String(v)).digest();
  const fromHub = (c) => Boolean(hubSecret) && timingSafeEqual(sha(c.req.header('x-lap-hub') ?? ''), sha(hubSecret));
  const who = (c) => (fromHub(c) ? 'hub' : ip(c));
  const quota = (c, n) => (fromHub(c) ? n * 20 : n);

  // Samples are read-only projects with fixed ids.
  const startedAt = new Date(now()).toISOString();
  const samples = Object.fromEntries([...SAMPLES, ...DRAWN].map((s) => [s.pid, { id: s.pid, created: startedAt, updated: startedAt, version: 1, doc: s.doc, snapshots: { 1: s.doc }, history: [], receipts: {}, grants: [], sample: true }]));
  const project = (id) => samples[id] ?? (isId(id) ? store.get(id) : null);
  const drafts = createDrafts({ dir: dataDir, now, projectExists: project });

  app.use('*', async (c, next) => {
    await next();
    // same-origin, not no-referrer: with no-referrer Chrome sends Origin: null on our own form posts.
    c.header('Referrer-Policy', 'same-origin');
    c.header('X-Content-Type-Options', 'nosniff');
    // Only the player may be framed by other sites (<iframe src=/p/ID/embed>). Preview, Apply and grant pages may not,
    // so no other site can overlay them and steal the person's click (clickjacking).
    const framable = /^\/p\/[^/]+\/embed$/.test(c.req.path);
    c.header('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors ${framable ? '*' : "'none'"}`);
    if (!c.res.headers.get('Cache-Control')) c.header('Cache-Control', 'no-cache'); // SEC-10
    if (c.req.path.startsWith('/p/') || c.req.path.startsWith('/new') || c.req.path.startsWith(DRAFT_PATH)) c.header('X-Robots-Tag', 'noindex');
  });

  const page = (c, { html, status }) => c.html(html, status);
  const notFound = (c) => (wantsJson(c)
    ? c.json({ lap: '1.0', action: ACTIONS.edit, status: 'unavailable', summary: 'No project with this id.', issues: [{ code: 'unavailable', param: 'project', message: 'No project with this id. Ask the person for their project link.' }], risk: 'R1' }, 404)
    : page(c, messagePage({ title: 'Không có dự án này', text: 'Link dự án sai hoặc dự án đã bị xóa. Kiểm tra lại link, hoặc nhờ AI tạo dự án mới.', status: 404 })));

  /** POSTs from our own pages: the browser says same-origin (Sec-Fetch-Site) or sends our Origin. */
  const sameOrigin = (c) => {
    const site = c.req.header('sec-fetch-site');
    if (site) return site === 'same-origin';
    const o = c.req.header('origin');
    return Boolean(o) && o === base(c);
  };
  const bearer = (c) => /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '')?.[1] ?? null;
  async function body(c, maxBytes = 256_000) {
    const len = Number(c.req.header('content-length') ?? 0);
    if (len > maxBytes) return null; // agents may post up to LIMITS.post.chars of ops
    const type = c.req.header('content-type') ?? '';
    try {
      if (type.includes('application/json')) return await c.req.json();
      return Object.fromEntries(Object.entries(await c.req.parseBody()).map(([k, v]) => [k, String(v)]));
    } catch { return null; }
  }

  // Resolution JSON for agents (PROTOCOL 5.6): problems with corrected links, and pictures of the result.
  function resolution(c, { action, r, canonical, fixedUrl, imgBase, project: p, draft = false }) {
    const empty = !r.steps.length;
    const issues = r.issues.map((i) => ({ code: i.code, param: i.param ?? 'ops', ...(i.value !== undefined ? { value: i.value } : {}), message: i.message, ...(fixedUrl && i.fixable ? { suggestions: [{ label: 'Corrected link', url: fixedUrl }] } : {}) }));
    if (empty) issues.push({ code: 'missing_param', param: 'ops', message: `No steps. Write ops=STEP;STEP, see ${base(c)}/llms.txt` });
    const doc = r.doc;
    const q = draft ? '' : opsUrl('', r.steps.map(serializeStep).join(';'), { version: p?.version });
    const next = issues.length ? [] : [
      { label: 'Picture of the result (start pose)', url: `${imgBase}/board.png${q}` },
      { label: 'Animated preview with transition times', url: `${imgBase}/preview.json${q}` },
      ...doc.anims.slice(0, 8).map((a) => ({ label: `Frames of animation ${a.name}`, url: `${imgBase}/anim/${encodeURIComponent(a.name)}.png${q}` })),
      ...doc.machines.slice(0, 2).map((m) => ({ label: `Run state machine ${m.name} (add &do=TIME:input=value|... to script inputs)`, url: `${imgBase}/machine/${encodeURIComponent(m.name)}.txt${q}` })),
    ];
    return {
      lap: '1.0', action,
      status: issues.length ? (empty ? 'needs_input' : 'invalid') : 'ready',
      summary: issues.length ? `${issues.length} problem(s); nothing can be applied until they are fixed.` : `${r.steps.length} step(s) ready. ${doc.nodes.length} parts, ${doc.anims.length} animations, ${doc.machines.length} state machines${p ? ` (project version ${p.version})` : ''}. The person clicks ${action === ACTIONS.create ? 'Create' : 'Apply'} on the page.`,
      issues, risk: 'R1',
      commit: { via: 'page', consent: 'interactive' },
      canonical_url: canonical,
      understood: {
        ...(draft ? { step_count: r.steps.length } : { steps: r.steps.map(serializeStep), changes: r.changes, notes: r.notes }),
        board: doc.board, counts: { parts: doc.nodes.length, animations: doc.anims.length, machines: doc.machines.length },
      },
      ...(next.length ? { next } : {}),
    };
  }

  // Discovery -----------------------------------------------------------------------------------------------------
  app.get('/', (c) => c.html(homePage({ guide: surfaces(c).guide, base: base(c) })));
  app.get('/llms.txt', (c) => c.text(surfaces(c).guide));
  app.get('/examples.txt', (c) => c.text(surfaces(c).examples));
  app.get('/.well-known/lap.json', (c) => c.json(surfaces(c).manifest));
  app.get('/robots.txt', (c) => c.text('User-agent: *\nAllow: /\nDisallow: /p/\nDisallow: /new\n'));
  app.get('/favicon.svg', (c) => c.body(FAVICON, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' }));
  for (const [route, path] of Object.entries(STATIC)) {
    const buf = readFileSync(new URL(path, import.meta.url));
    const etag = '"' + createHash('sha1').update(buf).digest('base64url').slice(0, 16) + '"';
    const type = TYPES[route.split('.').pop()];
    app.get(route, (c) => {
      const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag };
      return c.req.header('if-none-match') === etag ? c.body(null, 304, headers) : c.body(buf, 200, headers);
    });
  }

  // The runtime as one file for other websites: <script type="module" src=".../js/lap-motion.js"> then <lap-motion src>.
  app.get('/js/lap-motion.js', (c) => {
    const code = bundle();
    const etag = '"' + createHash('sha1').update(code).digest('base64url').slice(0, 16) + '"';
    const headers = { 'Content-Type': JS, 'Cache-Control': 'no-cache', ETag: etag, 'Access-Control-Allow-Origin': '*' };
    return c.req.header('if-none-match') === etag ? c.body(null, 304, headers) : c.body(code, 200, headers);
  });

  // Pictures and runs, for a stored doc or for a doc a link would make --------------------------------------------
  const pngOut = (c, buf) => (buf ? c.body(buf, 200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' }) : c.text('No such animation or state machine.', 404));
  function pictures(prefix, docOf) {
    // INV-1: script inputs act only on a simulation. The project and its history stay read-only.
    app.get(`${prefix}/preview.json`, async (c) => {
      const sender = who(c);
      const busy = [...rendering.values()].reduce((a, b) => a + b, 0);
      if (busy >= RENDER_SLOTS || (rendering.get(sender) ?? 0) >= (sender === 'hub' ? RENDER_SLOTS : 1)) return c.json({ error: 'Preview busy. Try again shortly.' }, 429);
      if (!allow(`clip|${sender}`, quota(c, 10), 60_000)) return c.json({ error: 'Too many previews; wait a minute.' }, 429);
      if ((prefix === '/new' || prefix.endsWith('/edit')) && !c.req.query('ops')?.trim()) return c.json({ error: 'Supply a link with ops to preview.' }, 422);
      const doc = docOf(c);
      if (!doc) return c.json({ error: 'Project unavailable or invalid steps. Check the original link with lap_check.' }, 404);
      const duration = Number(c.req.query('duration') ?? 4);
      if (!Number.isInteger(duration) || duration < 3 || duration > 5) return c.json({ error: 'duration must be 3, 4 or 5 seconds.' }, 422);
      const machine = c.req.query('machine') ?? doc.machines[0]?.name ?? null;
      const animation = machine ? null : doc.anims[0]?.name ?? null;
      if (machine !== null && !doc.machines.some(m => m.name === machine)) return c.json({ error: 'Unknown machine.', machines: doc.machines.map(m => m.name) }, 422);
      const script = c.req.query('do') ?? '';
      if (!machine && script) return c.json({ error: 'A script needs a state machine.' }, 422);
      const { events, issues } = machine ? parseScript(doc, machine, script) : { events: [], issues: [] };
      if (events.some(e => e.t >= duration)) issues.push('Place each input before the clip ends.');
      if (issues.length) return c.json({ error: issues.join('\n') }, 422);
      const metricsOnly = c.req.query('metrics_only') === '1';
      let checks;
      try { checks = parseChecks(doc, c.req.query('checks')); }
      catch (err) { return c.json({ error: err.message }, 422); }
      rendering.set(sender, (rendering.get(sender) ?? 0) + 1);
      let worker, timeout;
      try {
        worker = new Worker(new URL('./preview-worker.js', import.meta.url), { workerData: { doc, machine, animation, duration, events, checks, metricsOnly }, execArgv: [] });
        const result = await new Promise((resolve, reject) => {
          timeout = setTimeout(() => reject(new Error('Preview took too long.')), 15000);
          worker.once('message', resolve);
          worker.once('error', reject);
          worker.once('exit', () => reject(new Error('Preview renderer stopped.')));
        });
        return c.json(result, result.error ? 422 : 200);
      } catch {
        return c.json({ error: 'Could not render this clip. Try a shorter duration.' }, 503);
      } finally {
        clearTimeout(timeout);
        try { await worker?.terminate(); } finally {
          const left = (rendering.get(sender) ?? 1) - 1;
          if (left > 0) rendering.set(sender, left); else rendering.delete(sender);
        }
      }
    });
    app.get(`${prefix}/board.png`, (c) => {
      if (!allow(`png|${who(c)}`, quota(c, 240), 60_000)) return c.text('Too many pictures; wait a minute.', 429);
      const d = docOf(c);
      if (!d) return c.text('Not found or the link has problems; open it with &lap=json.', 404);
      // ?coats=base shows the bare body (grey), base,skin adds skin; ?wear=NAME or none picks the outfit.
      const coats = String(c.req.query('coats') ?? '').split(',').filter((x) => ['base', 'skin', 'clothes'].includes(x));
      const wear = c.req.query('wear');
      return pngOut(c, boardPng(d, { width: Number(c.req.query('width') ?? 640), bones: c.req.query('bones') === '1' ? true : 'bare', coats: coats.length ? coats : null, wear: wear === undefined ? undefined : wear === 'none' ? '' : wear }));
    });
    app.get(`${prefix}/anim/:file`, (c) => {
      if (!allow(`png|${who(c)}`, quota(c, 240), 60_000)) return c.text('Too many pictures; wait a minute.', 429);
      const d = docOf(c);
      const name = decodeURIComponent(c.req.param('file')).replace(/\.png$/, '');
      if (!d) return c.text('Not found or the link has problems; open it with &lap=json.', 404);
      return pngOut(c, animPng(d, name, { frames: Number(c.req.query('frames') ?? 8) }));
    });
    app.get(`${prefix}/machine/:file`, (c) => {
      if (!allow(`png|${who(c)}`, quota(c, 240), 60_000)) return c.text('Too many pictures; wait a minute.', 429);
      const d = docOf(c);
      const file = decodeURIComponent(c.req.param('file'));
      const m = /^(.+)\.(png|txt)$/.exec(file);
      if (!d || !m) return c.text('Not found. Use /machine/NAME.png or /machine/NAME.txt', 404);
      if (!d.machines.some((x) => x.name === m[1])) return c.text(`No state machine ${m[1]}. Machines: ${d.machines.map((x) => x.name).join(', ') || 'none'}`, 404);
      const run = runMachine(d, m[1], c.req.query('do'), c.req.query('at'));
      if (m[2] === 'txt') {
        const u = new URL(c.req.url);
        u.pathname = u.pathname.replace(/\.txt$/, '.png');
        return c.text(machineText(d, m[1], run, (origin ? origin + u.pathname + u.search : u.href)));
      }
      return pngOut(c, machinePng(d, m[1], run));
    });
  }
  // INV-5: keep a readable partial preview, but never offer to save truncated ops.
  function resolveOps(c, doc, version) {
    const ops = c.req.query('ops') ?? '';
    const r = apply(doc, ops);
    const expected = c.req.query('steps');
    const length = c.req.query('ops_length');
    const seen = c.req.query('version');
    const matches = (raw, n) => raw === undefined || (/^[1-9]\d*$/.test(raw) && Number(raw) === n);
    if (!matches(expected, r.steps.length) || !matches(length, ops.length)) {
      const count = expected && /^[1-9]\d*$/.test(expected) && Number(expected) !== r.steps.length
        ? `Chỉ nhận được ${r.steps.length}/${expected} bước.` : 'Nội dung link không khớp với độ dài dự kiến.';
      r.issues.unshift({ code: 'invalid_param', param: 'ops', message: `${count} Hãy xin lại link đầy đủ trước khi lưu.` });
      r.fixed = null;
    } else if (version !== undefined && !matches(seen, version)) {
      r.issues.unshift({ code: 'changed', param: 'version', message: `Bản sửa dành cho phiên bản ${/^[1-9]\d*$/.test(seen) ? seen : 'khác'}, dự án đang ở phiên bản ${version}. Nhờ AI đọc lại dự án và gửi link mới.` });
      r.fixed = null;
    }
    return r;
  }
  const previewDoc = (c, from, version) => {
    const r = resolveOps(c, from, version);
    return r.issues.length ? null : r.doc;
  };
  pictures('/p/:id', (c) => project(c.req.param('id'))?.doc ?? null);
  pictures('/p/:id/edit', (c) => { const p = project(c.req.param('id')); return p ? previewDoc(c, p.doc, p.version) : null; });
  pictures('/new', (c) => previewDoc(c, emptyDoc()));

  const draftUrl = (c, id) => base(c) + DRAFT_PATH + '/' + id;
  // Drafts never change, so a draft is built once and reused by its page, its JSON and its pictures.
  const built = new Map();
  const draftDoc = (draft) => {
    if (!draft.id) return apply(emptyDoc(), draft.ops, { post: true });
    let r = built.get(draft.id);
    if (!r) {
      r = apply(emptyDoc(), draft.ops, { post: true });
      built.set(draft.id, r);
      if (built.size > 64) built.delete(built.keys().next().value);
    }
    return r;
  };
  function missingDraft(c) {
    const message = 'Bản nháp đã hết hạn hoặc link không đúng. Nhờ AI gửi lại bản nháp.';
    return wantsJson(c) ? c.json({ lap: '1.0', action: ACTIONS.create, status: 'unavailable', risk: 'R1',
      summary: message, issues: [{ code: 'unavailable', message }] }, 404)
      : page(c, messagePage({ title: 'Không tìm thấy bản nháp', text: message, status: 404 }));
  }
  const draftBodyLimit = LIMITS.post.chars * 6 + 1024; // JSON can encode a UTF-16 code unit as six ASCII bytes.
  app.post(DRAFT_PATH, bodyLimit({ maxSize: draftBodyLimit, onError: c => c.json({ error: 'Draft body too large.' }, 413) }), async (c) => {
    if (!allow(`draft|${who(c)}`, quota(c, 15), 3_600_000)) return c.json({ error: 'Too many drafts. Try again later.' }, 429);
    if (!c.req.header('content-type')?.includes('application/json')) return c.json({ error: 'Send a JSON body with ops.' }, 415);
    const f = await body(c, draftBodyLimit);
    if (typeof f?.ops !== 'string' || f.ops.length > LIMITS.post.chars) return c.json({ error: `Provide ops up to ${LIMITS.post.chars} characters.` }, 422);
    const r = draftDoc(f);
    if (!r.steps.length || r.issues.length) return c.json({ error: 'Invalid draft steps.', issues: r.issues.slice(0, 20) }, 422);
    const draft = drafts.add(f.ops, { who: who(c), limit: fromHub(c) ? DRAFTS_PER_SENDER * 20 : DRAFTS_PER_SENDER });
    if (draft.error) return c.json({ error: draft.error === 'sender' ? `You already have ${DRAFTS_PER_SENDER} live drafts; create or wait for one to expire.` : 'Draft storage is full. Try again later.' }, 429);
    return c.json({ url: draftUrl(c, draft.id), expires_at: new Date(draft.until).toISOString(), steps: r.steps.length }, 201,
      { Location: draftUrl(c, draft.id), 'Cache-Control': 'no-store' });
  });
  app.get(DRAFT_PATH + '/:id', c => {
    const draft = drafts.get(c.req.param('id'));
    if (!draft) return missingDraft(c);
    const saved = store.get(draft.id);
    if (saved?.idem?.[draft.id]) return c.redirect(`/p/${saved.id}`, 302);
    const url = draftUrl(c, draft.id);
    const r = draftDoc(draft);
    if (wantsJson(c)) return c.json(resolution(c, { action: ACTIONS.create, r, canonical: url, imgBase: url, draft: true }));
    return c.html(previewPage({ mode: 'new', r, before: null, after: r.doc, opsText: '', draft: true,
      form: { action: DRAFT_PATH + '/' + draft.id, token: store.token('draft:' + draft.id, 0, draft.ops), idem: draft.id,
        label: 'Tạo dự án', hint: 'Dự án sẽ có link riêng để dùng sau khi bản nháp hết hạn.' } }));
  });
  app.post(DRAFT_PATH + '/:id', async c => {
    const draft = drafts.get(c.req.param('id'));
    if (!draft) return missingDraft(c);
    const f = await body(c);
    // INV-3 / INV-4: recompute from immutable ops after receiving the person’s same-origin POST.
    if (!sameOrigin(c) || !store.checkToken(f?.token, 'draft:' + draft.id, 0, draft.ops)) {
      return page(c, messagePage({ title: 'Chưa thể lưu bản nháp', text: 'Mở lại link xem trước rồi bấm Tạo dự án.', status: 403 }));
    }
    const saved = store.get(draft.id);
    if (saved?.idem?.[draft.id]) return c.redirect(`/p/${saved.id}/r/${saved.idem[draft.id]}`, 303);
    if (!allow(`create|${ip(c)}`, 30, 3_600_000)) return page(c, messagePage({ title: 'Tạo quá nhiều dự án', text: 'Đợi một lát rồi thử lại.', status: 429 }));
    const r = draftDoc(draft);
    if (!r.steps.length || r.issues.length) return page(c, messagePage({ title: 'Bản nháp có lỗi', text: 'Nhờ AI kiểm tra và gửi lại bản nháp.', status: 422 }));
    const { project: p, receipt } = store.create(r.doc, { projectId: draft.id, ops: draft.ops, changes: r.changes, idem: draft.id });
    return c.redirect(`/p/${p.id}/r/${receipt.id}`, 303);
  });
  pictures(DRAFT_PATH + '/:id', c => {
    const draft = drafts.get(c.req.param('id'));
    if (!draft) return null;
    const r = draftDoc(draft);
    return r.issues.length ? null : r.doc;
  });

  // project.create ------------------------------------------------------------------------------------------------
  app.get('/new', (c) => {
    const ops = c.req.query('ops') ?? '';
    const r = resolveOps(c, emptyDoc());
    const fixedUrl = r.fixed ? base(c) + opsUrl('/new', r.fixed) : null;
    if (wantsJson(c)) return c.json(resolution(c, { action: ACTIONS.create, r, canonical: base(c) + opsUrl('/new', ops, { steps: c.req.query('steps'), ops_length: c.req.query('ops_length') }), fixedUrl, imgBase: base(c) + '/new' }));
    if (!ops.trim() && !r.issues.length) return page(c, messagePage({ title: 'Link chưa có bước nào', text: 'Link tạo dự án cần ops=... Nhờ AI đọc /llms.txt rồi viết lại link.', status: 200 }));
    return c.html(previewPage({
      mode: 'new', r, before: null, after: r.doc, opsText: ops, fixedUrl,
      form: { action: '/new', token: store.token('new', 0, ops), idem: newId(), label: 'Tạo dự án', hint: 'Bạn sẽ nhận một link riêng cho dự án này.' },
    }));
  });
  app.post('/new', async (c) => {
    if (!sameOrigin(c)) return page(c, messagePage({ title: 'Không tạo được', text: 'Chỉ tạo dự án từ trang xem trước của LAP Motion.', status: 403 }));
    const f = await body(c);
    if (!f || !store.checkToken(f.token, 'new', 0, f.ops ?? '')) return page(c, messagePage({ title: 'Trang xem trước đã cũ', text: 'Mở lại link của AI rồi bấm Tạo dự án.', status: 403 }));
    if (f.idem && createdByKey.has(f.idem)) return c.redirect(createdByKey.get(f.idem), 303);
    if (!allow(`create|${ip(c)}`, 30, 3_600_000)) return page(c, messagePage({ title: 'Tạo quá nhiều dự án', text: 'Đợi một lát rồi thử lại.', status: 429 }));
    const r = apply(emptyDoc(), f.ops); // INV-3: recompute at commit
    if (r.issues.length || !r.steps.length) return page(c, messagePage({ title: 'Link còn lỗi', text: 'Mở lại link để xem các chỗ cần sửa.', status: 422 }));
    const { project: p, receipt } = store.create(r.doc, { ops: f.ops, changes: r.changes, idem: f.idem });
    const to = `/p/${p.id}/r/${receipt.id}`;
    if (f.idem) createdByKey.set(f.idem, to);
    if (createdByKey.size > 5000) createdByKey.delete(createdByKey.keys().next().value);
    return c.redirect(to, 303);
  });

  // Characters from a drawing: the prompt for an image model, then the page where the person drops the picture.
  // Tracing and rigging run in the person's browser (core/trace.js, core/rig.js); the server only sees the ops.
  const lookOf = (c) => String(c.req.query('look') ?? '').slice(0, LOOK_MAX);
  const styleOfQ = (c) => styleOf(c.req.query('style'));
  // Two sheets: the bare body, then clothes (one sheet per outfit). sheet=dressed is the older single sheet.
  const PROMPTS = { body: bodyPrompt, clothes: clothesPrompt, dressed: sheetPrompt };
  app.get('/draw', (c) => c.html(drawPage({ look: lookOf(c), style: styleOfQ(c), prompts: { body: bodyPrompt(lookOf(c), styleOfQ(c)), clothes: clothesPrompt(lookOf(c), styleOfQ(c)) } })));
  app.get('/draw.txt', (c) => c.text((PROMPTS[c.req.query('sheet')] ?? bodyPrompt)(lookOf(c), styleOfQ(c))));
  app.get('/import', (c) => c.html(importPage()));
  app.post('/import', async (c) => {
    if (!sameOrigin(c)) return c.json({ error: 'forbidden', message: 'Only the import page of LAP Motion creates projects from a picture.' }, 403);
    const f = await body(c);
    if (!f || typeof f.ops !== 'string') return c.json({ error: 'bad_request', message: 'Send JSON with ops.' }, 400);
    const idem = c.req.header('idempotency-key') ?? f.idem;
    if (idem && createdByKey.has(idem)) return c.json({ url: createdByKey.get(idem) }, 200);
    if (!allow(`create|${ip(c)}`, 30, 3_600_000)) return c.json({ error: 'rate_limited', message: 'Too many projects; wait a while.' }, 429);
    const r = apply(emptyDoc(), f.ops, { post: true }); // INV-3: the server checks the ops itself
    if (r.issues.length || !r.steps.length) return c.json({ error: 'invalid', message: r.issues[0]?.message ?? 'No steps.' }, 422);
    const { project: p, receipt } = store.create(r.doc, { ops: f.ops, changes: [`Nhân vật từ ảnh: ${r.doc.nodes.length} phần, ${r.doc.anims.length} hoạt ảnh`], idem });
    const to = `/p/${p.id}/r/${receipt.id}`;
    if (idem) createdByKey.set(idem, to);
    if (createdByKey.size > 5000) createdByKey.delete(createdByKey.keys().next().value);
    return c.json({ url: to, project: `/p/${p.id}` }, 201);
  });

  // Projects ------------------------------------------------------------------------------------------------------
  // INV-7: the project view links to the same receipt as the default POST redirect.
  const afterReview = (c, f, receiptPath) => f.return_to === 'project'
    ? c.redirect(receiptPath.replace(/\/r\//, '?receipt='), 303) : c.redirect(receiptPath, 303);
  app.get('/p/:id', (c) => {
    const p = project(c.req.param('id'));
    if (!p) return notFound(c);
    const flash = { revoked: 'Đã thu hồi mọi khóa của agent.', undone: 'Đã hoàn tác.' }[c.req.query('m')] ?? '';
    const saved = p.receipts[c.req.query('receipt')];
    return c.html(projectPage({ p, base: base(c), sample: Boolean(p.sample), grants: p.sample ? [] : store.activeGrants(p), flash,
      saved: saved?.version === p.version ? saved : null }));
  });
  app.get('/p/:id/file.txt', (c) => {
    const p = project(c.req.param('id'));
    if (!p) return c.text('No project with this id.', 404);
    const u = `${base(c)}/p/${p.id}`;
    return c.text(fileText(p.doc, {
      title: `${BRAND} project ${p.id}${p.sample ? ' (sample: editing makes a copy)' : ''}`, version: p.version, updated: p.updated,
      urls: { board: `${u}/board.png`, edit: `${u}/edit`, anim: (n) => `${u}/anim/${encodeURIComponent(n)}.png`, machine: (n) => `${u}/machine/${encodeURIComponent(n)}.png?do=0.5:INPUT=VALUE (or .txt)`, json: `${u}/project.json` },
    }));
  });
  app.get('/p/:id/project.json', (c) => {
    const p = project(c.req.param('id'));
    if (!p) return c.json({ error: 'not found' }, 404);
    c.header('Access-Control-Allow-Origin', '*'); // the id is the key; <lap-motion> on other sites reads this
    return c.json({ id: p.id, version: p.version, updated: p.updated, doc: p.doc });
  });
  app.get('/p/:id/export.html', (c) => {
    const p = project(c.req.param('id'));
    if (!p) return notFound(c);
    const file = (p.doc.board.name.normalize('NFD').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'animation') + '.html';
    return c.body(exportHtml(p.doc), 200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': `attachment; filename="${file}"`, 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:" });
  });
  app.get('/p/:id/embed', (c) => {
    const p = project(c.req.param('id'));
    if (!p) return notFound(c);
    return c.html(embedPage({ doc: p.doc, transparent: c.req.query('bg') === '0' }));
  });

  // project.edit --------------------------------------------------------------------------------------------------
  app.get('/p/:id/edit', (c) => {
    const p = project(c.req.param('id'));
    if (!p) return notFound(c);
    const ops = c.req.query('ops') ?? '';
    const r = resolveOps(c, p.doc, p.version);
    const path = `/p/${p.id}/edit`;
    const fixedUrl = r.fixed ? base(c) + opsUrl(path, r.fixed, { version: p.version }) : null;
    const canonical = base(c) + opsUrl(path, ops, { steps: c.req.query('steps'), ops_length: c.req.query('ops_length'), version: c.req.query('version') ?? p.version });
    if (wantsJson(c)) return c.json(resolution(c, { action: ACTIONS.edit, r, canonical, fixedUrl, imgBase: base(c) + path, project: p }));
    if (!ops.trim() && !r.issues.length) return c.redirect(`/p/${p.id}`, 302);
    const form = p.sample
      ? { action: `/p/${p.id}/fork`, token: store.token(`fork:${p.id}`, p.version, ops), idem: newId(), label: 'Lưu thành bản sao', hint: 'Bản sao có link dự án riêng.' }
      : { action: `/p/${p.id}/apply`, token: store.token(p.id, p.version, ops), idem: newId(), version: p.version, label: 'Áp dụng', hint: 'Tạo phiên bản mới; hoàn tác được ở biên nhận.' };
    return c.html(previewPage({ mode: 'edit', project: p, r, before: p.doc, after: r.doc, opsText: ops, form, fixedUrl, sample: Boolean(p.sample), base: base(c), canonical }));
  });

  const receiptJson = (c, p, r) => ({
    id: r.id, status: r.status, kind: r.kind, project: p.id, version: r.version, prev_version: r.prev_version, at: r.at, by: r.by,
    changes: r.changes, receipt_url: `${base(c)}/p/${p.id}/r/${r.id}`, project_url: `${base(c)}/p/${p.id}`, file_url: `${base(c)}/p/${p.id}/file.txt`,
    ...(r.kind !== 'create' && r.status === 'committed' ? { undo_url: `${base(c)}/p/${p.id}/r/${r.id}/undo`, undo_method: 'POST' } : {}),
  });

  /**
   * An agent commits with a grant key the owner made on the project page. Posts may be far larger than a link.
   * (PROTOCOL 6.2 in spirit: a local bearer key, not a signed request.)
   */
  async function agentApply(c, p, key, f) {
    const g = store.findGrant(p, key);
    if (!g) return c.json({ error: 'no_grant', message: 'This key is not valid for this project, expired, used up or revoked. Hand the person the edit link instead.' }, 403);
    if (!allow(`apply|${p.id}`, 600, 3_600_000)) return c.json({ error: 'rate_limited' }, 429);
    const idem = c.req.header('idempotency-key') ?? f.idem;
    if (idem && p.idem[idem]) return c.json(receiptJson(c, p, p.receipts[p.idem[idem]]), 200);
    if (f.version !== undefined && f.version !== null && f.version !== '' && Number(f.version) !== p.version) {
      return c.json({ error: 'changed', message: `The project is at version ${p.version}, not ${f.version}. Read ${base(c)}/p/${p.id}/file.txt and send again.`, version: p.version }, 409);
    }
    const r = apply(p.doc, f.ops, { post: true });
    if (r.issues.length || !r.steps.length) return c.json({ error: 'invalid', issues: r.issues.map((i) => ({ code: i.code, message: i.message })), fixed_ops: r.fixed }, 422);
    const rec = store.commit(p, r.doc, { by: 'agent', ops: f.ops, changes: r.changes, idem });
    store.useGrant(p, g);
    return c.json({ ...receiptJson(c, p, rec), grant_left: g.left, notes: r.notes }, 201);
  }

  // POST on the edit link itself, with a key, commits it: the link is the preview (GET) and the command (POST).
  app.post('/p/:id/edit', async (c) => {
    const p = project(c.req.param('id'));
    if (!p) return notFound(c);
    const key = bearer(c);
    if (!key) return c.json({ error: 'no_grant', message: 'POST on an edit link needs Authorization: Bearer KEY. People use the Apply button on the page.' }, 401);
    if (p.sample) return c.json({ error: 'sample_read_only', message: 'Samples cannot change; the person can make a copy from the edit page.' }, 403);
    const f = (await body(c)) ?? {};
    if (!f.ops && (c.req.query('steps') !== undefined || c.req.query('ops_length') !== undefined)) {
      const review = resolveOps(c, p.doc, p.version);
      if (review.issues.length) return c.json({ error: 'invalid', issues: review.issues.map(i => ({ code: i.code, message: i.message })) }, 422);
    }
    const ops = typeof f.ops === 'string' && f.ops ? f.ops : c.req.query('ops') ?? '';
    return agentApply(c, p, key, { ...f, ops, version: f.version ?? c.req.query('version') });
  });

  app.post('/p/:id/apply', async (c) => {
    const p = project(c.req.param('id'));
    if (!p) return notFound(c);
    const key = bearer(c);
    if (p.sample) return key ? c.json({ error: 'sample_read_only', message: 'Samples cannot change; the person can make a copy from the edit page.' }, 403) : page(c, messagePage({ title: 'Dự án mẫu', text: 'Dự án mẫu không sửa được. Mở lại link sửa để tạo bản sao.', status: 403 }));
    const f = await body(c);
    if (!f || typeof f.ops !== 'string') return key ? c.json({ error: 'bad_request', message: 'Send {"ops": "STEP;STEP", "version": N} as JSON.' }, 400) : page(c, messagePage({ title: 'Thiếu nội dung', text: 'Mở lại link của AI rồi bấm Áp dụng.', status: 400 }));
    if (key) return agentApply(c, p, key, f);
    if (!sameOrigin(c)) return page(c, messagePage({ title: 'Không áp dụng được', text: 'Chỉ áp dụng từ trang xem trước của LAP Motion, hoặc với khóa bạn cấp cho agent.', status: 403 }));
    if (f.idem && p.idem[f.idem]) return afterReview(c, f, `/p/${p.id}/r/${p.idem[f.idem]}`);
    const seen = Number(f.version);
    if (seen !== p.version) {
      // INV-3: the project changed since the preview; show the same link against the new version.
      return page(c, { html: messagePage({ title: 'Dự án vừa đổi', text: `Dự án đã sang phiên bản ${p.version} sau khi bạn mở trang xem trước. Mở lại link để xem kết quả trên phiên bản mới.` }).html.replace('<p><a class="btn" href="/">Về trang chủ</a></p>', `<p><a class="btn primary" href="${e(opsUrl(`/p/${p.id}/edit`, f.ops))}">Xem lại trên phiên bản mới</a></p>`), status: 409 });
    }
    if (!store.checkToken(f.token, p.id, p.version, f.ops)) return page(c, messagePage({ title: 'Trang xem trước đã cũ', text: 'Mở lại link của AI rồi bấm Áp dụng.', status: 403 }));
    const r = apply(p.doc, f.ops);
    if (r.issues.length || !r.steps.length) return page(c, messagePage({ title: 'Link còn lỗi', text: 'Mở lại link để xem các chỗ cần sửa.', status: 422 }));
    const rec = store.commit(p, r.doc, { by: 'page', ops: f.ops, changes: r.changes, idem: f.idem });
    return afterReview(c, f, `/p/${p.id}/r/${rec.id}`);
  });

  app.post('/p/:id/fork', async (c) => {
    const p = project(c.req.param('id'));
    if (!p?.sample) return notFound(c);
    if (!sameOrigin(c)) return page(c, messagePage({ title: 'Không tạo được', text: 'Chỉ tạo bản sao từ trang xem trước.', status: 403 }));
    const f = await body(c);
    if (!f || !store.checkToken(f.token, `fork:${p.id}`, p.version, f.ops ?? '')) return page(c, messagePage({ title: 'Trang xem trước đã cũ', text: 'Mở lại link của AI.', status: 403 }));
    if (f.idem && createdByKey.has(f.idem)) return afterReview(c, f, createdByKey.get(f.idem));
    if (!allow(`create|${ip(c)}`, 30, 3_600_000)) return page(c, messagePage({ title: 'Tạo quá nhiều dự án', text: 'Đợi một lát rồi thử lại.', status: 429 }));
    const r = apply(p.doc, f.ops);
    if (r.issues.length || !r.steps.length) return page(c, messagePage({ title: 'Link còn lỗi', text: 'Mở lại link để xem các chỗ cần sửa.', status: 422 }));
    const { project: np, receipt } = store.create(r.doc, { ops: f.ops, changes: [`Bản sao của mẫu ${p.doc.board.name}`, ...r.changes], idem: f.idem });
    const to = `/p/${np.id}/r/${receipt.id}`;
    if (f.idem) createdByKey.set(f.idem, to);
    return afterReview(c, f, to);
  });

  // Receipts and undo ---------------------------------------------------------------------------------------------
  app.get('/p/:id/r/:rid', (c) => {
    const p = project(c.req.param('id'));
    const r = p?.receipts[c.req.param('rid')];
    if (!p || !r) return wantsJson(c) ? c.json({ error: 'not found' }, 404) : page(c, messagePage({ title: 'Không có biên nhận này', text: 'Kiểm tra lại link.', status: 404 }));
    if (wantsJson(c)) return c.json(receiptJson(c, p, r));
    return c.html(receiptPage({ p, r, sample: Boolean(p.sample) }));
  });
  app.post('/p/:id/r/:rid/undo', (c) => {
    const p = project(c.req.param('id'));
    if (!p || p.sample) return notFound(c);
    const key = bearer(c);
    if (key ? !store.findGrant(p, key) : !sameOrigin(c)) return key ? c.json({ error: 'no_grant' }, 403) : page(c, messagePage({ title: 'Không hoàn tác được', text: 'Chỉ hoàn tác từ trang của dự án.', status: 403 }));
    const out = store.undo(p, c.req.param('rid'), key ? 'agent' : 'page');
    if (out.error) {
      const msg = { unknown: 'Không có biên nhận này.', already: 'Thay đổi này đã được hoàn tác.', create: 'Không hoàn tác việc tạo dự án.', newer: 'Đã có thay đổi mới hơn; hoàn tác các thay đổi sau trước.', gone: 'Phiên bản cũ đã quá xa, không còn lưu.' }[out.error];
      return key ? c.json({ error: out.error, message: msg }, 409) : page(c, messagePage({ title: 'Không hoàn tác được', text: msg, status: 409 }));
    }
    return key ? c.json(receiptJson(c, p, out.undo), 201) : c.redirect(`/p/${p.id}/r/${out.undo.id}`, 303);
  });

  // Grants: created and revoked only from the project page (a person's click), never by an agent ------------------
  app.post('/p/:id/grant', async (c) => {
    const p = project(c.req.param('id'));
    if (!p || p.sample) return notFound(c);
    if (!sameOrigin(c)) return page(c, messagePage({ title: 'Không cấp được', text: 'Chỉ cấp khóa từ trang của dự án.', status: 403 }));
    const f = (await body(c)) ?? {};
    const minutes = [15, 60, 240, 1440].includes(Number(f.minutes)) ? Number(f.minutes) : 60;
    const applies = [10, 30, 100].includes(Number(f.applies)) ? Number(f.applies) : 30;
    const { key } = store.grant(p, { minutes, applies });
    return c.html(projectPage({ p, base: base(c), sample: false, grantKey: key, grants: store.activeGrants(p), flash: `Đã tạo khóa: ${minutes} phút, ${applies} lần.` }));
  });
  app.post('/p/:id/grant/revoke', (c) => {
    const p = project(c.req.param('id'));
    if (!p || p.sample) return notFound(c);
    if (!sameOrigin(c)) return page(c, messagePage({ title: 'Không thu hồi được', text: 'Thu hồi từ trang của dự án.', status: 403 }));
    store.revoke(p);
    return c.redirect(`/p/${p.id}?m=revoked`, 303);
  });

  app.notFound((c) => page(c, messagePage({ title: 'Không có trang này', text: 'Kiểm tra lại đường link.', status: 404 })));
  app.onError((err, c) => {
    console.error(err);
    return page(c, messagePage({ title: 'Có lỗi', text: 'Máy chủ gặp lỗi khi xử lý. Thử lại sau.', status: 500 }));
  });
  return app;
}

export { LIMITS };
