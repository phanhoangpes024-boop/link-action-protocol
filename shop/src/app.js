// The "nep." demo fashion shop: a LAP provider on its own origin.
// GET and HEAD never change anything (INV-1). Every effect is a same-origin POST with an idempotency key,
// recomputed on the server at commit time (INV-3, INV-6).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import { SHOP, BRANCHES, COLORS, CATEGORIES, OCCASIONS, OWNED_ITEMS, PRODUCTS, TEE_PRICING } from './catalog-data.js';
import { PRODUCT, BRANCH, VARIANT, VARIANTS, sizesOf, variantCode, findVariant, search, alternatives, describeVariant, money } from './catalog.js';
import { openDb } from './db.js';
import { availability, evaluateHold, commitHold, loadHold, holdState, cancelHold, maskPhone, newId } from './holds.js';
import { evaluateOutfit, suggestOutfits } from './outfit.js';
import { createAuth } from './auth.js';
import { imageUrl, productSvg } from './images.js';
import { makeLink, shopActions, shopManifest, shopLlmsTxt, productJsonLd, agentBrief, categoryPage, readCategories } from './lap.js';
import { parseDesign, quoteFor, designParams, PRINT_SIZES } from '../public/js/lib/tee.js';
import * as view from './render.js';
import { fromWire, toWire, wireName } from '../public/js/lib/wire.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const DAY = 86400000;

class Limiter {
  constructor(limit, windowMs) { this.limit = limit; this.windowMs = windowMs; this.hits = new Map(); }
  take(key, now) {
    const arr = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (arr.length >= this.limit) { this.hits.set(key, arr); return false; }
    arr.push(now); this.hits.set(key, arr); return true;
  }
}

/** Pricing table as published at /data/tee-pricing.json (with color hex for drawings). */
export function teePricing() {
  return { ...TEE_PRICING, palette: Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, c.hex])), colorNames: Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, c.name])) };
}

// Names chat apps and ads append on their own (ChatGPT adds utm_source=chatgpt.com); spec 3.4 says ignore them.
const TRACKING = /^(utm_[a-z0-9_]*|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|li_fat_id|igshid|mc_cid|mc_eid|_ga|_gl|ref|ref_src|srsltid|si)$/i;

