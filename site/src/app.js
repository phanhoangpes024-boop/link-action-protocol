import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import { ROOT, PUBLIC_DIR } from './config.js';
import { slugFor, STATUS_TEXT } from './db.js';
import { CATEGORIES, CATEGORY, SITE, hubManifest, hubLlmsTxt } from './catalog.js';
import { LANGS, LANG_COOKIE, detectLang, t, actionName } from './i18n.js';
import { checkSite, LEVELS } from './checker.js';
import { refreshIcon } from './favicon.js';
import { DEMO } from './demos.js';
import { createCaptcha } from './captcha.js';
import { createAdminAuth } from './admin.js';
import { RateLimiter, log } from './util.js';
import { protocolPage, CHAPTER_PATHS } from './protocol-docs.js';
import { homePage, blogIndexPage, blogPostPage } from './pages.js';
import { loadPosts, versionFor } from './blog.js';
import { robotsTxt, sitemapXml, rssXml } from './seo.js';
import { blenderPage, blenderGoPage, guideText as blenderGuide, LOCAL as BLENDER_LOCAL } from './blender.js';
import { kritaPage, guideText as kritaGuide, LOCAL as KRITA_LOCAL } from './krita.js';
import { mcpPage, MCP_FILE, MCP_DOWNLOAD } from './mcp.js';
import { mountRemoteMcp } from './mcp-remote.js';
import * as view from './render.js';
import { categoryLabel } from './render.js';

const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

// Case- and accent-insensitive search text.
function foldSearch(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');
}

