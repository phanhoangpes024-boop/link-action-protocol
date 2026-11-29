// Nhà Mơ: a LAP render provider. Every route is GET and read-only (INV-1); plans live in links or in the visitor's
// own browser (localStorage), never on the server.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import { BRAND, ROOMS, ROOM_CODES } from './core.js';
import { SAMPLES, discovery, planUrl } from './discovery.js';
import { floorPlanSvg } from './drawing.js';
import { issuesHtml, panelsHtml } from './panels.js';
import { resolvePlan } from './resolve.js';

const e = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const wantsJson = (c) => c.req.query('lap') === 'json' || /application\/vnd\.lap\+json/.test(c.req.header('accept') ?? '');

const JS = 'text/javascript; charset=utf-8';
// Shared modules are served as they are, so the browser runs the same code as the server.
const STATIC = {
  '/js/core.js': ['./core.js', JS], '/js/drawing.js': ['./drawing.js', JS], '/js/discovery.js': ['./discovery.js', JS],
  '/js/resolve.js': ['./resolve.js', JS], '/js/panels.js': ['./panels.js', JS], '/js/roof.js': ['./roof.js', JS],
  '/js/page.js': ['../public/js/page.js', JS], '/js/view3d.js': ['../public/js/view3d.js', JS], '/js/paste.js': ['../public/js/paste.js', JS],
  '/css/house.css': ['../public/css/house.css', 'text/css; charset=utf-8'],
  '/vendor/three.js': ['../public/vendor/three.js', JS], '/vendor/THREE-LICENSE.txt': ['../public/vendor/THREE-LICENSE.txt', 'text/plain; charset=utf-8'],
};
const FAVICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1f3b33"/><path d="M6 16 16 7l10 9v10H6z" fill="#f2d49b"/><rect x="13" y="18" width="6" height="8" fill="#1f3b33"/></svg>';

function layout({ title, body, bodyClass = '' }) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title>
<meta name="description" content="Bản thiết kế nhà trong một đường link thành bản vẽ mặt bằng, mặt đứng và nhà 3D. Nhờ trợ lý AI đọc bản vẽ hoặc mô tả ngôi nhà.">
<meta name="theme-color" content="#1f3b33"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="describedby" type="application/json" href="/.well-known/lap.json"><link rel="stylesheet" href="/css/house.css"></head>
<body class="${e(bodyClass)}">${body}</body></html>`;
}
const top = `<header class="top"><div class="wrap top-in"><a class="brand" href="/" aria-label="${BRAND}, trang chủ"><span class="brand-mark" aria-hidden="true"></span>${BRAND}</a><nav aria-label="Điều hướng"><a href="/#samples">Nhà mẫu</a><a href="/#ai">Dùng với AI</a><a class="cta" href="/paste">Dán bản thiết kế</a></nav></div></header>`;
const foot = `<footer class="foot"><div class="wrap foot-in"><span>Bản vẽ và mô hình chỉ để tham khảo ý tưởng, không thay bản vẽ của kiến trúc sư, không dùng để thi công hay xin phép xây dựng.</span><span>Một ứng dụng mẫu của <a href="https://linkactionprotocol.com">Link Action Protocol</a> · <a href="/llms.txt">Hướng dẫn cho AI</a> · <a href="https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/house">Mã nguồn</a></span></div></footer>`;

function guideBlock(guide) {
  // INV-11 / PROTOCOL 7.2: the guide is the first content of <main>, in the HTML as plain visible text.
  const linked = e(guide).replace(/https?:\/\/[^\s<>]+/g, (url) => `<a href="${url}">${url}</a>`);
  return `<section class="agent-guide" aria-label="Dành cho trợ lý AI"><div class="wrap"><p class="agent-label">Dành cho trợ lý AI</p><pre lang="en">${linked}</pre></div></section>`;
}

function viewer(data) {
  // Tabs: 3D first; the drawings are in the HTML too, so they show without JavaScript and agents can read them.
  return `<section class="viewer">
  <div class="tabs" role="tablist" aria-label="Cách xem">
    <button type="button" role="tab" aria-selected="true" data-tab="3d">Nhà 3D</button><button type="button" role="tab" aria-selected="false" data-tab="plans">Mặt bằng</button><button type="button" role="tab" aria-selected="false" data-tab="elevation">Mặt đứng</button><button type="button" role="tab" aria-selected="false" data-tab="roof">Mái</button><button type="button" role="tab" aria-selected="false" data-tab="numbers">Số liệu</button><button type="button" role="tab" aria-selected="false" data-tab="text">Bản thiết kế</button>
  </div>
  <div class="panel panel-3d" data-panel="3d">
    <canvas id="house3d" aria-label="Ngôi nhà 3D. Kéo để xoay, cuộn để phóng to."></canvas>
    <div class="tools3d">
      <label>Tầng <select id="floor-pick"><option value="all">Cả nhà</option>${(data?.plan.floors ?? []).map((_, i) => `<option value="${i + 1}">Tầng ${i + 1}</option>`).join('')}</select></label>
      <label class="hour">Giờ <input type="range" id="hour-pick" min="5" max="21" step="0.5" value="10" aria-label="Giờ trong ngày"><output id="hour-out">10:00</output></label>
      <label class="check"><input type="checkbox" id="labels-pick" checked> Tên phòng</label>
      <button type="button" class="btn small" data-act="walk" aria-pressed="false">Đi trong nhà</button><button type="button" class="btn small" data-act="shot">Chụp ảnh</button><button type="button" class="btn small" data-act="gltf">Tải 3D (.glb)</button>
    </div>
    <div class="walkpad" id="walkpad" hidden><button type="button" data-walk="1" aria-label="Đi tới">▲</button><button type="button" data-walk="-1" aria-label="Lùi">▼</button><span>Kéo để nhìn quanh · phím mũi tên hoặc W A S D</span></div>
    <p class="nogl" id="nogl" hidden>Máy này chưa chạy được đồ họa 3D. Xem các tab Mặt bằng và Mặt đứng.</p>
  </div>
  <div class="panel" data-panel="plans" hidden>${data ? data.panels.plans : ''}</div>
  <div class="panel" data-panel="elevation" hidden>${data ? data.panels.elevation : ''}</div>
  <div class="panel" data-panel="roof" hidden>${data ? data.panels.roof : ''}</div>
  <div class="panel" data-panel="numbers" hidden>${data ? data.panels.numbers : ''}</div>
  <div class="panel" data-panel="text" hidden>${data ? data.panels.text : ''}</div>
