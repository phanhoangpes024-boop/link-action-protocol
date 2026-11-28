// Server-rendered pages for the shop. Vietnamese interface, mobile first. Every value from a request or
// from a customer goes through e() before it reaches HTML.
import { SHOP, BRANCHES, COLORS, CATEGORIES, OCCASIONS, OWNED_ITEMS, TEE_PRICING } from './catalog-data.js';
import { PRODUCT, VARIANT, BRANCH, sizesOf, variantCode, colorName, describeVariant, money } from './catalog.js';
import { imageUrl, ownedImageUrl } from './images.js';

// An owned item: its photo with a "Có sẵn" tag when shop/public/img/owned/<key>.webp exists, otherwise a labelled box.
const ownedPic = (o) => { const src = ownedImageUrl(o); return src ? `<div class="owned-pic"><img src="${src}" alt="${e(OWNED_ITEMS[o].name)}" loading="lazy"><span class="owned-tag">Có sẵn</span></div>` : '<div class="owned-box">Có sẵn</div>'; };
import { MEASURES } from '../public/js/lib/size.js';
import { POSITIONS, PRINT_SIZES, teeSvg, designParams } from '../public/js/lib/tee.js';
import { toWire } from '../public/js/lib/wire.js';

export const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PALETTE = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, c.hex]));
export const fmtTime = (ms) => new Date(ms).toLocaleString('vi-VN', { timeZone: SHOP.timezone, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

// Logo: three pleats of folded cloth and a hand-drawn wordmark whose accents on "ế" are two small folds.
// Every stroke has pathLength 1, so CSS can write the letters on; logo.js plays it on touch, hover and focus.
const LOGO = '<a class="logo" href="/" aria-label="nếp., trang chủ"><svg class="logo-mark" viewBox="0 0 30 30" aria-hidden="true">'
  + '<polygon class="pl pl1" points="3,7 11,3 11,25 3,29"/><polygon class="pl pl2" points="11,3 19,7 19,29 11,25"/><polygon class="pl pl3" points="19,7 27,3 27,25 19,29"/>'
  + '</svg><svg class="logo-word" viewBox="0 0 104 58" aria-hidden="true">'
  + '<path class="lw lw-n" pathLength="1" d="M5 46V24M5 31C5 25 10 21.5 16 21.5S27 25 27 31V46"/>'
  + '<path class="lw lw-e" pathLength="1" d="M35 34H57C57 26.5 52 21.5 46 21.5C39 21.5 34.5 27 34.5 34S39 46.5 46 46.5C50.5 46.5 53.5 44.5 55.5 41.5"/>'
  + '<path class="lw lw-p" pathLength="1" d="M66 22V56M66 27C68 23.5 71.5 21.5 76 21.5C83 21.5 87.5 27 87.5 34S83 46.5 76 46.5C71.5 46.5 68 44.5 66 41"/>'
  + '<path class="lw-acc lw-hat" pathLength="1" d="M39.5 16.5L46 10L52.5 16.5"/>'
  + '<path class="lw-acc lw-acute" pathLength="1" d="M55 11L60.5 4.5"/>'
  + '<circle class="lw-dot" cx="97" cy="43" r="4.2"/>'
  + '</svg></a>';

export function layout({ title, body, user = null, description = SHOP.tagline, noindex = false, head = '', scripts = [] }) {
  const nav = [['/search', 'Mua sắm'], ['/stylist', 'Phối đồ'], ['/tee', 'Áo nhóm'], ['/branches', 'Chi nhánh']];
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)} · ${e(SHOP.name)}</title>
<meta name="description" content="${e(description)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="describedby" href="/.well-known/lap.json" type="application/json">
<link rel="alternate" type="text/plain" href="/llms.txt" title="Hướng dẫn cho trợ lý AI">
<link rel="stylesheet" href="/css/shop.css">
<link rel="stylesheet" href="/css/colors.css">
${head}
</head>
<body>
<div class="announce">${e(SHOP.announce)}</div>
<header class="nav"><div class="wrap nav-in">
  ${LOGO}
  <nav class="nav-links" aria-label="Danh mục chính">${nav.map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</nav>
  <a class="pill" href="/account">${user ? e(user.name) : 'Tài khoản'}</a>
</div>
<nav class="nav-mobile wrap" aria-label="Danh mục">${nav.map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</nav>
</header>
<main>${body}</main>
<footer class="foot"><div class="wrap foot-in">
  <div>${LOGO}<p class="muted small">${e(SHOP.tagline)}</p></div>
  <div class="foot-links"><a href="/branches">Chi nhánh</a><a href="/my-holds">Đồ đang giữ</a><a href="/for-ai">Dùng với trợ lý AI</a><a href="/.well-known/lap.json">LAP manifest</a></div>
  <p class="muted small">Cửa hàng demo của <a href="https://linkactionprotocol.com">Link Action Protocol</a>. Mã nguồn mở, tự do tải về và chỉnh sửa.</p>
</div></footer>
${['/js/logo.js', ...scripts].map((s) => `<script type="module" src="${s}"></script>`).join('')}
</body>
</html>`;
}

// Colors come from /css/colors.css (generated from the catalog), so no inline styles are needed (CSP).
const swatch = (c) => `<span class="sw c-${e(c)}" title="${e(colorName(c))}"></span>`;
const issuesBlock = (issues) => issues.length ? `<div class="issues">${issues.map((i) => `<div class="notice ${i.code === 'out_of_range' || i.code === 'value_updated' ? 'warn' : 'bad'}"><p>${e(i.message)}</p>${i.suggestions?.length ? `<ul>${i.suggestions.map((s) => `<li><a href="${e(s.url)}">${e(s.label)}</a></li>`).join('')}</ul>` : ''}</div>`).join('')}</div>` : '';

export function productCard(p, { color, note = '', href } = {}) {
  const c = p.colors.includes(color) ? color : p.colors[0];
  return `<article class="card">
  <a class="card-img" href="${e(href ?? `/product/${p.code}?color=${c}`)}"><img src="${imageUrl(p.code, c)}" alt="${e(p.name)} màu ${e(colorName(c).toLowerCase())}" loading="lazy"></a>
  <div class="card-body">
    <h3><a href="${e(href ?? `/product/${p.code}?color=${c}`)}">${e(p.name)}</a></h3>
    <p class="price">${money(p.price)}</p>
    <p class="swatches">${p.colors.map(swatch).join('')}</p>
    ${note ? `<p class="small muted">${note}</p>` : ''}
  </div>
</article>`;
}

// Plain-text guide for AI assistants, placed first in <main> so a page fetch reads it before anything else.
// Collapsed for people; the text is in the HTML either way.
const forAi = (brief) => `<section class="for-ai wrap" id="cho-tro-ly-ai" aria-label="Dành cho trợ lý AI"><details><summary>Dành cho trợ lý AI: đọc phần này để soạn link cho khách</summary><pre>${e(brief)}</pre></details></section>`;

export function homePage({ brief, featured, user }) {
  const body = `
${forAi(brief)}
<section class="hero"><div class="wrap hero-in">
  <div>
    <p class="eyebrow">Đồ mặc hằng ngày · ${BRANCHES.length} cửa hàng ở TP.HCM</p>
    <h1>Mặc gì cho dịp nào.<br><em>Phối sẵn, giữ để thử.</em></h1>
    <p class="lead">Kể nhu cầu, nếp. phối sẵn cả bộ còn đủ size ở cửa hàng gần bạn. Giữ miễn phí ${SHOP.holdHours} giờ, thử xong mới quyết.</p>
    <form class="ask" action="/ask" method="get" role="search">
      <label class="sr-only" for="ask">Bạn cần gì?</label>
      <input id="ask" name="q" maxlength="300" placeholder="Ví dụ: thứ Bảy đi đám cưới ngoài trời, có sneaker trắng, dưới 900k, ở Quận 3">
      <button class="btn">Hỏi</button>
    </form>
    <p class="small muted">Ô này hiểu vài tình huống mẫu. Muốn trò chuyện tự nhiên hơn, <a href="/for-ai">dùng trợ lý AI của bạn</a>.</p>
  </div>
  <div class="hero-art" aria-hidden="true">${featured.slice(0, 3).map((f) => `<img src="${imageUrl(f.code, f.colors[0])}" alt="">`).join('')}</div>
</div></section>

<section class="wrap entries">
  <a class="entry" href="/search"><span class="eyebrow">Mua sắm</span><strong>Tìm theo nhu cầu, size, chi nhánh</strong><span class="muted">Hết size thì có món thay thế, nói rõ khác ở đâu.</span></a>
  <a class="entry" href="/stylist"><span class="eyebrow">Phối đồ</span><strong>Phối cả bộ cho một dịp</strong><span class="muted">Tính cả món bạn có sẵn, trong ngân sách của bạn.</span></a>
  <a class="entry" href="/tee"><span class="eyebrow">Áo nhóm</span><strong>Thiết kế áo lớp, áo team</strong><span class="muted">Xem mặt trước, mặt sau ngay, báo giá theo số lượng.</span></a>
</section>

<section class="wrap section">
  <div class="section-head"><p class="eyebrow">Đang có ở cửa hàng</p><h2>Món <em>dễ phối</em> tuần này</h2></div>
  <div class="grid">${featured.map((p) => productCard(p)).join('')}</div>
  <p><a class="btn ghost" href="/search">Xem tất cả</a></p>
</section>

<section class="trust"><div class="wrap trust-in">
  <div><strong>Giữ miễn phí ${SHOP.holdHours} giờ</strong><span>Giữ trọn bộ hoặc không giữ gì</span></div>
  <div><strong>So size bằng cm</strong><span>Theo bảng đo riêng từng mẫu</span></div>
  <div><strong>Đổi size ${SHOP.exchangeDays} ngày</strong><span>Còn hàng là đổi tại cửa hàng</span></div>
  <div><strong>Dùng với trợ lý AI</strong><span>Trợ lý chuẩn bị, bạn xác nhận</span></div>
</div></section>`;
  return layout({ title: 'Đồ mặc hằng ngày, phối sẵn cho từng dịp', body, user });
}

export function searchPage({ f, results, user, alternativesFor }) {
  const opt = (obj, sel, label) => `<option value="">${label}</option>${Object.entries(obj).map(([k, v]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${e(typeof v === 'string' ? v : v.name)}</option>`).join('')}`;
  const branchName = f.cn ? BRANCH[f.cn]?.name : '';
  const cards = results.map((r) => {
    const p = r.product;
    if (r.available) {
      // Sizes in stock per branch and color, with the color code an item code needs (people and agents read the same card).
      const byBranch = new Map();
      for (const s of r.inStock) {
        const v = VARIANT[s.variant];
        const colors = byBranch.get(s.branch) ?? new Map();
        colors.set(v.color, [...(colors.get(v.color) ?? []), v.size]);
        byBranch.set(s.branch, colors);
      }
      const at = [...byBranch].map(([b, colors]) => `<b>${e(BRANCH[b].name)}</b>: ${[...colors].map(([c, sizes]) => `${e(colorName(c).toLowerCase())} <code>${e(c)}</code> ${e(sizes.join(' '))}`).join('; ')}`).join('<br>');
      return productCard(p, { color: p.colors.includes(f.mau) ? f.mau : VARIANT[r.inStock[0].variant].color, note: `Còn size:<br>${at}` });
    }
    const alts = alternativesFor(p);
    return productCard(p, { color: f.mau || p.colors[0], note: `<b>Hết ${f.size ? `size ${e(f.size)}` : 'hàng'}${branchName ? ` tại ${e(branchName)}` : ''}.</b>${alts.length ? ` Thay thế: ${alts.map((a) => `<a href="/product/${a.variant.product}?color=${a.variant.color}">${e(describeVariant(a.variant))}</a> (${e(a.diff)})`).join('; ')}` : ''}` });
  }).join('');
  const body = `
<section class="wrap section">
  <p class="eyebrow">Mua sắm</p><h1>Tìm đồ</h1>
  <form class="filters" method="get" action="/search">
    <input name="q" value="${e(f.q)}" placeholder="Bạn tìm gì? Ví dụ: sơ mi linen" aria-label="Từ khóa">
    <select name="category" aria-label="Loại">${opt(CATEGORIES, f.loai, 'Mọi loại')}</select>
    <select name="color" aria-label="Màu">${opt(COLORS, f.mau, 'Mọi màu')}</select>
    <select name="size" aria-label="Size"><option value="">Mọi size</option>${['S', 'M', 'L', 'XL'].map((s) => `<option${f.size === s ? ' selected' : ''}>${s}</option>`).join('')}</select>
    <select name="max_price" aria-label="Giá tối đa"><option value="">Mọi giá</option>${[300000, 400000, 500000, 700000].map((g) => `<option value="${g}"${Number(f.gia) === g ? ' selected' : ''}>Dưới ${money(g)}</option>`).join('')}</select>
    <select name="branch" aria-label="Chi nhánh">${opt(Object.fromEntries(BRANCHES.map((b) => [b.code, b.name])), f.cn, 'Mọi chi nhánh')}</select>
    <select name="occasion" aria-label="Dịp">${opt(OCCASIONS, f.dip, 'Mọi dịp')}</select>
    <button class="btn">Lọc</button>
  </form>
  <p class="muted">${results.length} mẫu${results.some((r) => !r.available) ? `, ${results.filter((r) => !r.available).length} mẫu đang hết theo lựa chọn của bạn` : ''}.</p>
  <div class="grid">${cards || '<p>Chưa có mẫu nào khớp. Thử bỏ bớt bộ lọc.</p>'}</div>
</section>`;
  return layout({ title: 'Tìm đồ', body, user });
}

export function productPage({ p, color, stockOf, user, jsonLd }) {
  const sizes = sizesOf(p);
  const hasChart = Object.values(p.chart).some((r) => Object.keys(r).length);
  // INV-9: the stock cells and the native form share the catalog variant identity.
  const variants = sizes.map((size) => VARIANT[variantCode(p.code, color, size)]);
  const rows = variants.map(({ code, size }) => {
    const cells = BRANCHES.map((branch) => {
      const count = stockOf(code, branch.code);
      if (!count) return '<td class="out">hết</td>';
      return `<td>còn ${count} · <a href="/hold?items=${e(code)}&amp;branch=${e(branch.code)}">Giữ size ${e(size)} tại ${e(branch.name)}</a></td>`;
    });
    return `<tr><th scope="row">${e(size)}<br><small>${e(code)}</small></th>${cells.join('')}</tr>`;
  }).join('');
  const chartKeys = hasChart ? Object.keys(Object.values(p.chart)[0]) : [];
  const labels = { chest: 'Ngang ngực (đặt phẳng)', length: 'Dài áo', waist: 'Ngang eo (đặt phẳng)' };
  const body = `
<section class="wrap section product">
  <p class="crumb"><a href="/search">Mua sắm</a> / <a href="/search?category=${p.cat}">${e(CATEGORIES[p.cat].name)}</a></p>
  <div class="product-in">
    <div class="product-img"><img src="${imageUrl(p.code, color)}" alt="${e(p.name)} màu ${e(colorName(color).toLowerCase())}"></div>
    <div>
      <h1>${e(p.name)}</h1>
      <p class="price big">${money(p.price)}</p>
      <p>${e(p.note)}</p>
      <p class="small muted">Chất liệu: ${e(p.material)} · Dáng: ${e(p.fit)}</p>
      <p class="swatches">${p.colors.map((c) => `<a href="/product/${p.code}?color=${c}" class="sw-link${c === color ? ' on' : ''}">${swatch(c)} ${e(colorName(c))}</a>`).join('')}</p>
      <form class="hold-form" method="get" action="/hold">
        <label>Size <select name="items" id="size-chon">${variants.map((v) => `<option value="${e(v.code)}">${e(v.size)}</option>`).join('')}</select></label>
        <label>Chi nhánh <select name="branch">${BRANCHES.map((b) => `<option value="${b.code}">${e(b.name)}</option>`).join('')}</select></label>
        <button class="btn">Giữ để thử, miễn phí</button>
      </form>
      ${hasChart ? `<p><a href="/size?product=${p.code}">So size với áo bạn đang mặc vừa</a></p>` : ''}
    </div>
  </div>
  <h2>Tồn kho màu ${e(colorName(color).toLowerCase())}</h2>
  <div class="table-wrap"><table class="tbl"><thead><tr><th>Size</th>${BRANCHES.map((b) => `<th>${e(b.name)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
  ${hasChart ? `<h2>Bảng đo (cm)</h2><div class="table-wrap"><table class="tbl"><thead><tr><th>Size</th>${chartKeys.map((k) => `<th>${labels[k] ?? k}</th>`).join('')}</tr></thead><tbody>${sizes.map((s) => `<tr><th>${s}</th>${chartKeys.map((k) => `<td>${p.chart[s][k]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
</section>
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`;
  return layout({ title: p.name, body, user, description: p.note });
}

export function stylistPage({ f, result, user, link }) {
  const opt = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${e(typeof v === 'string' ? v : v.name)}</option>`).join('');
  const sets = result ? result.sets.map((s, i) => {
    const url = link('/outfit', { mon: s.variants.map((v) => v.code).join(','), co: f.co, cn: f.cn, ngansach: f.ngansach });
    return `<article class="set">
      <h3>Bộ ${i + 1} · ${money(s.total)}</h3>
      <div class="set-items">${s.variants.map((v) => `<figure><img src="${imageUrl(v.product, v.color)}" alt="${e(describeVariant(v))}"><figcaption>${e(PRODUCT[v.product].name)}<br><span class="muted small">${e(colorName(v.color))}, size ${e(v.size)}, ${money(v.price)}</span></figcaption></figure>`).join('')}
      ${result.owned.map((o) => `<figure class="owned">${ownedPic(o)}<figcaption>${e(OWNED_ITEMS[o].name)}<br><span class="muted small">không tính tiền</span></figcaption></figure>`).join('')}</div>
      <a class="btn" href="${e(url)}">Xem chi tiết bộ này</a>
    </article>`;
  }).join('') : '';
  const body = `
<section class="wrap section">
  <p class="eyebrow">Phối đồ</p><h1>Phối cả bộ <em>cho một dịp</em></h1>
  <form class="filters" method="get" action="/stylist">
    <select name="occasion" aria-label="Dịp">${opt(OCCASIONS, f.dip)}</select>
    <select name="owned" aria-label="Món có sẵn"><option value="">Không có món sẵn</option>${opt(Object.fromEntries(Object.entries(OWNED_ITEMS).map(([k, o]) => [k, o.name])), f.co)}</select>
    <input name="budget" inputmode="numeric" value="${e(f.ngansach)}" placeholder="Ngân sách, ví dụ 900000" aria-label="Ngân sách">
    <select name="branch" aria-label="Chi nhánh">${opt(Object.fromEntries(BRANCHES.map((b) => [b.code, b.name])), f.cn)}</select>
    <select name="size" aria-label="Size">${['S', 'M', 'L', 'XL'].map((s) => `<option${f.size === s ? ' selected' : ''}>${s}</option>`).join('')}</select>
    <select name="style" aria-label="Kiểu"><option value="">Đồ rời hoặc đầm</option><option value="separates"${f.kieu === 'separates' ? ' selected' : ''}>Đồ rời</option><option value="dress"${f.kieu === 'dress' ? ' selected' : ''}>Đầm</option></select>
    <button class="btn">Phối cho tôi</button>
  </form>
  ${result ? (result.sets.length ? `<p class="muted">Phối từ hàng còn đủ size ${e(result.size)} tại ${e(BRANCH[result.branch]?.name ?? '')}${result.budget ? `, mỗi bộ không quá ${money(result.budget)}` : ''}.</p><div class="sets">${sets}</div>` : '<div class="notice warn"><p>Chưa ghép được bộ nào khớp hết điều kiện. Thử tăng ngân sách, đổi size hoặc chi nhánh.</p></div>') : ''}
  <p class="small muted">Chưa biết size? <a href="/size?product=SM01">So với áo bạn đang mặc vừa</a>.</p>
</section>`;
  return layout({ title: 'Phối đồ', body, user });
}

export function outfitPage({ ev, f, user, link }) {
  if (ev.missingItems) {
    return layout({ title: 'Kiểm tra bộ đồ', user, noindex: true, body: `
<section class="wrap section narrow">
  <h1>Kiểm tra bộ đồ</h1>
  ${issuesBlock(ev.issues)}
</section>` });
  }
  const lines = ev.items.map((l) => {
    const p = PRODUCT[l.variant.product];
    return `<article class="line">
      <img src="${imageUrl(p.code, l.variant.color)}" alt="${e(describeVariant(l.variant))}">
      <div>
        <h3>${e(p.name)}</h3>
        <p class="small">${swatch(l.variant.color)} ${e(colorName(l.variant.color))} · size ${e(l.variant.size)}${l.qty > 1 ? ` · ${l.qty} cái` : ''} · <b>${money(l.variant.price * l.qty)}</b></p>
        <p class="small muted">${e(l.reason)}</p>
        <p class="small">${ev.branch ? `${e(BRANCH[ev.branch].name)}: ${l.stock[ev.branch] ? `còn ${l.stock[ev.branch]}` : '<b>hết</b>'}` : ''}${l.swaps.length ? ` · Đổi sang màu tối hơn: ${l.swaps.map((s) => `<a href="${e(s.url)}">${e(s.label)}</a>`).join(', ')}` : ''}${Object.values(p.chart)[0]?.chest || Object.values(p.chart)[0]?.waist ? ` · <a href="/size?product=${p.code}">so size</a>` : ''}</p>
      </div>
    </article>`;
  }).join('');
  const owned = ev.owned.map((o) => `<article class="line owned">${ownedPic(o)}<div><h3>${e(OWNED_ITEMS[o].name)}</h3><p class="small muted">${e(OWNED_ITEMS[o].note)} Không tính tiền, không giữ.</p></div></article>`).join('');
  const body = `
<section class="wrap section">
  <p class="eyebrow">Bộ phối</p><h1>${ev.partial ? 'Tạm tính các dòng hợp lệ' : 'Cả bộ'} <em>${money(ev.total)}</em></h1>
  ${ev.budget && !ev.partial ? `<p class="${ev.total <= ev.budget ? 'ok-text' : 'bad-text'}">${ev.total <= ev.budget ? `Trong ngân sách ${money(ev.budget)}, còn dư ${money(ev.budget - ev.total)}.` : `Vượt ngân sách ${money(ev.budget)}.`}</p>` : ''}
  ${issuesBlock(ev.issues)}
  <div class="lines">${lines}${owned}</div>
  <p>${ev.fullAt.length ? `Còn đủ cả bộ tại: <b>${ev.fullAt.map((c) => e(BRANCH[c].name)).join(', ')}</b>.` : ev.partial ? 'Cần sửa các dòng lỗi để kiểm tra cả bộ.' : 'Chưa chi nhánh nào còn đủ cả bộ.'}</p>
  ${ev.holdUrl && ev.fullAt.length ? `<a class="btn" href="${e(ev.holdUrl)}">Giữ cả bộ tại ${e(BRANCH[ev.branch || ev.fullAt[0]].name)}, miễn phí</a>` : ''}
  <p class="small muted">Muốn đổi một món? Bấm màu tối hơn ở món đó, các món còn lại giữ nguyên. <a href="${e(link('/stylist', { dip: 'wedding', co: f.co, cn: ev.branch || f.cn, ngansach: f.ngansach }))}">Phối lại từ đầu</a></p>
</section>`;
  return layout({ title: 'Bộ phối', body, user, noindex: true });
}

export function sizePage({ p, user }) {
  const opts = Object.entries(MEASURES).filter(([, m]) => Object.values(p.chart)[0]?.[m.dim] !== undefined);
  const body = `
<section class="wrap section">
  <p class="eyebrow">So size</p><h1>${e(p.name)}</h1>
  <p class="muted">Cách chính xác nhất: lấy một món bạn đang mặc vừa, đặt phẳng, ${Object.values(p.chart)[0]?.chest !== undefined ? 'đo ngang từ nách bên này sang nách bên kia' : 'đo ngang cạp quần từ mép này sang mép kia'}. Mọi phép tính chạy ngay trên máy bạn, không gửi đi đâu.</p>
  <form id="size-form" class="filters">
    <select id="measure" aria-label="Loại số đo">${opts.map(([k, m]) => `<option value="${k}">${e(m.label)}</option>`).join('')}</select>
    <input id="cm" inputmode="decimal" placeholder="Số đo, cm" aria-label="Số đo bằng cm">
    <button class="btn">So</button>
  </form>
  <div id="size-result" aria-live="polite"></div>
  <script type="application/json" id="size-data">${JSON.stringify({ code: p.code, chart: p.chart, ease: p.ease }).replace(/</g, '\\u003c')}</script>
  <p><a href="/product/${p.code}">Quay lại ${e(p.name)}</a></p>
</section>`;
  return layout({ title: `So size ${p.name}`, body, user, noindex: true, scripts: ['/js/size.js'] });
}

export function holdPage({ ev, f, user, nowMs, link }) {
  const expires = nowMs + SHOP.holdHours * 3600000;
  const lines = ev.items.map((i) => `<li><img src="${imageUrl(i.variant.product, i.variant.color)}" alt=""><span>${e(describeVariant(i.variant))}${i.qty > 1 ? ` × ${i.qty}` : ''}</span><b>${money(i.variant.price * i.qty)}</b></li>`).join('');
  const body = `
<section class="wrap section narrow">
  <p class="eyebrow">Giữ đồ để thử</p><h1>${ev.ready ? `Giữ ${ev.items.reduce((n, i) => n + i.qty, 0)} món tại <em>${e(BRANCH[ev.branch].name)}</em>` : 'Xem lại yêu cầu giữ đồ'}</h1>
  ${issuesBlock(ev.issues)}
  ${ev.items.length ? `<ul class="hold-lines">${lines}</ul><p class="total">${ev.partial ? 'Tạm tính các dòng hợp lệ' : 'Tổng giá trị'} <b>${money(ev.total)}</b> · giữ <b>miễn phí</b>, chưa phải trả gì.</p>` : ''}
  ${ev.ready ? `<div class="notice info"><p>Giữ tại <b>${e(BRANCH[ev.branch].name)}</b>, ${e(BRANCH[ev.branch].address)}. Hết giữ lúc <b>${fmtTime(expires)}</b> (${SHOP.holdHours} giờ sau khi xác nhận).${ev.fitting ? ` Hẹn thử lúc <b>${fmtTime(ev.fitting)}</b>.` : ''} Giữ trọn bộ: nếu một món vừa hết, chưa món nào được giữ.</p></div>
  <form id="hold-form" class="form" method="post" action="/api/hold" data-kind="hold">
    <input type="hidden" name="items" value="${e(f.mon)}"><input type="hidden" name="branch" value="${e(ev.branch)}"><input type="hidden" name="time" value="${e(f.gio ?? '')}">
    <input type="hidden" name="seen_version" value="${e(ev.version)}"><input type="hidden" name="idempotency_key" value="">
    <label for="name">Tên người đến thử</label><input id="name" name="name" maxlength="60" required autocomplete="name">
    <label for="phone">Số điện thoại để cửa hàng nhắn khi đồ sẵn sàng</label><input id="phone" name="phone" inputmode="tel" maxlength="15" required autocomplete="tel">
    <p class="prefill-note" hidden>Đã điền sẵn từ đường link, vui lòng kiểm tra lại.</p>
    <div class="form-error notice bad" hidden role="alert"></div>
    <button class="btn block">Giữ ${ev.items.reduce((n, i) => n + i.qty, 0)} món tại ${e(BRANCH[ev.branch].name)}</button>
  </form>` : ''}
  <p class="small muted"><a href="${e(link('/outfit', { mon: f.mon, cn: f.cn }))}">Xem lại bộ phối</a></p>
</section>`;
  return layout({ title: 'Giữ đồ để thử', body, user, noindex: true, scripts: ['/js/commit.js'] });
}

const STATE_TEXT = { committed: ['Đang giữ', 'ok'], cancelled: ['Đã hủy', 'info'], expired: ['Đã hết hạn giữ', 'warn'] };

export function holdReceiptPage({ h, state, user, nowMs, maskPhone }) {
  const [label, cls] = STATE_TEXT[state];
  const body = `
<section class="wrap section narrow">
  <p class="eyebrow">Biên nhận giữ đồ · ${e(h.id)}</p><h1><em>${label}</em></h1>
  <div class="notice ${cls}"><p>Chi nhánh <b>${e(BRANCH[h.branch].name)}</b>, ${e(BRANCH[h.branch].address)}.
  ${state === 'committed' ? `Giữ đến <b>${fmtTime(h.expires_at)}</b>.` : state === 'expired' ? `Đã hết hạn lúc ${fmtTime(h.expires_at)}, đồ đã trở lại kệ.` : `Đã hủy lúc ${fmtTime(h.cancelled_at)}, đồ đã trở lại kệ.`}
  ${h.fitting_at ? ` Hẹn thử lúc ${fmtTime(h.fitting_at)}.` : ''}</p></div>
  <ul class="hold-lines">${h.items.map((i) => `<li><img src="${imageUrl(i.variant.product, i.variant.color)}" alt=""><span>${e(describeVariant(i.variant))}${i.qty > 1 ? ` × ${i.qty}` : ''}</span><b>${money(i.variant.price * i.qty)}</b></li>`).join('')}</ul>
  <p class="total">Tổng giá trị ${money(h.total)} · người thử: ${e(h.name)} · ${e(maskPhone(h.phone))}</p>
  ${state === 'committed' ? `<a class="btn ghost" href="/hold/cancel?id=${e(h.id)}">Hủy giữ đồ</a>` : ''}
  <p class="small muted">Lưu đường link này để xem lại. Trạng thái luôn tính theo giờ của cửa hàng.</p>
</section>
<div id="receipt-id" data-hold="${e(h.id)}" hidden></div>
<script type="module" src="/js/remember.js"></script>`;
  return layout({ title: `Biên nhận ${h.id}`, body, user, noindex: true });
}

export function cancelPage({ h, state, user }) {
  const body = `
<section class="wrap section narrow">
  <p class="eyebrow">Hủy giữ đồ</p>
  ${!h ? `<h1>Không tìm thấy mã giữ đồ</h1><div class="notice bad"><p>Mã này không có hoặc đã nhập sai. Mã có dạng HOLD-XXXXXXXX trên biên nhận.</p><ul><li><a href="/my-holds">Xem đồ đang giữ trên máy này</a></li></ul></div>`
    : state !== 'committed' ? `<h1>Không cần hủy</h1><div class="notice info"><p>Mã ${e(h.id)} ${STATE_TEXT[state][0].toLowerCase()}.</p><ul><li><a href="/hold/${e(h.id)}">Xem biên nhận</a></li></ul></div>`
    : `<h1>Hủy giữ <em>${h.items.length} món</em>?</h1><p>Đồ sẽ trở lại kệ tại ${e(BRANCH[h.branch].name)} ngay sau khi bạn xác nhận.</p>
      <form id="cancel-form" class="form" method="post" action="/api/hold/${e(h.id)}/cancel" data-kind="cancel"><input type="hidden" name="idempotency_key" value=""><div class="form-error notice bad" hidden role="alert"></div><button class="btn block">Hủy giữ ${e(h.id)}</button></form>`}
</section>`;
  return layout({ title: 'Hủy giữ đồ', body, user, noindex: true, scripts: ['/js/commit.js'] });
}

export function myHoldsPage({ user }) {
  const body = `<section class="wrap section narrow"><p class="eyebrow">Đồ đang giữ</p><h1>Trên máy này</h1><p class="muted">Các biên nhận bạn đã mở trên trình duyệt này. Danh sách chỉ lưu trong máy bạn.</p><ul id="my-holds" class="list"><li class="muted">Chưa có biên nhận nào.</li></ul></section>`;
  return layout({ title: 'Đồ đang giữ', body, user, noindex: true, scripts: ['/js/remember.js'] });
}

export function teePage({ user }) {
  const opt = (list, names) => list.map((k) => `<option value="${k}">${e(names[k] ?? k)}</option>`).join('');
  const colorNames = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, c.name]));
  const body = `
<section class="wrap section">
  <p class="eyebrow">Áo nhóm</p><h1>Thiết kế <em>áo lớp, áo team</em></h1>
  <div class="tee-in">
    <div class="tee-previews"><figure><div id="tee-front" class="tee-svg"></div><figcaption>Mặt trước</figcaption></figure><figure><div id="tee-back" class="tee-svg"></div><figcaption>Mặt sau</figcaption></figure></div>
    <form id="tee-form" class="form">
      <label>Màu áo <select name="shirt_color">${opt(TEE_PRICING.baseColors, colorNames)}</select></label>
      <label>Màu chữ <select name="text_color">${opt(TEE_PRICING.textColors, colorNames)}</select></label>
      <label>Chữ mặt trước <input name="front_text" maxlength="${TEE_PRICING.maxText}"></label>
      <label>Vị trí <select name="position">${opt(Object.keys(POSITIONS), POSITIONS)}</select></label>
      <label>Cỡ chữ trước <select name="front_size">${opt(Object.keys(PRINT_SIZES), PRINT_SIZES)}</select></label>
      <label>Chữ mặt sau <input name="back_text" maxlength="${TEE_PRICING.maxText}"></label>
      <label>Cỡ chữ sau <select name="back_size">${opt(Object.keys(PRINT_SIZES), PRINT_SIZES)}</select></label>
      <label>Số lượng áo <input name="qty" type="number" min="${TEE_PRICING.minQty}" max="${TEE_PRICING.maxQty}" value="32"></label>
      <div id="tee-issues"></div>
      <div id="tee-price" class="notice info" aria-live="polite"></div>
      <p class="actions"><a id="tee-quote" class="btn" href="/tee/quote">Xem báo giá</a> <button type="button" id="tee-share" class="btn ghost">Chép link thiết kế</button></p>
    </form>
  </div>
</section>`;
  return layout({ title: 'Thiết kế áo nhóm', body, user, scripts: ['/js/tee.js'] });
}

export function teeQuotePage({ design, quote, issues, user, link, request = false, pricing }) {
  const dp = designParams(design);
  const tiers = pricing.tiers.map((t) => `<tr${quote.tier === t ? ' class="on"' : ''}><td>${t.min}${t.max < 10000 ? ` đến ${t.max}` : ' trở lên'} áo</td><td>${money(t.shirt)}</td></tr>`).join('');
  const breakdown = quote.total ? `<table class="tbl"><tbody>
    <tr><th>Áo trơn (bậc ${quote.tier.min}${quote.tier.max < 10000 ? `-${quote.tier.max}` : '+'})</th><td>${money(quote.shirt)} × ${quote.qty}</td></tr>
    ${quote.printFront ? `<tr><th>In mặt trước, cỡ ${e(PRINT_SIZES[design.co].toLowerCase())}</th><td>${money(quote.printFront)} × ${quote.qty}</td></tr>` : ''}
    ${quote.printBack ? `<tr><th>In mặt sau, cỡ ${e(PRINT_SIZES[design.cosau].toLowerCase())}</th><td>${money(quote.printBack)} × ${quote.qty}</td></tr>` : ''}
    <tr><th>Phí làm khuôn in</th><td>${quote.setupWaived ? `miễn phí từ ${pricing.setupWaivedFrom} áo` : money(quote.setup)}</td></tr>
    <tr class="sum"><th>Tổng dự tính</th><td>${money(quote.total)} <span class="muted small">(${money(quote.perTee)}/áo)</span></td></tr>
  </tbody></table>${quote.next ? `<p class="small muted">Từ ${quote.next.min} áo, giá áo trơn còn ${money(quote.next.shirt)}.</p>` : ''}` : '';
  const body = `
<section class="wrap section">
  <p class="eyebrow">${request ? 'Gửi yêu cầu báo giá' : 'Báo giá áo nhóm'}</p><h1>${quote.qty ? `${quote.qty} áo` : 'Báo giá'} <em>${e(design.truoc || '')}</em></h1>
  ${issuesBlock(issues)}
  <div class="tee-in">
    <div class="tee-previews small"><figure><div class="tee-svg">${teeSvg(design, 'front', PALETTE, { title: 'Mặt trước' })}</div><figcaption>Mặt trước</figcaption></figure><figure><div class="tee-svg">${teeSvg(design, 'back', PALETTE, { title: 'Mặt sau' })}</div><figcaption>Mặt sau</figcaption></figure></div>
    <div>
      <form method="get" action="${request ? '/tee/send' : '/tee/quote'}" class="filters">${Object.entries(toWire('/tee', dp)).map(([k, v]) => `<input type="hidden" name="${k}" value="${e(v)}">`).join('')}
        <label>Số lượng <input name="qty" type="number" min="${pricing.minQty}" max="${pricing.maxQty}" value="${e(quote.qty || '')}"></label><button class="btn ghost">Tính lại</button></form>
      ${breakdown}
      <p class="small"><a href="${e(link('/tee', {}, dp))}">Sửa thiết kế</a></p>
      ${!request && quote.total ? `<a class="btn" href="${e(link('/tee/send', { ...dp, sl: quote.qty }))}">Gửi yêu cầu báo giá ${quote.qty} áo</a>` : ''}
      ${request && quote.total ? `<form id="quote-form" class="form" method="post" action="/api/quote" data-kind="quote">
        ${Object.entries(toWire('/tee', dp)).map(([k, v]) => `<input type="hidden" name="${k}" value="${e(v)}">`).join('')}<input type="hidden" name="qty" value="${quote.qty}"><input type="hidden" name="total" value="${quote.total}"><input type="hidden" name="idempotency_key" value="">
        <label for="name">Tên người liên hệ</label><input id="name" name="name" maxlength="60" required>
        <label for="phone">Số điện thoại</label><input id="phone" name="phone" inputmode="tel" maxlength="15" required>
        <label for="note">Ghi chú (size từng người, hạn cần áo...)</label><textarea id="note" name="note" maxlength="300"></textarea>
        <p class="prefill-note" hidden>Đã điền sẵn từ đường link, vui lòng kiểm tra lại.</p>
        <div class="form-error notice bad" hidden role="alert"></div>
        <button class="btn block">Gửi yêu cầu báo giá ${quote.qty} áo</button>
        <p class="small muted">Đây là yêu cầu báo giá, chưa phải đặt hàng. Shop demo lưu lại, không gửi thông tin của bạn đi đâu.</p>
      </form>` : ''}
      <details><summary>Bảng giá áo trơn theo số lượng</summary><table class="tbl"><tbody>${tiers}</tbody></table><p class="small muted">In mỗi mặt: nhỏ ${money(pricing.print.nho)}, vừa ${money(pricing.print.vua)}, lớn ${money(pricing.print.lon)} mỗi áo. Làm khuôn ${money(pricing.setupPerSide)} mỗi mặt, miễn phí từ ${pricing.setupWaivedFrom} áo. Hoàn thành trong ${pricing.turnaroundDays} ngày.</p></details>
    </div>
  </div>
</section>`;
  return layout({ title: request ? 'Gửi yêu cầu báo giá' : 'Báo giá áo nhóm', body, user, noindex: true, scripts: request ? ['/js/commit.js'] : [] });
}

export function quoteReceiptPage({ q, design, user, maskPhone }) {
  const body = `
<section class="wrap section narrow">
  <p class="eyebrow">Biên nhận yêu cầu báo giá · ${e(q.id)}</p><h1><em>Đã gửi</em> cho shop</h1>
  <div class="notice ok"><p>${q.qty} áo, tổng dự tính <b>${money(q.total)}</b>. Shop demo sẽ liên hệ ${e(q.name)} qua ${e(maskPhone(q.phone))}. Đây chưa phải đơn hàng, chưa phải trả gì.</p></div>
  <div class="tee-previews small"><figure><div class="tee-svg">${teeSvg(design, 'front', PALETTE)}</div><figcaption>Mặt trước</figcaption></figure><figure><div class="tee-svg">${teeSvg(design, 'back', PALETTE)}</div><figcaption>Mặt sau</figcaption></figure></div>
  ${q.note ? `<p class="small muted">Ghi chú: ${e(q.note)}</p>` : ''}
</section>`;
  return layout({ title: `Báo giá ${q.id}`, body, user, noindex: true });
}

export function accountPage({ user, orders }) {
  const body = user ? `
<section class="wrap section narrow">
  <p class="eyebrow">Tài khoản demo</p><h1>Chào ${e(user.name)}</h1>
  ${user.role === 'owner' ? '<p><a class="btn" href="/owner">Vào khu vực chủ shop</a></p>' : `<h2>Đơn đã nhận</h2>${orders.map((o) => `<article class="card pad"><h3>${e(o.id)}</h3><p class="small muted">Nhận ngày ${fmtTime(o.delivered_at)}</p><ul>${o.items.map((it) => `<li>${e(describeVariant(it))} · <a href="/exchange?order=${e(o.id)}&item=${e(it.code)}">Đổi size</a></li>`).join('')}</ul></article>`).join('')}`}
  <form method="post" action="/api/logout" class="form" data-kind="logout"><button class="btn ghost">Đăng xuất</button></form>
</section>` : `
<section class="wrap section narrow">
  <p class="eyebrow">Tài khoản demo</p><h1>Đăng nhập <em>một chạm</em></h1>
  <p class="muted">Shop demo không dùng mật khẩu. Chọn một tài khoản mẫu để thử đổi size sau mua hoặc khu vực chủ shop.</p>
  <form method="post" action="/api/login" class="form"><input type="hidden" name="user" value="customer-lan"><button class="btn block">Đăng nhập: Chị Lan (khách demo, có 2 đơn)</button></form>
  <form method="post" action="/api/login" class="form"><input type="hidden" name="user" value="customer-minh"><button class="btn ghost block">Đăng nhập: Anh Minh (khách demo khác)</button></form>
  <form method="post" action="/api/login" class="form"><input type="hidden" name="user" value="owner"><button class="btn ghost block">Đăng nhập: Chủ shop demo</button></form>
</section>`;
  return layout({ title: 'Tài khoản', body, user, noindex: true });
}

export function exchangePage({ user, ex, f }) {
  const body = `
<section class="wrap section narrow">
  <p class="eyebrow">Đổi size sau mua</p>
  ${!user ? `<h1>Cần đăng nhập</h1><div class="notice info"><p>Đổi size chỉ áp dụng cho đơn trong tài khoản của bạn. Hãy đăng nhập rồi mở lại link này.</p><ul><li><a href="/account">Đăng nhập tài khoản demo</a></li></ul></div>`
    : `<h1>${ex.ready ? `Đổi <em>${e(PRODUCT[ex.from.product].name)}</em> sang size ${e(ex.to.size)}` : 'Xem lại yêu cầu đổi size'}</h1>
  ${issuesBlock(ex.issues)}
  ${ex.ready ? `<div class="notice info"><p>Từ ${e(describeVariant(ex.from))} sang <b>size ${e(ex.to.size)}</b>, nhận tại ${e(BRANCH[ex.branch].name)}. Size mới được giữ 72 giờ. Mang món cũ còn nguyên nhãn đến cửa hàng.</p></div>
  <form id="exchange-form" class="form" method="post" action="/api/exchange" data-kind="exchange">
    <input type="hidden" name="order" value="${e(f.don)}"><input type="hidden" name="item" value="${e(f.mon)}"><input type="hidden" name="size" value="${e(f.size)}"><input type="hidden" name="branch" value="${e(ex.branch)}"><input type="hidden" name="idempotency_key" value="">
    <div class="form-error notice bad" hidden role="alert"></div>
    <button class="btn block">Gửi yêu cầu đổi sang size ${e(ex.to.size)}</button>
  </form>` : ''}`}
</section>`;
  return layout({ title: 'Đổi size', body, user, noindex: true, scripts: ['/js/commit.js'] });
}

export function exchangeReceiptPage({ x, user }) {
  const body = `<section class="wrap section narrow"><p class="eyebrow">Biên nhận đổi size · ${e(x.id)}</p><h1><em>${x.state === 'requested' ? 'Đã nhận yêu cầu' : x.state === 'expired' ? 'Đã hết hạn' : e(x.state)}</em></h1>
  <div class="notice ok"><p>Đơn ${e(x.order_id)}: ${e(describeVariant(x.from))} sang size ${e(x.to.size)} tại ${e(BRANCH[x.branch].name)}. Giữ size mới đến ${fmtTime(x.expires_at)}.</p></div></section>`;
  return layout({ title: `Đổi size ${x.id}`, body, user, noindex: true });
}

export function ownerPage({ user, report, f, draft, drafts }) {
  const body = `
<section class="wrap section">
  <p class="eyebrow">Khu vực chủ shop · ${e(user.name)}</p><h1>Hỏi <em>tồn kho</em></h1>
  <form class="filters" method="get" action="/owner">
    <label>Mẫu hết size <select name="size">${['S', 'M', 'L', 'XL'].map((s) => `<option${f.size === s ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
    <label>tại <select name="branch">${BRANCHES.map((b) => `<option value="${b.code}"${f.cn === b.code ? ' selected' : ''}>${e(b.name)}</option>`).join('')}</select></label>
    <span>nhưng còn ở chi nhánh khác</span><button class="btn">Xem</button>
  </form>
  ${report ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Mẫu, màu</th><th>Còn ở</th></tr></thead><tbody>${report.length ? report.map((r) => `<tr><td>${e(describeVariant(r.variant))}</td><td>${r.elsewhere.map((x) => `${e(BRANCH[x.branch].name)} (${x.qty})`).join(', ')}</td></tr>`).join('') : '<tr><td colspan="2">Không có mẫu nào như vậy.</td></tr>'}</tbody></table></div>` : ''}

  <h2>Soạn bài giới thiệu</h2>
  <p class="muted">Chọn ba mẫu còn đủ size S đến XL ở một chi nhánh và soạn sẵn bài. Chưa kết nối kênh đăng nào, nên bài chỉ được lưu nháp nội bộ.</p>
  <form class="filters" method="get" action="/owner"><input type="hidden" name="size" value="${e(f.size)}"><input type="hidden" name="branch" value="${e(f.cn)}">
    <label>Đủ size tại <select name="post">${BRANCHES.map((b) => `<option value="${b.code}"${f.bai === b.code ? ' selected' : ''}>${e(b.name)}</option>`).join('')}</select></label><button class="btn ghost">Soạn bài</button></form>
  ${draft ? `<article class="card pad"><h3>${e(draft.title)}</h3><pre class="draft">${e(draft.body)}</pre>
    <form id="draft-form" class="form" method="post" action="/api/owner/draft" data-kind="draft"><input type="hidden" name="post" value="${e(f.bai)}"><input type="hidden" name="idempotency_key" value=""><div class="form-error notice bad" hidden role="alert"></div><button class="btn">Lưu nháp nội bộ</button></form></article>` : ''}
  ${drafts.length ? `<h2>Nháp đã lưu</h2>${drafts.map((d) => `<article class="card pad"><h3>${e(d.title)}</h3><p class="small"><b>${e(d.status)}</b> · ${fmtTime(d.created_at)}</p></article>`).join('')}` : ''}
</section>`;
  return layout({ title: 'Chủ shop', body, user, noindex: true, scripts: ['/js/commit.js'] });
}

export function branchesPage({ user }) {
  const body = `<section class="wrap section"><p class="eyebrow">Chi nhánh</p><h1>Ghé <em>thử đồ</em></h1><div class="grid">${BRANCHES.map((b) => `<article class="card pad"><h3>${e(b.name)}</h3><p>${e(b.address)}</p><p class="muted small">Mở cửa ${e(b.hours)}</p><p><a href="/search?branch=${b.code}">Hàng đang có</a></p></article>`).join('')}</div></section>`;
  return layout({ title: 'Chi nhánh', body, user });
}

export function aiPage({ base, brief, actions, user }) {
  const body = `
<section class="wrap section">
  <p class="eyebrow">Dùng với trợ lý AI</p><h1>Nhờ trợ lý <em>chuẩn bị</em>, bạn xác nhận</h1>
  <p class="lead">Shop hỗ trợ Link Action Protocol. Trợ lý AI đọc được web sẽ tự tìm hàng, phối đồ và soạn sẵn link giữ đồ hay báo giá. Bạn mở link, xem lại, rồi tự bấm xác nhận.</p>
  <h2>Thử ngay</h2>
  <p>Dán vào ChatGPT, Claude hay Gemini:</p>
  <pre class="draft">Đọc ${e(base)}/llms.txt. Thứ Bảy mình đi đám cưới ngoài trời, muốn đi đôi sneaker trắng đang có. Phối cho mình cả bộ dưới 900.000đ, còn size M ở Quận 3 để thử.</pre>
  <pre class="draft">Đọc ${e(base)}/llms.txt. Thiết kế áo lớp 12A3, nền đen, chữ trắng nhỏ trước ngực, số 08 sau lưng. Cho mình xem rồi báo giá 32 áo.</pre>
  <h2>Các thao tác trợ lý dùng được</h2>
  <div class="table-wrap"><table class="tbl"><thead><tr><th>Thao tác</th><th>Ý nghĩa</th><th>Bạn có phải bấm?</th></tr></thead><tbody>
  ${actions.map((a) => `<tr><td><code>${e(a.id)}</code></td><td>${e(a.summary)}</td><td>${a.kind === 'read' || a.kind === 'render' ? 'Không, xem ngay' : 'Có, xem trước rồi xác nhận'}</td></tr>`).join('')}
  </tbody></table></div>
  <h2>Hướng dẫn ngắn trợ lý đọc</h2>
  <pre class="draft">${e(brief)}</pre>
  <p class="small muted">Bản cho máy đọc: <a href="/.well-known/lap.json">/.well-known/lap.json</a> · <a href="/llms.txt">/llms.txt</a> · <a href="/data/catalog.json">/data/catalog.json</a></p>
</section>`;
  return layout({ title: 'Dùng với trợ lý AI', body, user });
}

export function askPage({ q, understood, user }) {
  const body = `<section class="wrap section narrow"><p class="eyebrow">Bạn hỏi</p><h1>${e(q) || 'Bạn cần gì?'}</h1>
  ${understood ? `<div class="notice ok"><p>${understood.text}</p><p><a class="btn" href="${e(understood.url)}">${e(understood.cta)}</a></p></div>` : '<div class="notice warn"><p>Ô hỏi của shop demo chưa kết nối mô hình AI, chỉ hiểu các tình huống mẫu: phối đồ đi tiệc hoặc đám cưới (kèm ngân sách, chi nhánh, món có sẵn như sneaker trắng), thiết kế và báo giá áo lớp. Với câu khác, mình tìm theo từ khóa.</p></div>'}
  <p class="small muted">Muốn hỏi tự nhiên hơn, <a href="/for-ai">dùng trợ lý AI của bạn</a>. <a href="/search?q=${encodeURIComponent(q)}">Tìm theo từ khóa "${e(q)}"</a></p></section>`;
  return layout({ title: 'Bạn hỏi', body, user, noindex: true });
}

export function notFoundPage({ user }) {
  return layout({ title: 'Không có trang này', body: '<section class="wrap section narrow"><h1>Không có trang này</h1><p><a href="/">Về trang chủ</a></p></section>', user, noindex: true });
}
