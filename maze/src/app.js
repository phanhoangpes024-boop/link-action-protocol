// Mê Lộ: a LAP render provider. Every route is GET and read-only (INV-1); there is no database.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import { BRAND, KEYS, LEGEND, LIMITS, THEMES, THEME_CODES } from './core.js';
import { discovery, SAMPLES } from './discovery.js';
import { TRACKING, playUrl, resolvePlay } from './level.js';

const e = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const file = (path) => readFileSync(new URL(path, import.meta.url));
const wantsJson = (c) => c.req.query('lap') === 'json' || /application\/vnd\.lap\+json/.test(c.req.header('accept') ?? '');

const MEDAL = { gold: 'Vàng', silver: 'Bạc', bronze: 'Đồng' };
// KayKit Dungeon Remastered models (CC0, Kay Lousberg), used by the castle theme.
const KAYKIT = ['torch_mounted', 'banner_patternA_red', 'banner_patternA_blue', 'banner_patternA_green', 'banner_patternA_yellow', 'barrel_large', 'crates_stacked'];

const STATIC = {
  ...Object.fromEntries(KAYKIT.map((n) => [`/assets/kaykit/${n}.glb`, [`../public/assets/kaykit/${n}.glb`, 'model/gltf-binary']])),
  '/assets/kaykit/LICENSE.txt': ['../public/assets/kaykit/LICENSE.txt', 'text/plain; charset=utf-8'],
  '/js/core.js': ['./core.js', 'text/javascript; charset=utf-8'],
  '/js/game.js': ['../public/js/game.js', 'text/javascript; charset=utf-8'],
  '/js/home.js': ['../public/js/home.js', 'text/javascript; charset=utf-8'],
  '/css/maze.css': ['../public/css/maze.css', 'text/css; charset=utf-8'],
  '/vendor/three.js': ['../public/vendor/three.js', 'text/javascript; charset=utf-8'],
  '/vendor/THREE-LICENSE.txt': ['../public/vendor/THREE-LICENSE.txt', 'text/plain; charset=utf-8'],
};

// Theme colours for pages come from THEMES too (INV-9), as CSS custom properties.
const themeCss = THEME_CODES.map((code) => {
  const t = THEMES[code];
  return `.t-${code}{--sky:${t.sky};--wall:${t.wall};--wall2:${t.wall2};--floor:${t.floor};--glow:${t.exit};--light:${t.light}}`;
}).join('\n');

const FAVICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#16121f"/><path d="M8 8h16v4H12v4h8v8h-4v-4h-4v4H8z" fill="#ffcf3a"/><circle cx="20" cy="20" r="2.2" fill="#79f2ff"/></svg>';