</section>`;
}

function planPage(r) {
  const data = r.empty ? null : { plan: r.plan, panels: panelsHtml(r) };
  const title = r.plan.title || 'Ngôi nhà của bạn';
  const body = `${top}<main class="plan-page">
  <div class="wrap plan-head"><div><p class="eyebrow">${e(BRAND)}</p><h1 id="plan-title">${e(data ? title : 'Ngôi nhà của bạn')}</h1><p class="lead" id="plan-summary">${e(r.resolution.summary)}</p></div></div>
  <div class="wrap" id="plan-issues">${data ? issuesHtml(r.resolution) : ''}</div>
  <div class="wrap">${viewer(data)}</div>
  <div class="wrap empty" id="plan-empty" ${data ? 'hidden' : ''}><p>Link này chưa có bản thiết kế. Mở một <a href="/#samples">nhà mẫu</a> hoặc <a href="/paste">dán bản thiết kế</a>.</p></div>
  <script type="application/json" id="plan-data">${json(data ? { plan: r.plan, url: r.fixedUrl } : null)}</script>
</main>${foot}<script type="module" src="/js/page.js"></script>`;
  return layout({ title: `${title} · ${BRAND}`, body, bodyClass: 'is-plan' });
}

function homePage({ guide, hero }) {
  const cards = SAMPLES.map((s) => {
    const r = resolvePlan({ ...s.fields, title: s.title }, '');
    return `<a class="sample" href="${e(planUrl({ ...s.fields, title: s.title }))}"><span class="thumb">${floorPlanSvg(r.plan, 0, { width: 300 })}</span><strong>${e(s.title)}</strong><span>${e(s.note)}</span><span class="go">Xem nhà 3D</span></a>`;
  }).join('');
  const prompts = [
    'Đọc https://house.linkactionprotocol.com rồi dựng giúp mình nhà ống 3 tầng trên lô 5x20: tầng 1 gara, phòng khách, bếp; tầng 2 hai phòng ngủ có ban công; tầng 3 phòng thờ và sân thượng.',
    'Đọc https://house.linkactionprotocol.com. Đây là bản vẽ mặt bằng nhà mình (gửi kèm ảnh). Đọc kích thước từng phòng rồi dựng thành nhà 3D cho mình xem.',
    'Đọc https://house.linkactionprotocol.com rồi thiết kế một nhà vườn cấp 4 mái ngói trên lô 10x14, có 2 phòng ngủ và sân trước.',
  ];
  const body = `${top}<main>
${guideBlock(guide)}
<section class="hero">
  <canvas id="house3d" class="hero-canvas" aria-hidden="true"></canvas>
  <script type="application/json" id="plan-data">${json({ plan: hero.plan, url: hero.fixedUrl, demo: true })}</script>
  <div class="wrap hero-copy">
    <p class="eyebrow">Bản vẽ 2D · nhà 3D · từ một đường link</p>
    <h1>Đưa bản vẽ cho AI,<br><em>nhận lại ngôi nhà 3D.</em></h1>
    <p class="lead">Gửi ảnh mặt bằng hoặc tả ngôi nhà cho ChatGPT, Claude hay Gemini. AI viết một đường link; mở ra là có mặt bằng từng tầng, mặt đứng và nhà 3D để xoay xem. Không cần tài khoản.</p>
    <p class="hero-ctas"><a class="btn primary" href="${e(planUrl({ ...SAMPLES[0].fields, title: SAMPLES[0].title }))}">Xem nhà mẫu</a><a class="btn ghost" href="/paste">Dán bản thiết kế</a></p>
  </div>