export function createShop({ dbPath = ':memory:', publicBaseUrl = '', secret = 'dev-secret', now = () => Date.now(), ipHeader = '', db: givenDb } = {}) {
  const app = new Hono();
  const db = givenDb ?? openDb(dbPath, { now: now() });
  const avail = availability(db, now);
  const auth = createAuth({ secret, secure: publicBaseUrl.startsWith('https://') });
  const limits = { hold: new Limiter(10, 3600000), quote: new Limiter(5, 3600000), exchange: new Limiter(10, 3600000), login: new Limiter(30, 3600000) };
  const pricing = teePricing();
  const baseOf = (c) => publicBaseUrl || new URL(c.req.url).origin;
  const linkFor = (c) => makeLink(baseOf(c));
  const ipOf = (c) => {
    const h = ipHeader ? c.req.header(ipHeader) : null;
    if (h) return h.split(',')[0].trim();
    try { return getConnInfo(c).remote.address ?? 'unknown'; } catch { return 'unknown'; }
  };
  const userOf = (c) => {
    const id = auth.userIdFrom(c.req.header('cookie'), now());
    return id ? db.prepare('SELECT id, name, role FROM customers WHERE id = ?').get(id) ?? null : null;
  };
  const wantsJson = (c) => c.req.query('lap') === 'json' || /application\/vnd\.lap\+json/.test(c.req.header('accept') ?? '');
  // Links carry English names (spec 3.4); the code below uses the short internal names.
  const query = (c) => fromWire(c.req.path, new URL(c.req.url).searchParams);

  /** LAP resolution object (spec 5.6). Never contains personal data. */
  const resolution = (c, { action, risk, ready, summary, understood, effects, issues, commit, next, canonical = true }) => ({
    lap: '1.0', action,
    status: ready ? 'ready' : issues.some((i) => i.code === 'unknown_code' || i.code === 'invalid_param') ? 'invalid' : issues.some((i) => i.code === 'unavailable') ? 'unavailable' : 'needs_input',
    summary, ...(understood ? { understood } : {}), ...(effects ? { effects } : {}),
    issues: issues.map(({ code, param, value, message, suggestions }) => ({ code, ...(param ? { param: wireName(c.req.path, param) } : {}), ...(value !== undefined ? { value } : {}), message, ...(suggestions?.length ? { suggestions } : {}) })),
    risk, ...(commit ? { commit } : {}), ...(canonical ? { canonical_url: canonicalOf(c) } : {}), ...(next ? { next } : {}),
  });
  // Spec 3.4: the public origin (behind a proxy the request URL says http://127.0.0.1), without lap and tracking names.
  const canonicalOf = (c) => {
    const u = new URL(c.req.url);
    const params = [...u.searchParams].filter(([k]) => k !== 'lap' && !TRACKING.test(k));
    return baseOf(c) + u.pathname + (params.length ? '?' + new URLSearchParams(params).toString().replaceAll('%2C', ',').replaceAll('%3A', ':') : '');
  };

  // ---------- Headers ----------
  app.use('*', async (c, next) => {
    await next();
    const p = c.req.path;
    c.header('Content-Security-Policy', CSP);
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // Resolve pages and receipts: never cached, never indexed (spec 5.2, C-10).
    if (/^\/(hold|outfit|tee\/(send|quote)|exchange|quote|owner|account|size|ask)/.test(p)) { c.header('Cache-Control', 'no-cache'); c.header('X-Robots-Tag', 'noindex'); }
    if (p === '/' || p === '/llms.txt' || p.startsWith('/catalog/') || p.startsWith('/.well-known/') || p.startsWith('/data/') || p.startsWith('/css/') || p.startsWith('/js/')) c.header('Cache-Control', 'no-cache');
  });

  // ---------- POST guard: same origin, rate limits, idempotency (SEC-2, INV-6) ----------
  const sameOrigin = (c) => {
    const origin = c.req.header('origin');
    const site = c.req.header('sec-fetch-site');
    if (origin) return origin === new URL(c.req.url).origin || origin === publicBaseUrl;
    return site === 'same-origin';
  };
  async function postBody(c) {
    const type = c.req.header('content-type') ?? '';
    if (type.includes('application/json')) return fromWire(c.req.path, (await c.req.json().catch(() => ({}))) ?? {});
    const form = await c.req.parseBody().catch(() => ({}));
    return fromWire(c.req.path, Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v)])));
  }
  /** Run an effect once per idempotency key; repeating returns the stored response. */
  function once(action, key, run) {
    const k = String(key ?? '').slice(0, 80);
    if (!k) return { status: 400, body: { error: 'idempotency_required', message: 'Thiếu mã chống gửi trùng. Tải lại trang rồi thử lại.' } };
    const prev = db.prepare('SELECT status, body FROM idempotency WHERE key = ? AND action = ?').get(k, action);
    if (prev) return { status: prev.status, body: JSON.parse(prev.body), replay: true };
    const res = run();
    if (res.status < 500) db.prepare('INSERT OR IGNORE INTO idempotency (key, action, status, body, created_at) VALUES (?,?,?,?,?)').run(k, action, res.status, JSON.stringify(res.body), now());
    return res;
  }
  const guard = (c) => (sameOrigin(c) ? null : c.json({ error: 'cross_origin', message: 'Yêu cầu phải gửi từ chính trang của shop.' }, 403));

  // ---------- Generated assets ----------
  app.get('/css/colors.css', (c) => {
    c.header('Content-Type', 'text/css; charset=utf-8');
    return c.body(Object.entries(COLORS).map(([k, v]) => `.c-${k}{--c:${v.hex}}`).join('\n'));
  });
  app.get('/img/drawn/:file', (c) => {
    const m = /^([A-Z0-9]+)-([a-z-]+)\.svg$/.exec(c.req.param('file'));
    const svg = m && productSvg(m[1], m[2]);
    if (!svg) return c.notFound();
    c.header('Content-Type', 'image/svg+xml');
    c.header('Cache-Control', 'public, max-age=86400');
    return c.body(svg);
  });

  // INV-9: catalog, search and HTML use the same color-specific asset resolver.
  const catalogImage = (c, p, color) => ({
    url: baseOf(c) + imageUrl(p.code, color), type: 'product', primary: color === p.colors[0], color,
  });

  // ---------- Discovery (one source: lap.js and catalog-data.js) ----------
  app.get('/.well-known/lap.json', (c) => c.json(shopManifest(baseOf(c))));
  app.get('/llms.txt', (c) => { c.header('Content-Type', 'text/plain; charset=utf-8'); return c.body(shopLlmsTxt(baseOf(c))); });
  app.get('/robots.txt', (c) => { c.header('Content-Type', 'text/plain'); return c.body('User-agent: *\nAllow: /\nDisallow: /owner\nDisallow: /account\nDisallow: /api/\n'); });
  app.get('/data/catalog.json', (c) => c.json({
    lap: '1.0', generated_at: new Date(now()).toISOString(), currency: SHOP.currency,
    branches: BRANCHES.map((b) => b.code), colors: Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, v.name])),
    categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, { name: v.name, slot: v.slot }])),
    occasions: OCCASIONS, owned_items: Object.fromEntries(Object.entries(OWNED_ITEMS).map(([k, v]) => [k, v.name])),
    products: PRODUCTS.map((p) => ({
      code: p.code, name: p.name, category: p.cat, price: p.price, material: p.material, fit: p.fit, occasions: p.occasions,
      style_tags: p.tags, pairs_with: p.pairs, pairing_note: p.note, size_chart_cm: p.chart, url: `${baseOf(c)}/product/${p.code}`,
      images: p.colors.map((color) => catalogImage(c, p, color)),
      variants: p.colors.flatMap((color) => sizesOf(p).map((size) => {
        const code = variantCode(p.code, color, size);
        return { code, color, size, image: catalogImage(c, p, color).url, stock: Object.fromEntries(BRANCHES.map((b) => [b.code, avail(code, b.code)])) };
      })),
    })),
  }));
  app.get('/data/branches.json', (c) => c.json({ branches: BRANCHES }));
  app.get('/data/tee-pricing.json', (c) => c.json(pricing));
  // Read pages at fixed URLs, listed verbatim in the agent guide (INV-11).
  app.get('/catalog/:file', (c) => {
    const m = /^([a-z-]+).txt$/.exec(c.req.param('file'));
    if (!m || !readCategories().includes(m[1])) return c.notFound();
    c.header('Content-Type', 'text/plain; charset=utf-8');
    return c.body(categoryPage(baseOf(c), m[1], avail, now()));
  });

  // ---------- Pages ----------
  app.get('/', (c) => c.html(view.homePage({ brief: agentBrief(baseOf(c)), featured: PRODUCTS.filter((p) => ['SM01', 'DM01', 'QK01', 'PL01', 'CV01', 'KH01'].includes(p.code)), user: userOf(c) })));
  app.get('/branches', (c) => c.html(view.branchesPage({ user: userOf(c) })));
  app.get('/for-ai', (c) => c.html(view.aiPage({ base: baseOf(c), brief: agentBrief(baseOf(c)), actions: shopActions(linkFor(c)), user: userOf(c) })));
  app.get('/my-holds', (c) => c.html(view.myHoldsPage({ user: userOf(c) })));

  // catalog.search (read)
  app.get('/search', (c) => {
    const f = query(c);
    const filters = { q: f.q, cat: CATEGORIES[f.loai] ? f.loai : '', color: COLORS[f.mau] ? f.mau : '', size: (f.size ?? '').toUpperCase(), maxPrice: Number(f.gia) || 0, branch: BRANCH[f.cn] ? f.cn : '', occasion: OCCASIONS[f.dip] ? f.dip : '' };
    const results = search(filters, avail);
    const link = linkFor(c);
    const altFor = (p) => {
      const color = filters.color || p.colors[0];
      const size = filters.size && sizesOf(p).includes(filters.size) ? filters.size : sizesOf(p)[0];
      return alternatives(VARIANT[variantCode(p.code, color, size)], filters.branch || 'Q3', avail, { limit: 2 });
    };
    if (wantsJson(c)) {
      const issues = [];
      for (const k of ['loai', 'mau', 'cn', 'dip']) if (f[k] && !filters[{ loai: 'cat', mau: 'color', cn: 'branch', dip: 'occasion' }[k]]) issues.push({ code: 'unknown_code', param: k, value: f[k], message: `Không có giá trị "${f[k]}" cho ${wireName(c.req.path, k)}.`, suggestions: [{ label: 'Tìm không lọc', url: link('/search') }] });
      return c.json({
        ...resolution(c, { action: 'catalog.search', risk: 'R0', ready: issues.length === 0, summary: `${results.filter((r) => r.available).length} mẫu còn hàng, ${results.filter((r) => !r.available).length} mẫu hết theo bộ lọc.`, issues }),
        results: results.map((r) => ({
          code: r.product.code, name: r.product.name, price: r.product.price, url: `${baseOf(c)}/product/${r.product.code}`,
          images: (filters.color ? [filters.color] : r.product.colors).map((color) => catalogImage(c, r.product, color)),
          available: r.available, in_stock: r.inStock.slice(0, 24),
          alternatives: r.available ? undefined : altFor(r.product).map((a) => ({ variant: a.variant.code, branch: a.branch, difference: a.diff })),
        })),
      });
    }
    return c.html(view.searchPage({ f, results, user: userOf(c), alternativesFor: altFor }));
  });

  app.get('/product/:code', (c) => {
    const p = PRODUCT[c.req.param('code').toUpperCase()];
    if (!p) return c.html(view.notFoundPage({ user: userOf(c) }), 404);
    const color = p.colors.includes(query(c).mau) ? query(c).mau : p.colors[0];
    return c.html(view.productPage({ p, color, stockOf: avail, user: userOf(c), jsonLd: productJsonLd(baseOf(c), p, `${baseOf(c)}${imageUrl(p.code, color)}`) }));
  });

  // In-shop stylist (UI helper; agents compose outfits themselves from /data/catalog.json).
  app.get('/stylist', (c) => {
    const qp = query(c);
    const f = { dip: OCCASIONS[qp.dip] ? qp.dip : 'wedding', co: OWNED_ITEMS[qp.co] ? qp.co : '', ngansach: qp.ngansach ?? '', cn: BRANCH[qp.cn] ? qp.cn : 'Q3', size: ['S', 'M', 'L', 'XL'].includes(qp.size) ? qp.size : 'M', kieu: ['separates', 'dress'].includes(qp.kieu) ? qp.kieu : '' };
    const submitted = Object.keys(query(c)).length > 0;
    return c.html(view.stylistPage({ f, result: submitted ? suggestOutfits(f, avail) : null, user: userOf(c), link: linkFor(c) }));
  });

  // outfit.view (read)
  app.get('/outfit', (c) => {
    c.header('Vary', 'Accept', { append: true });
    const f = query(c);
    const ev = evaluateOutfit(f, avail, linkFor(c));
    if (wantsJson(c)) {
      return c.json(resolution(c, {
        action: 'outfit.view', risk: 'R0', ready: ev.ready, issues: ev.issues,
        summary: ev.missingItems ? ev.issues[0].message : ev.partial ? `Tạm tính các dòng hợp lệ: ${money(ev.total)}. Cần sửa dòng lỗi trước khi giữ cả bộ.` : ev.items.length ? `${ev.items.length} món, tổng ${money(ev.total)}${ev.fullAt.length ? `, còn đủ cả bộ tại ${ev.fullAt.map((b) => BRANCH[b].name).join(', ')}` : ''}.` : 'Chưa có món nào.',
        understood: { requested: ev.requested, items: ev.items.map((l) => ({ variant: l.variant.code, name: PRODUCT[l.variant.product].name, color: l.variant.color, size: l.variant.size, qty: l.qty, price: l.variant.price, why: l.reason, stock: l.stock, darker: l.swaps.map((s) => s.url) })), owned: ev.owned, ...(ev.missingItems ? {} : ev.partial ? { subtotal: ev.total } : { total: ev.total }), budget: ev.budget || undefined, full_set_at: ev.fullAt },
        next: ev.holdUrl ? [{ label: `Giữ cả bộ tại ${BRANCH[ev.branch || ev.fullAt[0]].name}`, url: ev.holdUrl }] : undefined,
      }));
    }
    return c.html(view.outfitPage({ ev, f, user: userOf(c), link: linkFor(c) }));
  });

  // size.compare (render): the page computes in the browser; the server only serves the chart.
  app.get('/size', (c) => {
    const p = PRODUCT[(query(c).sp ?? '').toUpperCase()] ?? PRODUCT.SM01;
    return c.html(view.sizePage({ p, user: userOf(c) }));
  });

  // hold.create (propose): resolve with GET, commit with POST.
  app.get('/hold', (c) => {
    const f = query(c);
    const link = linkFor(c);
    const ev = evaluateHold(f, avail, link, now());
    // INV-3: compare a quoted amount only with a complete, provider-priced basket.
    let comparison;
    if (f.tong && !ev.partial) {
      const expected = Number(f.tong);
      if (!/^\d+$/.test(f.tong) || !Number.isSafeInteger(expected)) {
        ev.issues.push({ code: 'invalid_param', param: 'tong', message: 'Giá tham khảo cần là số nguyên VND.' });
      } else {
        const delta = ev.total - expected;
        comparison = { expected, official: ev.total, delta, currency: SHOP.currency };
        if (delta) ev.issues.push({ code: 'value_updated', param: 'tong', value: f.tong, message: `Link ghi ${money(expected)}. Theo giá từng món của shop, tổng là ${money(ev.total)}, ${delta > 0 ? 'cao hơn' : 'thấp hơn'} ${money(Math.abs(delta))}.` });
      }
    }
    const ready = ev.ready && ev.issues.every((i) => i.code === 'value_updated');
    if (wantsJson(c)) {
      return c.json(resolution(c, {
        action: 'hold.create', risk: 'R1', ready, issues: ev.issues,
        summary: ev.partial ? `Tạm tính các dòng hợp lệ: ${money(ev.total)}. Chưa thể giữ đồ.` : ready ? `Giữ ${ev.items.reduce((n, i) => n + i.qty, 0)} món tại ${BRANCH[ev.branch].name} trong ${SHOP.holdHours} giờ, miễn phí. Tổng giá trị ${money(ev.total)}.` : 'Chưa đủ thông tin để giữ đồ.',
        understood: { requested: ev.requested, price_comparison: comparison, items: ev.items.map((i) => ({ variant: i.variant.code, color: i.variant.color, size: i.variant.size, qty: i.qty, price: i.variant.price, available: i.available })), branch: ev.branch, fitting_at: ev.fitting ? new Date(ev.fitting).toISOString() : undefined, ...(ev.partial ? { subtotal: ev.total } : { total: ev.total }), seen_version: ev.version },
        effects: ready ? [{ type: 'reserve', target: `${ev.items.map((i) => i.variant.code).join(',')} @ ${ev.branch}`, when: 'on_commit', detail: `Giữ ${SHOP.holdHours} giờ, miễn phí, tự hết hạn.` }] : undefined,
        commit: { via: 'page', consent: 'interactive' },
      }));
    }
    ev.ready = ready;
    return c.html(view.holdPage({ ev, f, user: userOf(c), nowMs: now(), link }));
  });

  app.post('/api/hold', async (c) => {
    const bad = guard(c); if (bad) return bad;
    const b = await postBody(c);
    if (!limits.hold.take(ipOf(c), now())) return c.json({ error: 'rate_limited', message: 'Bạn giữ đồ quá nhiều lần, thử lại sau.' }, 429);
    const name = String(b.ten ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const phone = String(b.sdt ?? '').replace(/[\s.\-()]/g, '');
    if (name.length < 2) return c.json({ error: 'invalid_param', param: 'name', message: 'Nhập tên người đến thử.' }, 422);
    if (!/^(\+?84|0)\d{9,10}$/.test(phone)) return c.json({ error: 'invalid_param', param: 'phone', message: 'Số điện thoại chưa đúng.' }, 422);
    const res = once('hold.create', c.req.header('idempotency-key') ?? b.idem, () => {
      const r = commitHold(db, avail, { mon: b.mon, cn: b.cn, gio: b.gio || undefined, seenVersion: b.version, name, phone }, linkFor(c), now());
      if (r.status !== 201) {
        const changed = r.ev.issues.some((i) => i.code === 'changed');
        return { status: 409, body: { error: changed ? 'changed' : 'unavailable', message: r.ev.issues.map((i) => i.message).join(' '), issues: r.ev.issues } };
      }
      return { status: 201, body: { id: r.id, receipt_url: `${baseOf(c)}/hold/${r.id}` } };
    });
    return c.json(res.body, res.status);
  });

  app.get('/hold/cancel', (c) => {
    const id = String(query(c).ma ?? '').trim().toUpperCase();
    const h = id ? loadHold(db, id) : null;
    const state = h ? holdState(h, now()) : null;
    if (wantsJson(c)) {
      const issues = !h ? [{ code: 'unknown_code', param: 'ma', value: id || undefined, message: 'Không tìm thấy mã giữ đồ.' }] : state !== 'committed' ? [{ code: 'expired', param: 'ma', value: id, message: `Mã này ${state === 'cancelled' ? 'đã hủy' : 'đã hết hạn'}.` }] : [];
      return c.json(resolution(c, { action: 'hold.cancel', risk: 'R1', ready: !issues.length, issues, summary: h && state === 'committed' ? `Hủy giữ ${h.items.length} món tại ${BRANCH[h.branch].name}.` : 'Không có gì để hủy.', commit: { via: 'page', consent: 'interactive' } }));
    }
    return c.html(view.cancelPage({ h, state, user: userOf(c) }));
  });

  app.post('/api/hold/:id/cancel', async (c) => {
    const bad = guard(c); if (bad) return bad;
    const b = await postBody(c);
    const id = c.req.param('id').toUpperCase();
    const res = once(`hold.cancel:${id}`, c.req.header('idempotency-key') ?? b.idem, () => {
      const h = loadHold(db, id);
      if (!h) return { status: 404, body: { error: 'unknown_code', message: 'Không tìm thấy mã giữ đồ.' } };
      if (!cancelHold(db, id, now())) return { status: 409, body: { error: 'expired', message: 'Mã này đã hủy hoặc đã hết hạn, không còn gì để hủy.' } };
      return { status: 200, body: { id, receipt_url: `${baseOf(c)}/hold/${id}` } };
    });
    return c.json(res.body, res.status);
  });

  app.get('/hold/:id', (c) => {
    const h = loadHold(db, c.req.param('id').toUpperCase());
    if (!h) return wantsJson(c) ? c.json({ error: 'not_found' }, 404) : c.html(view.notFoundPage({ user: userOf(c) }), 404);
    const state = holdState(h, now());
    if (wantsJson(c)) {
      const history = [{ state: 'committed', at: new Date(h.created_at).toISOString() }];
      if (state === 'cancelled') history.push({ state: 'cancelled', at: new Date(h.cancelled_at).toISOString() });
      if (state === 'expired') history.push({ state: 'expired', at: new Date(h.expires_at).toISOString() });
      return c.json({ lap: '1.0', id: h.id, action: 'hold.create', state, history, result: { branch: h.branch, items: h.items.map((i) => ({ variant: i.variant.code, qty: i.qty })), total: h.total, expires_at: new Date(h.expires_at).toISOString(), fitting_at: h.fitting_at ? new Date(h.fitting_at).toISOString() : undefined }, links: { self: `${baseOf(c)}/hold/${h.id}`, ...(state === 'committed' ? { undo: `${baseOf(c)}/hold/cancel?id=${h.id}` } : {}) } });
    }
    return c.html(view.holdReceiptPage({ h, state, user: userOf(c), nowMs: now(), maskPhone }));
  });

  // tee.design (render) and tee.quote (read)
  app.get('/tee', (c) => c.html(view.teePage({ user: userOf(c) })));
  const teeFromQuery = (c) => {
    const { design, issues } = parseDesign(query(c), pricing);
    const quote = quoteFor(design, query(c).sl ?? '', pricing);
    return { design, quote, issues: [...issues, ...quote.issues] };
  };
  app.get('/tee/quote', (c) => {
    const { design, quote, issues } = teeFromQuery(c);
    if (wantsJson(c)) {
      return c.json(resolution(c, {
        action: 'tee.quote', risk: 'R0', ready: !issues.length, issues, summary: quote.total ? `${quote.qty} áo, ${money(quote.perTee)}/áo, tổng dự tính ${money(quote.total)}.` : 'Chưa tính được báo giá.',
        understood: { design: toWire('/tee', designParams(design)), qty: quote.qty, tier: quote.tier, per_tee: quote.perTee, print_front: quote.printFront, print_back: quote.printBack, setup: quote.setup, total: quote.total },
        next: quote.total ? [{ label: 'Gửi yêu cầu báo giá', url: linkFor(c)('/tee/send', { ...designParams(design), sl: quote.qty }) }] : undefined,
      }));
    }
    return c.html(view.teeQuotePage({ design, quote, issues, user: userOf(c), link: linkFor(c), pricing }));
  });

  // quote.request (propose)
  app.get('/tee/send', (c) => {
    const { design, quote, issues } = teeFromQuery(c);
    if (wantsJson(c)) {
      return c.json(resolution(c, { action: 'quote.request', risk: 'R2', ready: !issues.length && !!quote.total, issues, summary: quote.total ? `Gửi yêu cầu báo giá ${quote.qty} áo, tổng dự tính ${money(quote.total)}.` : 'Chưa đủ thông tin.', understood: { design: toWire('/tee', designParams(design)), qty: quote.qty, total: quote.total }, effects: quote.total ? [{ type: 'message', target: 'shop', when: 'on_commit', detail: 'Lưu yêu cầu báo giá để shop liên hệ. Không thanh toán.' }] : undefined, commit: { via: 'page', consent: 'interactive' } }));
    }
    return c.html(view.teeQuotePage({ design, quote, issues, user: userOf(c), link: linkFor(c), request: true, pricing }));
  });

  app.post('/api/quote', async (c) => {
    const bad = guard(c); if (bad) return bad;
    const b = await postBody(c);
    if (!limits.quote.take(ipOf(c), now())) return c.json({ error: 'rate_limited', message: 'Bạn gửi quá nhiều yêu cầu, thử lại sau.' }, 429);
    const name = String(b.ten ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const phone = String(b.sdt ?? '').replace(/[\s.\-()]/g, '');
    if (name.length < 2) return c.json({ error: 'invalid_param', param: 'name', message: 'Nhập tên người liên hệ.' }, 422);
    if (!/^(\+?84|0)\d{9,10}$/.test(phone)) return c.json({ error: 'invalid_param', param: 'phone', message: 'Số điện thoại chưa đúng.' }, 422);
    const res = once('quote.request', c.req.header('idempotency-key') ?? b.idem, () => {
      const { design, issues } = parseDesign(b, pricing);
      const quote = quoteFor(design, b.sl, pricing);
      if (issues.length || quote.issues.length) return { status: 422, body: { error: 'invalid_param', message: [...issues, ...quote.issues].map((i) => i.message).join(' ') } };
      if (Number(b.total) !== quote.total) return { status: 409, body: { error: 'changed', message: `Báo giá đã đổi thành ${money(quote.total)}. Mời xem lại.` } };
      const id = newId('QUOTE');
      db.prepare('INSERT INTO quotes (id, design, qty, total, breakdown, name, phone, note, created_at, status) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(id, JSON.stringify(designParams(design)), quote.qty, quote.total, JSON.stringify(quote), name, phone, String(b.ghi_chu ?? '').slice(0, 300), now(), 'received');
      return { status: 201, body: { id, receipt_url: `${baseOf(c)}/quote/${id}` } };
    });
    return c.json(res.body, res.status);
  });

  app.get('/quote/:id', (c) => {
    const q = db.prepare('SELECT * FROM quotes WHERE id = ?').get(c.req.param('id').toUpperCase());
    if (!q) return wantsJson(c) ? c.json({ error: 'not_found' }, 404) : c.html(view.notFoundPage({ user: userOf(c) }), 404);
    const design = JSON.parse(q.design);
    if (wantsJson(c)) return c.json({ lap: '1.0', id: q.id, action: 'quote.request', state: 'committed', history: [{ state: 'committed', at: new Date(q.created_at).toISOString() }], result: { design: toWire('/tee', design), qty: q.qty, total: q.total }, links: { self: `${baseOf(c)}/quote/${q.id}` } });
    return c.html(view.quoteReceiptPage({ q, design, user: userOf(c), maskPhone }));
  });

  // ---------- Accounts (demo) ----------
  app.get('/account', (c) => {
    const user = userOf(c);
    const orders = user?.role === 'customer' ? db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY delivered_at DESC').all(user.id).map((o) => ({ ...o, items: JSON.parse(o.items).map((code) => VARIANT[code]) })) : [];
    return c.html(view.accountPage({ user, orders }));
  });
  app.post('/api/login', async (c) => {
    const bad = guard(c); if (bad) return bad;
    const b = await postBody(c);
    if (!limits.login.take(ipOf(c), now())) return c.text('Thử lại sau.', 429);
    const user = db.prepare('SELECT id FROM customers WHERE id = ?').get(String(b.user ?? ''));
    if (!user) return c.text('Không có tài khoản demo này.', 404);
    c.header('Set-Cookie', auth.cookieFor(user.id, now()));
    return c.redirect(user.id === 'owner' ? '/owner' : '/account', 303);
  });
  app.post('/api/logout', (c) => { const bad = guard(c); if (bad) return bad; c.header('Set-Cookie', auth.clearCookie); return c.redirect('/account', 303); });

  // exchange.request (propose, signed-in customers only)
  function evaluateExchange(user, f) {
    const issues = [];
    const order = user ? db.prepare('SELECT * FROM orders WHERE id = ?').get(String(f.don ?? '').toUpperCase()) : null;
    // Same answer for "no such order" and "someone else's order": never reveal other customers' orders.
    if (!order || order.customer_id !== user.id) { issues.push({ code: 'unknown_code', param: 'don', value: f.don, message: 'Không tìm thấy đơn này trong tài khoản của bạn.', suggestions: [{ label: 'Xem đơn của bạn', url: '/account' }] }); return { issues, ready: false }; }
    const items = JSON.parse(order.items);
    const from = findVariant(f.mon);
    if (!from || !items.includes(from.code)) { issues.push({ code: 'unknown_code', param: 'mon', value: f.mon, message: 'Món này không có trong đơn.' }); return { issues, ready: false }; }
    if (now() - order.delivered_at > SHOP.exchangeDays * DAY) issues.push({ code: 'policy_denied', param: 'don', value: order.id, message: `Đơn đã nhận quá ${SHOP.exchangeDays} ngày nên không đổi size được.` });
    const size = String(f.size ?? '').toUpperCase();
    const to = VARIANT[variantCode(from.product, from.color, size)];
    if (!to || to.code === from.code) issues.push({ code: 'invalid_param', param: 'size', value: f.size, message: `Chọn size khác size hiện tại (${from.size}). Có: ${sizesOf(PRODUCT[from.product]).filter((s) => s !== from.size).join(', ')}.` });
    const branch = BRANCH[String(f.cn ?? '').toUpperCase()] ? String(f.cn).toUpperCase() : null;
    if (!branch) issues.push({ code: 'missing_param', param: 'cn', message: 'Chọn chi nhánh nhận size mới.', suggestions: BRANCHES.map((b) => ({ label: b.name, url: `/exchange?order=${order.id}&item=${from.code}&size=${size}&branch=${b.code}` })) });
    const done = db.prepare("SELECT 1 FROM exchanges WHERE order_id = ? AND from_variant = ? AND status = 'requested'").get(order.id, from.code);
    if (done) issues.push({ code: 'conflict', param: 'mon', value: from.code, message: 'Món này đã có yêu cầu đổi size đang chờ.' });
    if (to && branch && avail(to.code, branch) < 1) {
      const others = BRANCHES.filter((b) => b.code !== branch && avail(to.code, b.code) > 0);
      issues.push({ code: 'unavailable', param: 'cn', value: branch, message: `Size ${size} đang hết tại ${BRANCH[branch].name}.`, suggestions: others.map((b) => ({ label: `Nhận tại ${b.name}`, url: `/exchange?order=${order.id}&item=${from.code}&size=${size}&branch=${b.code}` })) });
    }
    return { issues, ready: issues.length === 0, order, from, to, branch };
  }
  app.get('/exchange', (c) => {
    const user = userOf(c);
    const f = query(c);
    if (wantsJson(c)) {
      // Machine view: no order details at all, only whether sign-in is needed (no personal data, C-06).
      return c.json(resolution(c, { action: 'exchange.request', risk: 'R2', ready: false, issues: [{ code: 'needs_consent', message: 'Đổi size cần khách đăng nhập trên trang của shop. Hãy mở link này trong trình duyệt.' }], summary: 'Cần đăng nhập để xem đơn và đổi size.', commit: { via: 'page', consent: 'interactive' }, canonical: false }));
    }
    if (!user || user.role !== 'customer') return c.html(view.exchangePage({ user: null, ex: null, f }), 200);
    return c.html(view.exchangePage({ user, ex: evaluateExchange(user, f), f }));
  });
  app.post('/api/exchange', async (c) => {
    const bad = guard(c); if (bad) return bad;
    const user = userOf(c);
    if (!user || user.role !== 'customer') return c.json({ error: 'unauthorized', message: 'Cần đăng nhập.' }, 401);
    const b = await postBody(c);
    if (!limits.exchange.take(user.id, now())) return c.json({ error: 'rate_limited', message: 'Thử lại sau.' }, 429);
    const res = once(`exchange.request:${user.id}`, c.req.header('idempotency-key') ?? b.idem, () => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const ex = evaluateExchange(user, b);
        if (!ex.ready) { db.exec('ROLLBACK'); return { status: ex.order ? 409 : 404, body: { error: ex.issues[0].code, message: ex.issues.map((i) => i.message).join(' ') } }; }
        const id = newId('EXCH');
        db.prepare('INSERT INTO exchanges (id, order_id, customer_id, from_variant, to_variant, branch, status, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(id, ex.order.id, user.id, ex.from.code, ex.to.code, ex.branch, 'requested', now(), now() + 3 * DAY);
        db.exec('COMMIT');
        return { status: 201, body: { id, receipt_url: `${baseOf(c)}/exchange/${id}` } };
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    });
    return c.json(res.body, res.status);
  });
  app.get('/exchange/:id', (c) => {
    const user = userOf(c);
    const x = db.prepare('SELECT * FROM exchanges WHERE id = ?').get(c.req.param('id').toUpperCase());
    if (!x || !user || x.customer_id !== user.id) return wantsJson(c) ? c.json({ error: 'not_found' }, 404) : c.html(view.notFoundPage({ user }), 404);
    const state = x.expires_at <= now() ? 'expired' : x.status;
    if (wantsJson(c)) return c.json({ lap: '1.0', id: x.id, action: 'exchange.request', state: state === 'requested' ? 'committed' : state, history: [{ state: 'committed', at: new Date(x.created_at).toISOString() }], result: { from: x.from_variant, to: x.to_variant, branch: x.branch }, links: { self: `${baseOf(c)}/exchange/${x.id}` } });
    return c.html(view.exchangeReceiptPage({ x: { ...x, state, from: VARIANT[x.from_variant], to: VARIANT[x.to_variant] }, user }));
  });

  // ---------- Owner area (signed-in owner only; not part of the public manifest) ----------
  function ownerReport(size, branch) {
    const rows = [];
    for (const v of VARIANTS) {
      if (v.size !== size || avail(v.code, branch) > 0) continue;
      const elsewhere = BRANCHES.filter((b) => b.code !== branch).map((b) => ({ branch: b.code, qty: avail(v.code, b.code) })).filter((x) => x.qty > 0);
      if (elsewhere.length) rows.push({ variant: v, elsewhere });
    }
    return rows;
  }
  function ownerDraft(branch) {
    const full = [];
    for (const p of PRODUCTS) {
      if (CATEGORIES[p.cat].slot === 'accessory') continue;
      const sizes = sizesOf(p).filter((s) => ['S', 'M', 'L', 'XL'].includes(s));
      if (sizes.length < 3) continue;
      const color = p.colors.find((col) => sizes.every((s) => avail(variantCode(p.code, col, s), branch) > 0));
      if (color) full.push({ p, color, sizes });
      if (full.length === 3) break;
    }
    if (!full.length) return null;
    const b = BRANCH[branch];
    const title = `Đủ size tại ${b.name}: ${full.map((x) => x.p.name.toLowerCase()).join(', ')}`;
    const body = `Ghé nếp. ${b.name} (${b.address}) tuần này, ba mẫu dưới đây còn đủ size ${full[0].sizes.join(', ')}:\n\n${full.map((x, i) => `${i + 1}. ${x.p.name}, màu ${COLORS[x.color].name.toLowerCase()}, ${money(x.p.price)}. ${x.p.note}`).join('\n')}\n\nGiữ đồ miễn phí ${SHOP.holdHours} giờ để thử: nhắn trợ lý AI của bạn hoặc vào trang shop.`;
    return { title, body, products: full.map((x) => variantCode(x.p.code, x.color, 'M')) };
  }
  app.get('/owner', (c) => {
    const user = userOf(c);
    if (!user || user.role !== 'owner') return c.redirect('/account', 303);
    const qp = query(c);
    const f = { size: ['S', 'M', 'L', 'XL'].includes(qp.size) ? qp.size : 'M', cn: BRANCH[qp.cn] ? qp.cn : 'Q3', bai: BRANCH[qp.bai] ? qp.bai : '' };
    const drafts = db.prepare('SELECT * FROM drafts ORDER BY created_at DESC LIMIT 10').all();
    return c.html(view.ownerPage({ user, report: ownerReport(f.size, f.cn), f, draft: f.bai ? ownerDraft(f.bai) : null, drafts }));
  });
  app.post('/api/owner/draft', async (c) => {
    const bad = guard(c); if (bad) return bad;
    const user = userOf(c);
    if (!user || user.role !== 'owner') return c.json({ error: 'unauthorized', message: 'Chỉ chủ shop.' }, 401);
    const b = await postBody(c);
    const res = once('owner.draft', c.req.header('idempotency-key') ?? b.idem, () => {
      const d = BRANCH[b.bai] ? ownerDraft(b.bai) : null;
      if (!d) return { status: 422, body: { error: 'invalid_param', message: 'Chưa soạn được bài cho chi nhánh này.' } };
      const id = newId('DRAFT');
      db.prepare('INSERT INTO drafts (id, title, body, products, status, created_at) VALUES (?,?,?,?,?,?)').run(id, d.title, d.body, JSON.stringify(d.products), 'Nháp nội bộ (chưa kết nối kênh đăng)', now());
      return { status: 201, body: { id, receipt_url: `${baseOf(c)}/owner?post=${b.bai}` } };
    });
    return c.json(res.body, res.status);
  });

  // ---------- Ask box: rule-based, demo scenarios only ----------
  app.get('/ask', (c) => {
    const q = String(c.req.query('q') ?? '').slice(0, 300);
    return c.html(view.askPage({ q, understood: understand(q, linkFor(c)), user: userOf(c) }));
  });

  app.use('/*', serveStatic({ root: path.relative(process.cwd(), PUBLIC_DIR) || '.' }));
  app.notFound((c) => c.html(view.notFoundPage({ user: userOf(c) }), 404));
  app.onError((err, c) => { console.error(JSON.stringify({ t: new Date().toISOString(), event: 'error', message: err.message })); return c.json({ error: 'server_error', message: 'Có lỗi, thử lại sau.' }, 500); });

  app.db = db;
  return app;
}

/** Understand the demo scenarios in Vietnamese without a language model. Returns null when unsure. */
export function understand(q, link) {
  const t = q.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const branch = /quan ?3|q3/.test(t) ? 'Q3' : /quan ?1|q1/.test(t) ? 'Q1' : /thu duc/.test(t) ? 'TD' : 'Q3';
  const moneyMatch = /(\d[\d.,]*)\s*(k|nghin|ngan|000d|d|dong|trieu|tr)?/.exec(t.replace(/\b(12a3|08|32 ao)\b/g, ''));
  const budget = (() => {
    const m = /duoi\s*(\d[\d.,]*)\s*(k|nghin|ngan|trieu|tr)?/.exec(t);
    if (!m) return 0;
    const n = Number(m[1].replace(/[.,]/g, ''));
    return /trieu|tr/.test(m[2] ?? '') ? n * 1000000 : /k|nghin|ngan/.test(m[2] ?? '') || n < 10000 ? n * 1000 : n;
  })();
  void moneyMatch;
  if (/ao (lop|nhom|team|dong phuc)/.test(t)) {
    const cls = /\b(\d{1,2}[a-z]\d{0,2})\b/.exec(t)?.[1]?.toUpperCase() ?? '12A3';
    const num = /so (\d{1,3})/.exec(t)?.[1] ?? '';
    const qty = /(\d{1,3})\s*ao\b/.exec(t)?.[1] ?? '32';
    const base = /nen trang|ao trang/.test(t) ? 'white' : /navy/.test(t) ? 'navy' : 'black';
    const ink = /chu den/.test(t) ? 'black' : /chu vang/.test(t) ? 'mustard' : base === 'white' ? 'black' : 'white';
    const size = { nho: 'small', vua: 'medium', lon: 'large' }[/chu (nho|vua|lon)/.exec(t)?.[1]] ?? 'small';
    const design = { nen: base, chu: ink, truoc: cls, vt: /truoc nguc|nguc trai|nguc/.test(t) ? 'left-chest' : 'center-chest', co: size, sau: num, cosau: 'large' };
    return { text: `Áo ${cls}, nền ${COLORS[base].name.toLowerCase()}, chữ ${COLORS[ink].name.toLowerCase()} cỡ ${PRINT_SIZES[size].toLowerCase()} trước ngực${num ? `, số ${num} sau lưng` : ''}, báo giá ${qty} áo.`, url: link('/tee', {}, { ...design, sl: qty }), cta: 'Xem thiết kế và báo giá' };
  }
  if (/dam cuoi|tiec|phoi|dam hoi|di choi|hen ho|di lam/.test(t)) {
    const dip = /dam cuoi|tiec|dam hoi/.test(t) ? 'wedding' : /hen ho/.test(t) ? 'date' : /di lam/.test(t) ? 'work' : 'weekend';
    const co = /sneaker trang|giay trang/.test(t) ? 'white-sneakers' : /giay da/.test(t) ? 'leather-shoes' : '';
    const size = /size (s|m|l|xl)\b/.exec(t)?.[1]?.toUpperCase() ?? 'M';
    const kieu = /\bdam\b(?! cuoi| hoi)|vay/.test(t) ? 'dress' : '';
    return { text: `Phối đồ ${OCCASIONS[dip].toLowerCase()}${co ? `, đi cùng ${OWNED_ITEMS[co].name.toLowerCase()}` : ''}${budget ? `, dưới ${money(budget)}` : ''}, còn size ${size} tại ${BRANCH[branch].name}.`, url: link('/stylist', { dip, co, ngansach: budget || '', cn: branch, size, kieu }), cta: 'Xem các bộ phối' };
  }
  return null;
}