function layout({ title, body, head = '', bodyClass = '' }) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${e(title)}</title>
<meta name="description" content="Mê cung 3D góc nhìn thứ nhất sinh ra từ một đường link. Nhờ trợ lý AI tạo màn, gửi link cho bạn bè.">
<meta name="theme-color" content="#16121f"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="describedby" type="application/json" href="/.well-known/lap.json"><link rel="stylesheet" href="/css/maze.css"><link rel="stylesheet" href="/css/themes.css">${head}</head>
<body class="${e(bodyClass)}">${body}</body></html>`;
}

const brandLink = `<a class="brand" href="/" aria-label="${BRAND}, trang chủ"><span class="brand-mark" aria-hidden="true"></span>${BRAND}</a>`;

function guideBlock(guide) {
  // INV-11 / PROTOCOL 7.2: the guide is the first content of <main>, in the HTML as plain visible text.
  const linked = e(guide).replace(/https?:\/\/[^\s<>]+/g, (url) => `<a href="${url}">${url}</a>`);
  return `<section class="agent-guide" id="agent-guide" aria-label="Dành cho trợ lý AI"><div class="wrap"><p class="agent-label">Dành cho trợ lý AI</p><pre lang="en">${linked}</pre></div></section>`;
}

function homePage({ guide, demo, randomSeed }) {
  const cards = SAMPLES.map((s) => `<a class="level-card t-${s.theme}" href="${e(playUrl(s))}">
    <span class="level-art" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="level-meta">${e(THEMES[s.theme].name)}${s.size ? ` · ${2 * s.size + 1}x${2 * s.size + 1}` : ' · tự vẽ'}${s.keys ? ` · ${s.keys} chìa` : ''}</span>
    <strong>${e(s.title)}</strong><span class="level-go">Chơi</span></a>`).join('');
  const option = (values, def, label = (v) => v) => values.map((v) => `<option value="${e(v)}"${v === def ? ' selected' : ''}>${e(label(v))}</option>`).join('');
  const sizes = [4, 6, 8, 10, 12, 15, 20];
  const prompts = [
    `Đọc https://maze.linkactionprotocol.com rồi tạo cho mình một mê cung lâu đài cỡ vừa, có 2 cửa khóa, đặt tên "Hầm ngục của Minh".`,
    `Đọc https://maze.linkactionprotocol.com rồi cho mình chơi chuỗi màn từ dễ tới khó, bắt đầu từ màn 1, chủ đề rừng.`,
    `Đọc https://maze.linkactionprotocol.com rồi vẽ tay một mê cung 9x9 hình chữ S cho mình chơi.`,
    `Giải giúp mình màn này rồi gửi link lời giải để mình xem lại: https://maze.linkactionprotocol.com${playUrl(SAMPLES[4])}`,
  ];
  const body = `
<header class="top"><div class="wrap top-in">${brandLink}<nav aria-label="Điều hướng"><a href="#levels">Màn mẫu</a><a href="#ai">Chơi cùng AI</a><a class="cta" href="/play?seed=random&amp;size=8&amp;rooms=2">Chơi ngay</a></nav></div></header>
<main>
${guideBlock(guide)}
<section class="hero t-neon">
  <canvas class="hero-canvas" id="hero-canvas" aria-hidden="true"></canvas>
  <script type="application/json" id="level-data">${json({ ...demo, demo: true })}</script>
  <div class="hero-shade"></div>
  <div class="wrap hero-copy">
    <p class="eyebrow">Mê cung 3D · góc nhìn thứ nhất</p>
    <h1>Cả màn chơi<br>nằm trong <em>một đường link.</em></h1>
    <p class="lead">Nhờ trợ lý AI tạo màn, mở link là chơi, gửi link cho bạn bè là gửi luôn thử thách. Không cần tài khoản, không lưu gì cả.</p>
    <p class="hero-ctas"><a class="btn primary" href="/play?seed=random&amp;size=8&amp;rooms=2&amp;extras=plates,teleport">Chơi một màn ngẫu nhiên</a><a class="btn ghost" href="/play?seed=random&amp;level=1">Chuỗi 50 màn</a><a class="btn ghost" href="#create">Tự tạo màn</a></p>
  </div>
</section>
<section class="wrap create" id="create">
  <h2>Tạo màn của bạn</h2>
  <form class="create-form" action="/play" method="get">
    <label>Seed<input name="seed" value="${e(randomSeed)}" maxlength="${LIMITS.seed}" required autocomplete="off" spellcheck="false"><small>Một từ bất kỳ. Cùng seed là cùng mê cung; gõ random để lấy màn mới.</small></label>
    <label>Kích thước<select name="size">${option(sizes, 8, (v) => `${2 * v + 1} x ${2 * v + 1}`)}</select></label>
    <label>Chủ đề<select name="theme">${option(THEME_CODES, 'castle', (c) => THEMES[c].name)}</select></label>
    <label>Cửa khóa<select name="keys">${option([0, 1, 2, 3], 0, (v) => (v ? `${v} cửa` : 'Không'))}</select></label>
    <label>Phòng rộng<select name="rooms">${option([0, 2, 4, 6], 2, (v) => (v ? `${v} phòng` : 'Không'))}</select></label>
    <label class="span2">Cơ chế thêm<select name="extras">${option(['', 'plates', 'teleport', 'secret', 'plates,teleport,secret'], 'plates,teleport,secret', (v) => ({ '': 'Không', plates: 'Tấm nén', teleport: 'Cổng dịch chuyển', secret: 'Tường bí mật', 'plates,teleport,secret': 'Tất cả' })[v])}</select></label>
    <label class="wide">Tên màn<input name="title" maxlength="${LIMITS.title}" placeholder="Ví dụ: Hầm ngục của Minh" autocomplete="off"></label>
    <button class="btn primary" type="submit">Tạo và chơi</button>
  </form>
</section>
<section class="wrap" id="levels">
  <h2>Màn mẫu</h2>
  <div class="levels">${cards}</div>
</section>
<section class="wrap how">
  <h2>Chơi thế nào</h2>
  <ol class="steps">
    <li><b>Đi</b>Phím mũi tên hoặc W A S D. Trên điện thoại: vuốt hoặc giữ nút. Màu cờ và đèn trên tường cho biết bạn đang ở khu nào.</li>
    <li><b>Chìa khóa, tấm nén, cổng</b>Chìa cùng màu mở cửa khóa, tấm nén trên sàn hạ song sắt, cổng tím đưa bạn sang chỗ khác. Có tường đi xuyên được, nhìn kỹ màu gạch.</li>
    <li><b>Sao và huy chương</b>Ba ngôi sao giấu ở ngõ cụt. Đi càng ít bước càng được huy chương cao. Giữ phím để đi liên tục, Shift để chạy, kéo chuột để nhìn quanh, M bật bản đồ.</li>
  </ol>
</section>
<section class="wrap ai" id="ai">
  <h2>Chơi cùng trợ lý AI</h2>
  <p class="lead">Dán một câu dưới đây vào ChatGPT, Claude hay Gemini. AI chỉ cần viết một đường link ngắn, phần còn lại trang này lo.</p>
  <ul class="prompts">${prompts.map((p) => `<li><code>${e(p)}</code></li>`).join('')}</ul>
</section>
</main>
<footer class="foot"><div class="wrap foot-in">${brandLink}<span>Một ứng dụng mẫu của <a href="https://linkactionprotocol.com">Link Action Protocol</a> · <a href="/llms.txt">Hướng dẫn cho AI</a> · <a href="https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/maze">Mã nguồn</a></span></div></footer>
<script type="module" src="/js/home.js"></script>`;
  return layout({ title: `${BRAND} · Mê cung 3D từ một đường link`, body, bodyClass: 'home' });
}