</section>
<section class="wrap" id="samples"><h2>Nhà mẫu</h2><div class="samples">${cards}</div></section>
<section class="wrap" id="ai"><h2>Dùng với trợ lý AI</h2><p class="lead">Dán một câu dưới đây vào trợ lý AI. Muốn AI đọc bản vẽ thì gửi kèm ảnh mặt bằng, càng rõ số đo càng tốt.</p><ul class="prompts">${prompts.map((p) => `<li><code>${e(p)}</code></li>`).join('')}</ul></section>
<section class="wrap how"><h2>Mã phòng</h2><p class="lead">AI dùng các mã này trong link; trang hiện tên tiếng Việt.</p><ul class="codes">${ROOM_CODES.map((c) => `<li><code>${c}</code> ${e(ROOMS[c].name)}</li>`).join('')}</ul></section>
</main>${foot}<script type="module" src="/js/page.js"></script>`;
  return layout({ title: `${BRAND} · Bản vẽ nhà thành nhà 3D từ một đường link`, body, bodyClass: 'home' });
}

function pastePage() {
  const body = `${top}<main class="wrap paste-page">
  <p class="eyebrow">${e(BRAND)}</p><h1>Dán bản thiết kế</h1>
  <p class="lead">Dùng khi bản thiết kế quá dài để nằm trong một đường link. Dán các dòng <code>lot=...</code>, <code>f1=...</code>, <code>f2=...</code> mà AI đưa cho bạn (hoặc cả đường link). Bản thiết kế chỉ lưu trong trình duyệt này, không gửi lên máy chủ.</p>
  <form id="paste-form"><label for="paste-text">Bản thiết kế</label><textarea id="paste-text" rows="10" spellcheck="false" placeholder="lot=5x20&#10;f1=garage;living;stairs;kitchen;bath&#10;f2=bedroom;bath;stairs;bedroom;balcony&#10;roof=flat"></textarea>
  <p class="actions"><button class="btn primary" type="submit">Dựng nhà</button></p></form>
  <h2>Nhà đã lưu trên máy này</h2><ul class="saved" id="saved"><li class="muted">Chưa có.</li></ul>
</main>${foot}<script type="module" src="/js/paste.js"></script>`;
  return layout({ title: `Dán bản thiết kế · ${BRAND}`, body });
}

export function createHouseApp({ origin, now = () => new Date() } = {}) {
  const app = new Hono();
  const base = (c) => origin || new URL(c.req.url).origin;
  const surfaces = (c) => discovery(base(c), new Date(now()).toISOString());

  app.use('*', async (c, next) => {
    await next();
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if (!c.res.headers.get('Cache-Control')) c.header('Cache-Control', 'no-cache'); // SEC-10
    if (c.req.path === '/plan') c.header('X-Robots-Tag', 'noindex');
  });

  app.get('/', (c) => {
    const hero = resolvePlan({ ...SAMPLES[0].fields, title: SAMPLES[0].title }, base(c));
    return c.html(homePage({ guide: surfaces(c).guide, hero }));
  });
  app.get('/llms.txt', (c) => c.text(surfaces(c).guide));
  app.get('/examples.txt', (c) => c.text(surfaces(c).examples));
  app.get('/.well-known/lap.json', (c) => c.json(surfaces(c).manifest));
  app.get('/robots.txt', (c) => c.text('User-agent: *\nAllow: /\n'));
  app.get('/favicon.svg', (c) => c.body(FAVICON, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' }));
  app.get('/paste', (c) => c.html(pastePage()));
  // Static files: an ETag from the content and no-cache, so a deploy is picked up at once and unchanged files cost a 304.
  for (const [route, [path, type]] of Object.entries(STATIC)) {
    const body = readFileSync(new URL(path, import.meta.url));
    const etag = '"' + createHash('sha1').update(body).digest('base64url').slice(0, 16) + '"';
    app.get(route, (c) => {
      const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag };
      return c.req.header('if-none-match') === etag ? c.body(null, 304, headers) : c.body(body, 200, headers);
    });
  }
  app.get('/plan', (c) => {
    const r = resolvePlan(Object.fromEntries(new URL(c.req.url).searchParams), base(c));
    if (wantsJson(c)) return c.json(r.resolution);
    return c.html(planPage(r));
  });
  return app;
}