export function createApp({ db, config, checker = checkSite, iconFetcher = checker === checkSite ? refreshIcon : async () => null, blogDir }) {
  const app = new Hono();
  const captcha = createCaptcha({ secret: config.sessionSecret || undefined, max: config.captchaMax });
  const admin = createAdminAuth(config);
  const submitLimiter = new RateLimiter(5, 60 * 60 * 1000);
  const recheckLimiter = new RateLimiter(1, 10 * 60 * 1000);
  // A rejected website goes back to the review queue at most once a day, so nobody can keep a rejected site in front of the reviewer.
  const reopenLimiter = new RateLimiter(1, 24 * 3600 * 1000);
  const reportLimiter = new RateLimiter(5, 60 * 60 * 1000);
  const relPublic = path.relative(process.cwd(), PUBLIC_DIR) || '.';
  const baseOf = (c) => config.publicBaseUrl || new URL(c.req.url).origin;
  const ipOf = (c) => {
    const fwd = config.ipHeader ? c.req.header(config.ipHeader) : null;
    if (fwd) return fwd.split(',')[0].trim();
    try { return getConnInfo(c).remote.address ?? 'unknown'; } catch { return 'unknown'; }
  };
  // Error codes stay English for machines; the message is in the visitor's language (key in i18n.js).
  const fail = (c, error, messageKey, status, extra = {}) => c.json({ error, ...(messageKey ? { message: t(c.get('lang'), messageKey) } : {}), ...extra }, status);
  const ctxOf = (c) => ({ lang: c.get('lang'), here: c.req.path + new URL(c.req.url).search, base: baseOf(c) });

  // ---------- Check queue: at most 2 sites at a time, each site once (threats #3, #5) ----------
  const queue = [];
  const queued = new Set();
  let running = 0;
  function enqueue(id) {
    if (queued.has(id)) return;
    queued.add(id);
    queue.push(id);
    pump();
  }
  async function pump() {
    while (running < 2 && queue.length) {
      const id = queue.shift();
      running++;
      runCheck(id).catch((err) => log('check.error', { id, message: err.message })).finally(() => { running--; queued.delete(id); pump(); });
    }
  }
  async function runCheck(id) {
    const row = db.prepare('SELECT * FROM sites WHERE id = ?').get(id);
    if (!row) return;
    const report = await checker(row.origin, { fetchOptions: { allowPrivate: config.checkerAllowPrivate } });
    const now = Date.now();
    let status = row.status;
    let fails = row.fail_count;
    if (row.status === 'checking') status = 'pending';
    if (row.status === 'approved' || row.status === 'hidden') {
      fails = report.ok ? 0 : fails + 1;
      if (!report.ok && fails >= 2) status = 'hidden';
      if (report.ok && row.status === 'hidden') status = 'approved';
    }
    db.prepare('UPDATE sites SET report_json = ?, level = ?, checked_at = ?, fail_count = ?, status = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(report), report.ok ? report.level : null, now, fails, status, now, id);
    log('check.done', { origin: row.origin, ok: report.ok, level: report.level, status });
    if (report.ok) await iconFetcher(db, row, { fetchOptions: { allowPrivate: config.checkerAllowPrivate } }).catch(() => null);
  }
  app.recheckDue = () => {
    const due = db.prepare("SELECT id FROM sites WHERE status IN ('approved','hidden') AND (checked_at IS NULL OR checked_at < ?) LIMIT 5")
      .all(Date.now() - config.recheckHours * 3600 * 1000);
    for (const r of due) enqueue(r.id);
  };
  app.idle = () => new Promise((res) => { const t = setInterval(() => { if (!running && !queue.length) { clearInterval(t); res(); } }, 10); });

  const load = (row) => {
    if (!row) return null;
    const { icon, ...rest } = row;
    return { ...rest, has_icon: Boolean(icon && row.icon_type), report: row.report_json ? JSON.parse(row.report_json) : null };
  };

  // ---------- Interface language (vi in Vietnam, en elsewhere; ?lang= and the cookie win) ----------
  app.use('*', async (c, next) => {
    const query = c.req.query('lang');
    const lang = detectLang({
      query,
      cookie: c.req.header('cookie'),
      country: config.countryHeader ? c.req.header(config.countryHeader) : null,
      acceptLanguage: c.req.header('accept-language'),
    });
    c.set('lang', lang);
    await next();
    // Remember a choice made with the language switch (remember=1). A shared link with ?lang= shows that language
    // once and leaves the visitor's own preference alone. A preference cookie only, no server state (INV-1 holds).
    if (LANGS.includes(query) && c.req.query('remember') === '1') {
      const secure = config.publicBaseUrl?.startsWith('https://') ? '; Secure' : '';
      c.header('Set-Cookie', `${LANG_COOKIE}=${query}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`, { append: true });
    }
    if ((c.res.headers.get('content-type') ?? '').startsWith('text/html')) {
      c.header('Content-Language', lang);
      c.header('Vary', ['Cookie', 'Accept-Language', config.countryHeader].filter(Boolean).join(', '));
    }
  });

  // ---------- Security headers ----------
  app.use('*', async (c, next) => {
    await next();
    const p = c.req.path;
    // The standalone globe illustration needs inline CSS and a same-origin script, and may only be framed by this site.
    // Icons come from other websites: no scripts, no requests, sandboxed even when opened directly.
    const policy = p === '/images/atlas-globe.html'
      ? "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
      : p.startsWith('/icons/') ? "default-src 'none'; style-src 'unsafe-inline'; sandbox" : CSP;
    c.header('Content-Security-Policy', policy);
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Content-Type-Options', 'nosniff');
    if (config.publicBaseUrl?.startsWith('https://')) c.header('Strict-Transport-Security', 'max-age=31536000');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (p.startsWith('/api/') || p.startsWith('/admin')) c.header('X-Robots-Tag', 'noindex, nofollow');
    if (p === '/llms.txt' || p.startsWith('/.well-known/') || p.startsWith('/spec/') || p === '/AGENTS.md') c.header('Cache-Control', 'no-cache');
    // Stylesheets, scripts and the globe page change with each release and are small: always revalidate,
    // so visitors never mix a new page with an old stylesheet or module.
    if (p.startsWith('/css/') || p.startsWith('/js/') || /^\/images\/atlas-globe\.(html|js)$/.test(p)) c.header('Cache-Control', 'no-cache');
  });

  // ---------- Desktop plugins on their own subdomains: blender.<site> and krita.<site> ----------
  // The home page and guide of each live at /; pictures, styles and downloads come from this site; anything else
  // goes to the main site. /blender and /krita keep working on the main site.
  const mainHost = (() => { try { return new URL(config.publicBaseUrl).host; } catch { return null; } })();
  const SUBSITES = {
    blender: { page: (ctx) => blenderPage(ctx), guide: () => blenderGuide(BLENDER_LOCAL), go: (ctx, q) => blenderGoPage(ctx, q) },
    krita: { page: (ctx) => kritaPage(ctx), guide: () => kritaGuide(KRITA_LOCAL) },
  };
  const subOf = (c) => {
    const host = new URL(c.req.url).host.toLowerCase();
    const m = /^([a-z]+)\.(.+)$/.exec(host);
    return m && SUBSITES[m[1]] && (!mainHost || m[2] === mainHost) ? m[1] : null;
  };
  app.use('*', async (c, next) => {
    const sub = subOf(c);
    if (!sub) return next();
    const p = c.req.path, s = SUBSITES[sub];
    const url = new URL(c.req.url);
    // Behind the proxy the request arrives over http; the public scheme is the main site's.
    const scheme = config.publicBaseUrl ? new URL(config.publicBaseUrl).protocol : url.protocol;
    const ctx = { ...ctxOf(c), base: `${scheme}//${url.host}`, sub };
    if (p === '/') return c.html(s.page(ctx));
    if (p === '/llms.txt') { c.header('Content-Type', 'text/plain; charset=utf-8'); return c.body(s.guide()); }
    if (p === '/go' && s.go) return c.html(s.go(ctx, url.searchParams));
    if (/^\/(css|js|images|downloads|fonts)\//.test(p) || p === '/favicon.svg' || p === '/favicon.ico') return next();
    return c.redirect(baseOf(c) + p + url.search, 301);
  });

  // ---------- Directory and search (action directory.search, read-only) ----------
  function search({ q, category }) {
    const categoryFilter = category ? ' AND category = ?' : '';
    const order = ' ORDER BY showcase DESC, approved_at DESC';
    const sql = "SELECT * FROM sites WHERE status = 'approved'" + categoryFilter + order;
    const args = category ? [category] : [];
    if (!q) return db.prepare(sql + ' LIMIT 200').all(...args).map(load);

    const words = foldSearch(q).split(/\s+/).filter(Boolean).slice(0, 6);
    const matches = [];
    for (const row of db.prepare(sql).iterate(...args)) {
      const site = load(row);
      // Match action and category names in every interface language.
      const labels = LANGS.flatMap((l) => [categoryLabel(l, site.category), ...(site.report?.actions ?? []).map((a) => actionName(l, a.id))]);
      const text = foldSearch([site.name, site.description, site.origin, ...labels, row.report_json].join(' '));
      if (words.every((word) => text.includes(word))) matches.push(site);
      if (matches.length === 200) break;
    }
    return matches;
  }
  // Data for AI: structured fields only, no free-text description (threat #12).
  const machine = (s, base) => ({
    name: s.name, origin: s.origin, page: `${base}/site/${s.slug}`, category: s.category, level: s.level,
    actions: (s.report?.actions ?? []).map((a) => ({ id: a.id, kind: a.kind, risk: a.risk, example: a.example })),
  });

  // The intro page is the home page. The directory lives at /directory; links an agent wrote for the old
  // address (/?q=...&category=...&lap=json) still answer as the directory, so nothing already shared breaks.
  const wantsJson = (c) => c.req.query('lap') === 'json' || /application\/vnd\.lap\+json/.test(c.req.header('accept') ?? '');
  app.get('/', (c) => {
    if (c.req.query('q') !== undefined || c.req.query('category') !== undefined || wantsJson(c)) return directory(c);
    return c.html(homePage(ctxOf(c), { posts: posts() }));
  });
  app.get('/directory', (c) => directory(c));
  // /about was the intro page for a few days: send it home, keeping the language.
  app.get('/about', (c) => c.redirect(LANGS.includes(c.req.query('lang')) ? `/?lang=${c.req.query('lang')}` : '/', 301));
  function directory(c) {
    const q = String(c.req.query('q') ?? '').trim().slice(0, 80);
    const category = CATEGORY[c.req.query('category')] ? c.req.query('category') : '';
    const sites = search({ q, category });
    if (wantsJson(c)) {
      const base = baseOf(c);
      return c.json({ lap: '1.0', action: 'directory.search', status: 'ready', summary: `${sites.length} sites`, issues: [], risk: 'R0', results: sites.map((s) => machine(s, base)) });
    }
    const total = db.prepare("SELECT COUNT(*) n FROM sites WHERE status = 'approved'").get().n;
    return c.html(view.homePage(ctxOf(c), { sites, q, category, total }));
  }

  app.get('/protocol', (c) => c.html(protocolPage(ctxOf(c))));
  app.get('/protocol/:chapter', (c) => {
    const html = protocolPage(ctxOf(c), c.req.param('chapter'));
    return html ? c.html(html) : c.html(view.notFoundPage(ctxOf(c)), 404);
  });
  app.get('/showcase/:slug', (c) => {
    const d = DEMO[c.req.param('slug')];
    return d ? c.html(view.demoPage(ctxOf(c), d)) : c.html(view.notFoundPage(ctxOf(c)), 404);
  });
  app.get('/showcase', (c) => c.html(view.showcasePage(ctxOf(c), { sites: db.prepare("SELECT * FROM sites WHERE status = 'approved' AND showcase = 1 ORDER BY approved_at DESC").all().map(load) })));
  app.get('/submit', (c) => c.html(view.submitPage(ctxOf(c), { url: String(c.req.query('url') ?? '').slice(0, 200) })));

  app.get('/site/:slug', (c) => {
    const s = load(db.prepare('SELECT * FROM sites WHERE slug = ?').get(c.req.param('slug')));
    if (!s) return c.html(view.notFoundPage(ctxOf(c)), 404);
    if (c.req.query('lap') === 'json') {
      return c.json({ lap: '1.0', id: s.slug, action: 'site.submit', state: s.status === 'approved' ? 'done' : s.status === 'rejected' ? 'cancelled' : 'awaiting_consent', detail: STATUS_TEXT[s.status], result: machine(s, baseOf(c)) });
    }
    const reports = db.prepare('SELECT COUNT(*) n FROM reports WHERE site_id = ? AND handled = 0').get(s.id).n;
    return c.html(view.sitePage(ctxOf(c), { s, reports }));
  });

  app.get('/badge/:file', (c) => {
    const slug = c.req.param('file').replace(/\.svg$/, '');
    const s = db.prepare('SELECT status, level FROM sites WHERE slug = ?').get(slug);
    const ok = s?.status === 'approved' && LEVELS[s.level];
    c.header('Content-Type', 'image/svg+xml');
    c.header('Cache-Control', 'public, max-age=3600');
    return c.body(view.badgeSvg('Works For AI', ok ? LEVELS[s.level].label.replace('WFA ', '') : 'unverified', !!ok));
  });

  // ---------- Outputs for AI: generated from one source (catalog.js) ----------
  app.get('/.well-known/lap.json', (c) => c.json(hubManifest(baseOf(c))));
  app.get('/llms.txt', (c) => { c.header('Content-Type', 'text/plain; charset=utf-8'); return c.body(hubLlmsTxt(baseOf(c), posts().map((p) => ({ slug: p.slug, ...versionFor(p, 'en') })))); });

  // ---------- About, blog, and files for search and answer engines (seo.js) ----------
  const posts = () => loadPosts(blogDir);
  app.get('/blog', (c) => c.html(blogIndexPage(ctxOf(c), { posts: posts() })));
  app.get('/blog/feed.xml', (c) => {
    const lang = c.get('lang');
    const list = posts().map((p) => ({ slug: p.slug, ...versionFor(p, lang) }));
    c.header('Content-Type', 'application/rss+xml; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=600');
    return c.body(rssXml({ base: baseOf(c), lang, title: t(lang, 'blog.feed'), description: SITE.tagline[lang], posts: list }));
  });
  app.get('/blog/:slug', (c) => {
    const all = posts();
    const post = all.find((p) => p.slug === c.req.param('slug'));
    return post ? c.html(blogPostPage(ctxOf(c), { post, posts: all })) : c.html(view.notFoundPage(ctxOf(c)), 404);
  });
  // LAP for Blender: the human page, the agent guide and the hand-over page for chats that hide 127.0.0.1 links.
  app.get('/blender', (c) => c.html(blenderPage(ctxOf(c))));
  app.get('/blender/llms.txt', (c) => { c.header('Content-Type', 'text/plain; charset=utf-8'); c.header('Cache-Control', 'no-cache'); return c.body(blenderGuide(BLENDER_LOCAL)); });
  app.get('/blender/go', (c) => c.html(blenderGoPage(ctxOf(c), new URL(c.req.url).searchParams)));
  app.get('/krita', (c) => c.html(kritaPage(ctxOf(c))));
  // LAP MCP: the page, and the server file itself straight from mcp/ in the repository (one source).
  app.get('/mcp', (c) => c.html(mcpPage(ctxOf(c))));
  // The same MCP hosted over HTTP, for clients that add a server by URL (claude.ai connectors).
  mountRemoteMcp(app, { allowPrivate: config.checkerAllowPrivate, ipOf, hubSecret: config.hubSecret, hubOrigins: config.hubOrigins });
  app.get(MCP_DOWNLOAD, (c) => {
    c.header('Content-Type', 'text/javascript; charset=utf-8');
    c.header('Content-Disposition', 'attachment; filename="lap-mcp.mjs"');
    c.header('Cache-Control', 'no-cache');
    return c.body(fs.readFileSync(MCP_FILE, 'utf8'));
  });
  app.get('/krita/llms.txt', (c) => { c.header('Content-Type', 'text/plain; charset=utf-8'); c.header('Cache-Control', 'no-cache'); return c.body(kritaGuide(KRITA_LOCAL)); });
  app.get('/robots.txt', (c) => { c.header('Content-Type', 'text/plain; charset=utf-8'); c.header('Cache-Control', 'public, max-age=3600'); return c.body(robotsTxt(baseOf(c))); });
  app.get('/sitemap.xml', (c) => {
    const day = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : undefined);
    const entries = [
      { path: '/' }, ...CHAPTER_PATHS.map((p) => ({ path: p })), { path: '/showcase' }, ...Object.keys(DEMO).map((s) => ({ path: `/showcase/${s}` })),
      { path: '/directory' }, { path: '/mcp' }, { path: '/blender' }, { path: '/krita' }, { path: '/blog', lastmod: posts()[0]?.updated }, ...posts().map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.updated })),
      { path: '/submit' },
      ...db.prepare("SELECT slug, checked_at, approved_at FROM sites WHERE status = 'approved' ORDER BY approved_at DESC LIMIT 5000").all().map((s) => ({ path: `/site/${s.slug}`, lastmod: day(s.checked_at ?? s.approved_at) })),
    ];
    c.header('Content-Type', 'application/xml; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=3600');
    return c.body(sitemapXml(baseOf(c), entries));
  });
  app.get('/icons/:slug', (c) => {
    const s = db.prepare("SELECT icon, icon_type FROM sites WHERE slug = ? AND status = 'approved'").get(c.req.param('slug'));
    if (!s?.icon || !s.icon_type) return c.notFound();
    c.header('Content-Type', s.icon_type);
    c.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    c.header('Cache-Control', 'public, max-age=86400');
    return c.body(new Uint8Array(s.icon));
  });

  app.get('/data/sites.json', (c) => {
    const base = baseOf(c);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ lap: '1.0', generated_at: new Date().toISOString(), sites: search({}).map((s) => machine(s, base)) });
  });
  // Specification: serve only the listed files, straight from source.
  const DOCS = { 'PROTOCOL.md': 'text/markdown', 'lap.schema.json': 'application/json', 'resolution.schema.json': 'application/json', 'LICENSE': 'text/plain' };
  app.get('/spec/:file', (c) => {
    const f = c.req.param('file');
    if (!DOCS[f]) return c.html(view.notFoundPage(ctxOf(c)), 404);
    c.header('Content-Type', `${DOCS[f]}; charset=utf-8`);
    return c.body(fs.readFileSync(path.join(ROOT, 'spec', f), 'utf8'));
  });
  app.get('/spec/examples/:file', (c) => {
    const f = c.req.param('file');
    if (!/^[a-z]+\.(manifest|example)\.json$/.test(f) || !fs.existsSync(path.join(ROOT, 'spec', 'examples', f))) return c.html(view.notFoundPage(ctxOf(c)), 404);
    return c.json(JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'examples', f), 'utf8')));
  });
  app.get('/AGENTS.md', (c) => { c.header('Content-Type', 'text/markdown; charset=utf-8'); return c.body(fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8')); });

  // ---------- Submitting a website ----------
  app.get('/api/challenge', (c) => { c.header('Cache-Control', 'no-store'); return c.json(captcha.issue()); });

  app.post('/api/submit', async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body) return fail(c, 'bad_body', 'api.bad_body', 400);
    if (!body.captcha || !captcha.verify(body.captcha)) return fail(c, 'captcha_required', 'api.captcha_required', 422);
    if (!submitLimiter.take('ip:' + ipOf(c))) return fail(c, 'rate_limited', 'api.rate_limited_submit', 429);
    let origin;
    try {
      const u = new URL(String(body.url ?? '').trim());
      if (!/^https?:$/.test(u.protocol) || (u.protocol !== 'https:' && !config.checkerAllowPrivate)) throw new Error();
      if (u.username || u.password || u.hostname.length > 200) throw new Error();
      origin = u.origin;
    } catch { return fail(c, 'bad_url', 'api.bad_url', 422); }
    const name = String(body.name ?? '').trim().replace(/\s+/g, ' ');
    const desc = String(body.description ?? '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 80) return fail(c, 'bad_name', 'api.bad_name', 422);
    if (desc.length < 10 || desc.length > 280) return fail(c, 'bad_description', 'api.bad_description', 422);
    const category = CATEGORY[body.category] ? body.category : 'other';
    const contact = String(body.contact ?? '').trim().slice(0, 120) || null;
    const existing = db.prepare('SELECT slug, status FROM sites WHERE origin = ?').get(origin);
    if (existing) return fail(c, 'exists', 'api.exists', 409, { slug: existing.slug, link: `/site/${existing.slug}` });
    let slug = slugFor(origin);
    if (db.prepare('SELECT 1 FROM sites WHERE slug = ?').get(slug)) slug = `${slug}-${Date.now().toString(36)}`;
    const now = Date.now();
    const r = db.prepare('INSERT INTO sites (slug, origin, name, description, category, status, contact, submit_ip, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(slug, origin, name, desc, category, 'checking', contact, ipOf(c), now, now);
    captcha.consume(body.captcha);
    enqueue(Number(r.lastInsertRowid));
    log('site.submitted', { origin, slug });
    return c.json({ ok: true, slug, link: `/site/${slug}` }, 201);
  });

  app.post('/api/recheck/:slug', (c) => {
    const s = db.prepare('SELECT id, status FROM sites WHERE slug = ?').get(c.req.param('slug'));
    if (!s) return fail(c, 'not_found', null, 404);
    if (!recheckLimiter.take('slug:' + c.req.param('slug'))) return fail(c, 'rate_limited', 'api.rate_limited_recheck', 429);
    if (s.status === 'rejected') {
      if (!reopenLimiter.take('slug:' + c.req.param('slug'))) return fail(c, 'rate_limited', 'api.rate_limited_recheck', 429);
      db.prepare("UPDATE sites SET status = 'checking', reject_reason = NULL WHERE id = ?").run(s.id);
    }
    enqueue(s.id);
    return c.json({ ok: true, message: t(c.get('lang'), 'api.rechecking') });
  });

  app.post('/api/report/:slug', async (c) => {
    const s = db.prepare('SELECT id FROM sites WHERE slug = ?').get(c.req.param('slug'));
    if (!s) return fail(c, 'not_found', null, 404);
    const body = await c.req.json().catch(() => ({}));
    const reason = String(body.reason ?? '').trim().slice(0, 300);
    if (reason.length < 5) return fail(c, 'bad_reason', 'api.bad_reason', 422);
    if (!reportLimiter.take('ip:' + ipOf(c))) return fail(c, 'rate_limited', 'api.rate_limited_report', 429);
    db.prepare('INSERT INTO reports (site_id, reason, ip, created_at) VALUES (?,?,?,?)').run(s.id, reason, ipOf(c), Date.now());
    return c.json({ ok: true, message: t(c.get('lang'), 'api.reported') });
  });

  // ---------- Administration ----------
  app.get('/admin', (c) => (admin.enabled ? c.html(view.adminPage(ctxOf(c))) : c.html(view.notFoundPage(ctxOf(c)), 404)));
  app.use('/api/admin/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    if (!admin.enabled) return fail(c, 'disabled', null, 404);
    if (c.req.method === 'POST') {
      const origin = c.req.header('origin');
      if (origin && origin !== new URL(c.req.url).origin && origin !== config.publicBaseUrl) return fail(c, 'bad_origin', null, 403);
    }
    if (c.req.path === '/api/admin/login') return next();
    if (!admin.isLoggedIn(c.req.header('cookie'))) return fail(c, 'unauthorized', null, 401);
    return next();
  });
  app.post('/api/admin/login', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const r = admin.login(body?.password, ipOf(c));
    if (!r.ok) return fail(c, r.status === 429 ? 'rate_limited' : 'wrong_password', null, r.status);
    c.header('Set-Cookie', r.cookie);
    return c.json({ ok: true });
  });
  app.post('/api/admin/logout', (c) => { c.header('Set-Cookie', admin.logoutCookie); return c.json({ ok: true }); });
  app.get('/api/admin/sites', (c) => c.json({
    sites: db.prepare('SELECT * FROM sites ORDER BY updated_at DESC LIMIT 500').all().map(load).map((s) => ({
      ...s, report_json: undefined, submit_ip: undefined,
      reports: db.prepare('SELECT reason, created_at FROM reports WHERE site_id = ? AND handled = 0 ORDER BY created_at DESC LIMIT 10').all(s.id),
    })),
    categories: CATEGORIES.map((cat) => ({ ...cat, label: categoryLabel(c.get('lang'), cat.key) })),
    status_text: Object.fromEntries(Object.keys(STATUS_TEXT).map((k) => [k, t(c.get('lang'), `status.${k}`)])),
  }));
  app.post('/api/admin/sites/:id/:action', async (c) => {
    const id = Number(c.req.param('id'));
    const s = db.prepare('SELECT * FROM sites WHERE id = ?').get(id);
    if (!s) return fail(c, 'not_found', null, 404);
    const body = await c.req.json().catch(() => ({}));
    const now = Date.now();
    switch (c.req.param('action')) {
      case 'approve': {
        if (!s.level && !body.skip_check) return fail(c, 'not_passing', 'api.not_passing', 409);
        const cat = CATEGORY[body.category] ? body.category : s.category;
        db.prepare("UPDATE sites SET status = 'approved', category = ?, approved_at = ?, updated_at = ?, reject_reason = NULL, fail_count = 0 WHERE id = ?").run(cat, now, now, id);
        break;
      }
      case 'reject':
        db.prepare("UPDATE sites SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ?").run(String(body.reason ?? '').slice(0, 200) || 'Does not meet the requirements', now, id);
        break;
      case 'hide':
        db.prepare("UPDATE sites SET status = 'hidden', updated_at = ? WHERE id = ?").run(now, id);
        break;
      case 'showcase':
        db.prepare('UPDATE sites SET showcase = ?, updated_at = ? WHERE id = ?').run(body.on ? 1 : 0, now, id);
        break;
      case 'recheck':
        enqueue(id);
        break;
      case 'resolve-reports':
        db.prepare('UPDATE reports SET handled = 1 WHERE site_id = ?').run(id);
        break;
      case 'delete':
        db.prepare('DELETE FROM reports WHERE site_id = ?').run(id);
        db.prepare('DELETE FROM sites WHERE id = ?').run(id);
        break;
      default:
        return fail(c, 'unknown_action', null, 404);
    }
    log('admin.site', { id, action: c.req.param('action') });
    return c.json({ ok: true });
  });

  app.use('/*', serveStatic({ root: relPublic }));
  app.notFound((c) => c.html(view.notFoundPage(ctxOf(c)), 404));
  app.onError((err, c) => { log('error', { message: err.message }); return fail(c, 'server_error', 'api.server_error', 500); });
  return app;
}