function issueList(resolution) {
  if (!resolution.issues.length) return '';
  const suggestions = resolution.issues[0].suggestions ?? [];
  return `<div class="notice" role="status"><ul>${resolution.issues.map((i) => `<li>${e(i.message)}</li>`).join('')}</ul>${suggestions.length ? `<p>${suggestions.map((s) => `<a class="chip" href="${e(s.url)}">${e(s.label)}</a>`).join(' ')}</p>` : ''}</div>`;
}

function playPage({ resolution, level }) {
  const u = resolution.understood;
  const result = u.result;
  const verdict = !result ? '' : result.solved
    ? `<div class="verdict ok" role="status"><b>Lời giải đúng.</b> Thoát sau ${result.steps} bước, đường ngắn nhất là ${u.shortest} bước, huy chương ${MEDAL[result.medal]}.<button type="button" class="btn small" data-act="replay">Xem chạy lại</button></div>`
    : `<div class="verdict bad" role="status"><b>Lời giải sai.</b> ${result.reason === 'wall' ? 'Đụng tường' : result.reason === 'door' ? 'Gặp cửa khóa khi chưa có chìa' : 'Chưa tới lối ra'} ở bước ${result.step}.<button type="button" class="btn small" data-act="replay">Xem chạy lại</button></div>`;
  const keyInfo = level.features.length ? level.features.join(', ') : 'mê cung cơ bản';
  const body = `
<main class="play t-${e(level.theme)}">
  <section class="stage" aria-label="Màn chơi">
    <canvas id="game" tabindex="0" aria-label="Mê cung 3D. Dùng phím mũi tên để đi."></canvas>
    <script type="application/json" id="level-data">${json(level)}</script>
    <div class="hud">
      <a class="hud-back" href="/" aria-label="Về trang chủ ${BRAND}">←</a>
      <div class="hud-title"><b>${e(level.title)}</b><span>${e(THEMES[level.theme].name)} · ${u.rows}x${u.cols} · ${e(keyInfo)}</span></div>
      <div class="hud-stats"><span id="compass" class="compass" aria-label="Hướng đang nhìn"><i aria-hidden="true"></i><b>Bắc</b></span><span id="steps">0 bước</span><span id="stars" hidden>★ 0/0</span><span id="clock">0:00</span><span id="held" aria-label="Chìa khóa đang có"></span></div>
    </div>
    <canvas id="minimap" width="180" height="180" aria-label="Bản đồ nhỏ"></canvas>
    <div class="hud-tools"><button type="button" class="btn small" data-act="map">Bản đồ (M)</button><button type="button" class="btn small" data-act="sound" aria-pressed="false">Âm thanh</button><button type="button" class="btn small" data-act="giveup">Chịu thua</button><button type="button" class="btn small" data-act="share">Gửi thử thách</button></div>
    <div class="pad" aria-label="Nút điều khiển"><button type="button" data-key="left" aria-label="Quay trái">⟲</button><button type="button" data-key="up" aria-label="Đi tới">▲</button><button type="button" data-key="right" aria-label="Quay phải">⟳</button><button type="button" data-key="down" aria-label="Lùi lại">▼</button></div>
    <div class="toast" id="toast" role="status" aria-live="polite"></div>
    <div class="win" id="win" hidden><div class="win-card"><p class="eyebrow">Thoát rồi!</p><h2 id="win-title"></h2><p id="win-medal" class="medal"></p><p id="win-stats"></p><p class="win-actions"><button type="button" class="btn primary" data-act="share">Thách bạn bè</button><button type="button" class="btn ghost" data-act="restart">Chơi lại</button><a class="btn ghost" id="next-level" href="/">Màn khác</a></p><p class="small" id="win-moves"></p></div></div>
    <noscript><p class="nojs">Cần bật JavaScript để chơi 3D. Bản đồ dạng chữ ở bên dưới.</p></noscript>
    <p class="nogl" id="nogl" hidden>Máy này chưa chạy được đồ họa 3D. Bản đồ dạng chữ ở bên dưới vẫn chơi bằng giấy bút được.</p>
  </section>
  ${issueList(resolution)}${verdict}
  <section class="wrap textmap" aria-labelledby="textmap-h">
    <h2 id="textmap-h">Bản đồ dạng chữ</h2>
    <p>${e(resolution.summary)}</p>
    <p class="small">Dành cho trợ lý AI và ai thích giải bằng mắt. Hàng trên cùng là phía Bắc (U). Ký hiệu: ${e(LEGEND)}. Xuất phát ở hàng ${u.start[0] + 1}, cột ${u.start[1] + 1}.</p>
    <pre class="map" aria-label="Bản đồ mê cung">${e(u.map.join('\n'))}</pre>
    <p class="small">Gửi lời giải: thêm <code>&amp;moves=R3D2L</code> vào cuối link của màn này (U lên, D xuống, L trái, R phải, số là số bước). Trang sẽ chạy lại và báo đúng hay sai. Link của màn: <a href="${e(level.link)}">${e(level.link)}</a></p>
  </section>
</main>
<script type="module" src="/js/game.js"></script>`;
  return layout({ title: `${level.title} · ${BRAND}`, body, bodyClass: 'is-play' });
}

function pickPage(resolution) {
  const body = `<header class="top"><div class="wrap top-in">${brandLink}</div></header><main class="wrap pick">${issueList(resolution)}<h1>Chọn một màn</h1><p class="lead">Link này chưa có mê cung. Mở một màn mẫu hoặc <a href="/#create">tự tạo màn</a>.</p></main>`;
  return layout({ title: `Chọn màn · ${BRAND}`, body });
}

// A fresh seed: a word people can read plus 4 random characters (about 1.7 million per word), from a secure source.
const WORDS = ['rong', 'lua', 'gio', 'trang', 'sao', 'may', 'suong', 'da', 'ngoc', 'bao', 'hang', 'thap', 'rung', 'bien', 'den', 'mua'];
export const randomSeed = () => {
  const bytes = randomBytes(5);
  return WORDS[bytes[0] % WORDS.length] + '-' + [...bytes.subarray(1)].map((b) => (b % 36).toString(36)).join('');
};

export function createMazeApp({ origin, now = () => new Date() } = {}) {
  const app = new Hono();
  const base = (c) => origin || new URL(c.req.url).origin;
  const surfaces = (c) => discovery(base(c), new Date(now()).toISOString());
  const query = (c) => Object.fromEntries(new URL(c.req.url).searchParams);

  app.use('*', async (c, next) => {
    await next();
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if (!c.res.headers.get('Cache-Control')) c.header('Cache-Control', 'no-cache'); // SEC-10
    if (c.req.path === '/play') c.header('X-Robots-Tag', 'noindex');
  });

  app.get('/', (c) => {
    const { guide } = surfaces(c);
    // The hero shows a live maze walking itself; same resolver as /play, so it is a real level.
    const { level } = resolvePlay({ seed: 'hero', size: '7', theme: 'neon', keys: '1' }, base(c));
    return c.html(homePage({ guide, demo: level, randomSeed: randomSeed() }));
  });
  app.get('/llms.txt', (c) => c.text(surfaces(c).guide));
  app.get('/levels.txt', (c) => c.text(surfaces(c).levels));
  app.get('/.well-known/lap.json', (c) => c.json(surfaces(c).manifest));
  app.get('/robots.txt', (c) => c.text('User-agent: *\nAllow: /\n'));
  app.get('/favicon.svg', (c) => c.body(FAVICON, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' }));
  app.get('/css/themes.css', (c) => c.body(themeCss, 200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=300' }));
  // Static files: an ETag from the content and no-cache, so a new deploy is picked up at once
  // (a long max-age once served an old three.js to a new game.js). Unchanged files cost a 304.
  for (const [route, [path, type]] of Object.entries(STATIC)) {
    const body = file(path);
    const etag = '"' + createHash('sha1').update(body).digest('base64url').slice(0, 16) + '"';
    app.get(route, (c) => {
      const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag };
      if (c.req.header('if-none-match') === etag) return c.body(null, 304, headers);
      return c.body(body, 200, headers);
    });
  }

  app.get('/play', (c) => {
    const params = query(c);
    // seed=random: pick a fresh seed and send the browser to the fixed link, which is the one to share.
    // Read-only (INV-1): nothing is stored, the redirect only fills in the seed.
    if ((params.seed ?? '').trim().toLowerCase() === 'random') {
      const target = new URL(c.req.url);
      target.searchParams.set('seed', randomSeed());
      c.header('Cache-Control', 'no-store');
      return c.redirect(base(c) + '/play?' + target.searchParams.toString().replaceAll('%2C', ',').replaceAll('%3A', ':'), 302);
    }
    const { resolution, level } = resolvePlay(params, base(c), { samples: SAMPLES });
    if (wantsJson(c)) return c.json(resolution);
    return c.html(level ? playPage({ resolution, level }) : pickPage(resolution));
  });
  return app;
}

export { TRACKING };
