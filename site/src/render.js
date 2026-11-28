// Server-side HTML: readable by people, search engines and AI agents that do not run JavaScript.
// EVERY value supplied by a submitter goes through e() (XSS, threat #6). Never insert raw HTML from a submitter.
// Every view takes ctx = { lang, here }: the interface language and the current path with query (for the switcher).
import { SITE, CATEGORIES, CATEGORY } from './catalog.js';
import { LANGS, LOCALE, TIMEZONE, t, actionName } from './i18n.js';
import { DEMOS, ASSISTANTS } from './demos.js';

export const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Only https links (or internal paths) may go into an href attribute. */
export const safeHref = (u) => { try { const x = new URL(u, 'https://x.invalid'); return /^https?:$/.test(x.protocol) ? e(u) : '#'; } catch { return '#'; } };

const paths = {
  link: '<path d="m10 14 4-4m-5 6-1.4 1.4a3.5 3.5 0 0 1-5-5L7 9a3.5 3.5 0 0 1 5 0m0 6a3.5 3.5 0 0 0 5 0l4.4-4.4a3.5 3.5 0 0 0-5-5L15 7"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 4.5 4.5"/>',
  arrow: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
};
function icon(name) {
  return `<svg class="ui-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

/** The current page in another language: same path and query, with lang replaced. */
function langHref(here = '/', lang) {
  const u = new URL(here, 'https://x.invalid');
  u.searchParams.set('lang', lang);
  return u.pathname + u.search + u.hash;
}

export const categoryLabel = (lang, key) => t(lang, `cat.${CATEGORY[key] ? key : 'other'}`);

export function layout(ctx, { title, body, active = '', noindex = false, description, head = '' }) {
  const { lang } = ctx;
  const nav = [['/', 'nav.directory'], ['/protocol', 'nav.protocol'], ['/showcase', 'nav.showcase'], ['/submit', 'nav.submit']];
  const switcher = LANGS.map((l) => l === lang
    ? `<span aria-current="true">${l.toUpperCase()}</span>`
    : `<a href="${e(langHref(ctx.here, l))}" hreflang="${l}" lang="${l}">${l.toUpperCase()}</a>`).join('');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(description ?? SITE.tagline[lang])}">
${noindex ? '<meta name="robots" content="noindex, nofollow">' : ''}
${LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${e(langHref(ctx.here, l))}">`).join('\n')}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="describedby" href="/.well-known/lap.json" type="application/json" title="${e(SITE.protocol)}">
<link rel="alternate" type="text/plain" href="/llms.txt" title="${e(t(lang, 'head.llms'))}">
<link rel="stylesheet" href="/css/site.css">
<link rel="stylesheet" href="/css/directory.css">
${head}
</head>
<body>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="/" aria-label="${e(SITE.protocol)} · ${e(t(lang, 'nav.home'))}">${icon('link')}<strong>LAP</strong><span>Link Action<br>Protocol</span></a>
    <nav class="nav" aria-label="${e(t(lang, 'nav.main'))}">${nav.map(([h, key]) => `<a href="${h}"${active === h ? ' aria-current="page"' : ''}>${e(t(lang, key))}${h === '/submit' ? icon('arrow') : ''}</a>`).join('')}</nav>
    <div class="lang-switch" role="group" aria-label="${e(t(lang, 'nav.language'))}">${switcher}</div>
  </div>
</header>
<main>
${body}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <p class="foot-title">${icon('link')} ${e(SITE.protocol)}</p>
    <div class="foot-links"><a href="/spec/PROTOCOL.md">${e(t(lang, 'foot.spec'))}</a><a href="/llms.txt">${e(t(lang, 'foot.ai'))}</a><a href="/data/sites.json">${e(t(lang, 'foot.data'))}</a></div>
  </div>
</footer>
</body>
</html>`;
}

function catChip(lang, key) {
  const c = CATEGORY[key] ?? CATEGORY.other;
  return `<span class="chip">${c.icon} ${e(categoryLabel(lang, key))}</span>`;
}

function shortUrl(u) {
  try { const x = new URL(u); const s = x.host + x.pathname + x.search; return s.length > 48 ? s.slice(0, 47) + '…' : s; } catch { return ''; }
}

function siteCard(lang, s) {
  const acts = (s.report?.actions ?? []).slice(0, 3);
  const first = acts.find((a) => a.example);
  return `<article class="card">
  <div class="card-head">
    <div>
      <h3><a href="/site/${e(s.slug)}">${e(s.name)}</a></h3>
      <p class="domain mono">${e(new URL(s.origin).host)}</p>
    </div>
  </div>
  <p class="desc">${e(s.description)}</p>
  <ul class="acts">${acts.map((a) => `<li><span class="kind kind-${e(a.kind)}">${e(t(lang, `kind.${a.kind}`))}</span> <code>${e(a.id)}</code></li>`).join('')}</ul>
  <div class="card-foot">
    ${catChip(lang, s.category)}
    ${first ? `<a class="trylink mono" href="${safeHref(first.example)}" target="_blank" rel="nofollow noopener noreferrer ugc" title="${e(t(lang, 'card.sample'))}">${e(shortUrl(first.example))} ↗</a>` : ''}
  </div>
</article>`;
}

function searchResult(lang, site) {
  const host = new URL(site.origin).host;
  const detail = `/site/${e(site.slug)}`;
  const actions = site.report?.actions ?? [];
  const links = actions.filter((a) => a.example).slice(0, 3).map((a) =>
    `<a href="${safeHref(a.example)}" rel="nofollow noopener noreferrer ugc">${e(actionName(lang, a.id))}</a>`
  );
  links.push(`<a class="profile-link" href="${detail}" aria-label="${e(t(lang, 'home.profileOf', { name: site.name }))}">${e(t(lang, 'home.profile'))}</a>`);
  return `<li><article class="search-result">
    <div class="result-source">
      ${site.has_icon
        ? `<img class="result-icon" src="/icons/${e(site.slug)}?v=${e(site.checked_at ?? '')}" alt="" width="31" height="31" loading="lazy">`
        : `<span class="result-initial" aria-hidden="true">${e(Array.from(site.name.trim())[0] || '•')}</span>`}
      <div><span>${e(site.name)}</span><small>${e(host)}</small></div>
    </div>
    <h3><a href="${safeHref(site.origin)}" rel="nofollow noopener noreferrer ugc">${e(site.name)} · ${e(categoryLabel(lang, site.category))}</a></h3>
    ${site.description ? `<p>${e(site.description)}</p>` : ''}
    <div class="result-links">${links.join('')}</div>
  </article></li>`;
}

export function homePage(ctx, { sites, q, category, total }) {
  const { lang } = ctx;
  const filtered = Boolean(q || category);
  // INV-1: search engines and people can open every filter with a plain GET.
  const filters = [{ key: '' }, ...CATEGORIES].map(({ key }) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (key) params.set('category', key);
    return `<a href="/${params.size ? '?' + e(params.toString()) : ''}"${category === key ? ' aria-current="true"' : ''}>${e(key ? categoryLabel(lang, key) : t(lang, 'home.all'))}</a>`;
  }).join('');
  const caption = filtered ? t(lang, sites.length === 1 ? 'home.result' : 'home.results', { n: sites.length }) : t(lang, total === 1 ? 'home.totalOne' : 'home.total', { n: total });
  const body = `<div class="wrap directory">
    <section class="directory-hero">
      <div><h1>${t(lang, 'home.h1')}</h1><p>${e(SITE.tagline[lang])}</p></div>
      <iframe class="atlas-globe" src="/images/atlas-globe.html" loading="lazy" aria-hidden="true" title="${e(t(lang, 'home.globe'))}" tabindex="-1"></iframe>
    </section>
    <form class="directory-search" method="get" action="/" role="search">
      ${icon('search')}<input type="search" name="q" aria-label="${e(t(lang, 'home.search'))}" placeholder="${e(t(lang, 'home.search'))}…" value="${e(q)}" maxlength="80">
      ${category ? `<input type="hidden" name="category" value="${e(category)}">` : ''}
      <button type="submit">${e(t(lang, 'home.searchButton'))}</button>
    </form>
    <nav class="directory-filters" aria-label="${e(t(lang, 'home.filters'))}">${filters}</nav>
    <section class="directory-results" aria-labelledby="results-heading">
      <div class="directory-caption"><h2 id="results-heading">${e(caption)}</h2>
      ${filtered ? `<a href="/">${e(t(lang, 'home.clear'))}</a>` : ''}</div>
      ${sites.length ? `<ol class="directory-list">${sites.map((s) => searchResult(lang, s)).join('')}</ol>` :
      `<div class="directory-empty">${icon(filtered ? 'search' : 'link')}<div><h3>${e(t(lang, filtered ? 'home.noMatch' : 'home.empty'))}</h3>
      <p>${t(lang, filtered ? 'home.noMatchHint' : 'home.emptyHint')}</p></div></div>`}
    </section>
  </div>`;
  return layout(ctx, { title: `${t(lang, 'home.title')} · ${SITE.protocol}`, body, active: '/' });
}

export function sitePage(ctx, { s, reports = 0 }) {
  const { lang } = ctx;
  const r = s.report ?? {};
  const approved = s.status === 'approved';
  const time = r.checked_at ? new Date(r.checked_at).toLocaleString(LOCALE[lang], { timeZone: TIMEZONE[lang] }) + (lang === 'en' ? ' UTC' : '') : '';
  const body = `
<section class="wrap detail">
  <p class="crumb"><a href="/">${e(t(lang, 'site.crumb'))}</a> / ${e(new URL(s.origin).host)}</p>
  <div class="detail-head">
    <div>
      <h1>${e(s.name)}</h1>
      <p class="mono domain"><a href="${safeHref(s.origin)}" target="_blank" rel="nofollow noopener noreferrer ugc">${e(s.origin)} ↗</a></p>
    </div>
  </div>
  ${approved ? '' : `<div class="notice ${s.status === 'rejected' ? 'bad' : 'info'}" data-status="${e(s.status)}">${e(t(lang, 'site.status'))}: <b>${e(t(lang, `status.${s.status}`))}</b>${s.reject_reason ? `. ${e(t(lang, 'site.reason'))}: ${e(s.reject_reason)}` : ''}. ${e(t(lang, 'site.notListed'))}</div>`}
  <p class="desc">${e(s.description)}</p>
  <p>${catChip(lang, s.category)} ${s.showcase ? `<span class="chip">⭐ ${e(t(lang, 'site.showcase'))}</span>` : ''}</p>

  <h2>${e(t(lang, 'site.actions'))}</h2>
  ${(r.actions ?? []).length ? `<table class="tbl"><thead><tr><th>${e(t(lang, 'site.colAction'))}</th><th>${e(t(lang, 'site.colKind'))}</th><th>${e(t(lang, 'site.colRisk'))}</th><th>${e(t(lang, 'site.colSample'))}</th></tr></thead><tbody>
  ${(r.actions ?? []).map((a) => `<tr><td><code>${e(a.id)}</code><br><span class="muted small">${e(a.summary)}</span></td><td>${e(t(lang, `kind.${a.kind}`))}</td><td><span class="risk risk-${e(a.risk)}">${e(a.risk)}</span></td><td>${a.example ? `<a class="mono small" href="${safeHref(a.example)}" target="_blank" rel="nofollow noopener noreferrer ugc">${e(shortUrl(a.example))} ↗</a>` : ''}</td></tr>`).join('')}
  </tbody></table>` : `<p class="muted">${e(t(lang, 'site.noActions'))}</p>`}

  <h2>${e(t(lang, 'site.checks'))}</h2>
  <p class="muted small">${e(time ? t(lang, 'site.checkedAt', { time }) : t(lang, 'site.notChecked'))} ${e(t(lang, r.llms_txt ? 'site.hasLlms' : 'site.noLlms'))}</p>
  ${(r.errors ?? []).length ? `<div class="notice bad"><b>${e(t(lang, 'site.failing'))}</b><ul>${r.errors.map((x) => `<li>${e(x)}</li>`).join('')}</ul></div>` : (r.checked_at ? `<div class="notice ok">${e(t(lang, 'site.passing'))}</div>` : '')}
  ${(r.warnings ?? []).length ? `<div class="notice warn"><b>${e(t(lang, 'site.improve'))}</b><ul>${r.warnings.map((x) => `<li>${e(x)}</li>`).join('')}</ul></div>` : ''}
  ${s.status !== 'approved' ? `<p><button class="btn ghost" id="recheck" data-slug="${e(s.slug)}" type="button">${e(t(lang, 'site.recheck'))}</button> <span class="muted small" id="recheck-msg"></span></p>` : ''}

  <details class="report">
    <summary>${e(t(lang, 'site.report'))}${reports ? ` (${e(t(lang, 'site.reportCount', { n: reports }))})` : ''}</summary>
    <form id="report-form" data-slug="${e(s.slug)}">
      <label for="reason">${e(t(lang, 'site.reportReason'))}</label>
      <textarea id="reason" maxlength="300" required></textarea>
      <button class="btn small" type="submit">${e(t(lang, 'site.reportSend'))}</button> <span class="muted small" id="report-msg"></span>
    </form>
  </details>
</section>
<script type="module" src="/js/site.js"></script>`;
  return layout(ctx, { title: `${s.name} · ${SITE.name}`, body, noindex: !approved, description: s.description });
}

export function submitPage(ctx, { url = '' }) {
  const { lang } = ctx;
  const body = `
<section class="wrap narrow">
  <p class="eyebrow">${e(t(lang, 'submit.eyebrow'))}</p>
  <h1>${e(t(lang, 'submit.h1'))}</h1>
  <p class="lead">${t(lang, 'submit.lead')}</p>
  <form id="submit-form" class="card form" novalidate>
    <label for="f-url">${e(t(lang, 'submit.url'))}</label>
    <input id="f-url" type="url" required maxlength="200" placeholder="${e(t(lang, 'submit.urlPlaceholder'))}" value="${e(url)}">
    <label for="f-name">${e(t(lang, 'submit.name'))}</label>
    <input id="f-name" type="text" required maxlength="80">
    <label for="f-desc">${e(t(lang, 'submit.desc'))} <span class="muted small">${e(t(lang, 'submit.descHint'))}</span></label>
    <textarea id="f-desc" maxlength="280" required></textarea>
    <label for="f-cat">${e(t(lang, 'submit.category'))}</label>
    <select id="f-cat">${CATEGORIES.map((c) => `<option value="${c.key}">${c.icon} ${e(categoryLabel(lang, c.key))}</option>`).join('')}</select>
    <label for="f-contact">${e(t(lang, 'submit.contact'))} <span class="muted small">${e(t(lang, 'submit.contactHint'))}</span></label>
    <input id="f-contact" type="text" maxlength="120" placeholder="${e(t(lang, 'submit.contactPlaceholder'))}">
    <div class="captcha">
      <button type="button" id="captcha" class="captcha-btn"><span class="cbox" aria-hidden="true"></span><span id="captcha-text">${e(t(lang, 'submit.robot'))}</span></button>
      <span class="muted small">${e(t(lang, 'submit.robotHint'))}</span>
    </div>
    <div id="form-error" class="notice bad" hidden role="alert"></div>
    <button class="btn block" id="submit" type="submit" disabled>${e(t(lang, 'submit.button'))}</button>
  </form>
  <h2>${e(t(lang, 'submit.checksTitle'))}</h2>
  <ul class="checks">
    <li>${t(lang, 'submit.check1')}</li>
    <li>${t(lang, 'submit.check2')}</li>
    <li>${t(lang, 'submit.check3')}</li>
    <li>${t(lang, 'submit.check4')}</li>
  </ul>
</section>
<script type="module" src="/js/submit.js"></script>`;
  return layout(ctx, { title: `${t(lang, 'submit.title')} · ${SITE.name}`, body, active: '/submit' });
}

export function showcasePage(ctx, { sites }) {
  const { lang } = ctx;
  const demoCards = DEMOS.map((d) => `<a class="demo-card" href="/showcase/${e(d.slug)}">
    <span class="eyebrow">${e(t(lang, 'demo.label'))}</span>
    <strong>${e(d.name[lang])}</strong>
    <span>${e(d.tagline[lang])}</span>
    <span class="demo-card-go">${e(t(lang, 'showcase.openDemo'))} ${icon('arrow')}</span>
  </a>`).join('');
  const body = `
<section class="hero hero-sm">
  <div class="wrap">
    <p class="eyebrow">${e(t(lang, 'showcase.title'))}</p>
    <h1>${e(t(lang, 'showcase.h1'))}</h1>
    <p class="lead">${e(t(lang, 'showcase.lead'))}</p>
  </div>
</section>
<section class="wrap list">
  <h2>${e(t(lang, 'showcase.demos'))}</h2>
  <div class="demo-cards">${demoCards}</div>
  ${sites.length ? `<h2>${e(t(lang, 'showcase.listed'))}</h2><div class="grid">${sites.map((s) => siteCard(lang, s)).join('')}</div>` : ''}
</section>`;
  return layout(ctx, { title: `${t(lang, 'showcase.title')} · ${SITE.name}`, body, active: '/showcase', head: '<link rel="stylesheet" href="/css/showcase.css">' });
}

/** One demo app: what it is, an animated walkthrough, ready-made prompts with copy and open buttons. */
export function demoPage(ctx, d) {
  const { lang } = ctx;
  const p = d.phone;
  // The phone: a chat screen that slides away to the shop's page, then a receipt. Pure CSS animation (demo.css).
  const phone = `<div class="phone" aria-hidden="true"><div class="phone-screen">
    <div class="ph-chat">
      <div class="ph-head">${e(t(lang, 'demo.ai'))}</div>
      <div class="ph-msg ph-user"><small>${e(t(lang, 'demo.you'))}</small>${e(p.ask[lang])}</div>
      <div class="ph-typing"><i></i><i></i><i></i></div>
      <div class="ph-msg ph-ai"><small>${e(t(lang, 'demo.ai'))}</small>${e(p.reply[lang])}<span class="ph-link">${e(p.link)}<span class="ph-tap ph-tap1"></span></span></div>
    </div>
    <div class="ph-shop">
      <div class="ph-shop-head"><b>nếp<em>.</em></b><span>shop.linkactionprotocol.com</span></div>
      <p class="ph-title">${e(p.title[lang])}</p>
      <div class="ph-items">${p.images.map((src) => `<img src="${e(src)}" alt="" width="64" height="64">`).join('')}</div>
      <p class="ph-total">${e(p.total[lang])}</p>
      <span class="ph-btn">${e(p.button[lang])}<span class="ph-tap ph-tap2"></span></span>
      <div class="ph-receipt"><span class="ph-check">✓</span><strong>${e(p.done[lang])}</strong><span>${e(p.receipt[lang])}</span></div>
    </div>
  </div></div>`;
  const steps = d.steps.map((s, i) => `<li class="dst dst${i + 1}"><span>${i + 1}</span>${e(s[lang])}</li>`).join('');
  const prompts = d.prompts.map((x, i) => {
    const text = x.prompt[lang];
    return `<article class="prompt-card">
    <h3>${e(x.title[lang])}</h3>
    <p class="prompt-text" id="prompt-${i}">${e(text)}</p>
    <div class="prompt-actions">
      <button type="button" class="btn small" data-copy="prompt-${i}" data-done="${e(t(lang, 'demo.copied'))}">${e(t(lang, 'demo.copy'))}</button>
      ${ASSISTANTS.map((a) => `<a class="btn small ghost" href="${safeHref(a.url(text))}" target="_blank" rel="noopener noreferrer">${e(t(lang, 'demo.openIn', { name: a.name }))}</a>`).join('')}
    </div>
    <p class="prompt-expect"><b>${e(t(lang, 'demo.expect'))}:</b> ${e(x.expect[lang])}</p>
  </article>`;
  }).join('');
  const body = `
<section class="hero hero-sm demo-hero">
  <div class="wrap">
    <p class="eyebrow"><a href="/showcase">${e(t(lang, 'showcase.title'))}</a> / ${e(t(lang, 'demo.label'))}</p>
    <h1>${e(d.name[lang])}</h1>
    <p class="lead">${e(d.lead[lang])}</p>
    <p class="demo-ctas"><a class="btn" href="${safeHref(d.origin)}" target="_blank" rel="noopener">${e(t(lang, 'demo.open'))} ${icon('arrow')}</a> <a class="btn ghost" href="${e(d.directory)}">${e(t(lang, 'demo.directory'))}</a></p>
  </div>
</section>
<section class="wrap">
  <h2>${e(t(lang, 'demo.howTitle'))}</h2>
  <div class="stage">${phone}<div><ol class="demo-steps">${steps}</ol><p class="muted small">${e(t(lang, 'demo.howNote'))}</p></div></div>
</section>
<section class="wrap">
  <h2>${e(t(lang, 'demo.tryTitle'))}</h2>
  <p class="lead">${e(t(lang, 'demo.tryLead'))}</p>
  <div class="prompts">${prompts}</div>
</section>
<section class="wrap demo-notes">
  <h2>${e(t(lang, 'demo.notesTitle'))}</h2>
  <ul>${['demo.note1', 'demo.note2', 'demo.note3'].map((k) => `<li>${e(t(lang, k))}</li>`).join('')}</ul>
  <h2>${e(t(lang, 'demo.devTitle'))}</h2>
  <p>${e(t(lang, 'demo.devText'))}</p>
  <p class="demo-ctas"><a class="btn ghost" href="${safeHref(d.source)}">${e(t(lang, 'demo.source'))}</a> <a class="btn ghost" href="https://github.com/phanhoangpes024-boop/link-action-protocol/blob/main/AGENTS.md">${e(t(lang, 'demo.agents'))}</a></p>
</section>
<script type="module" src="/js/showcase.js"></script>`;
  return layout(ctx, { title: `${d.name[lang]} · ${t(lang, 'showcase.title')} · ${SITE.name}`, body, active: '/showcase', description: d.tagline[lang], head: '<link rel="stylesheet" href="/css/showcase.css">' });
}

export function adminPage(ctx) {
  const { lang } = ctx;
  const body = `
<section class="wrap admin">
  <form id="login" class="card form narrow-card" hidden>
    <h1>${e(t(lang, 'admin.signIn'))}</h1>
    <label for="pw">${e(t(lang, 'admin.password'))}</label>
    <input id="pw" type="password" autocomplete="current-password" required>
    <div id="login-error" class="notice bad" hidden></div>
    <button class="btn" type="submit">${e(t(lang, 'admin.enter'))}</button>
  </form>
  <div id="board" hidden>
    <div class="board-head"><h1>${e(t(lang, 'admin.review'))}</h1><button class="btn small ghost" id="logout" type="button">${e(t(lang, 'admin.signOut'))}</button></div>
    <nav class="chips" id="tabs"></nav>
    <div id="list"></div>
  </div>
</section>
<script type="module" src="/js/admin.js"></script>`;
  return layout(ctx, { title: `${t(lang, 'admin.title')} · ${SITE.name}`, body, noindex: true });
}

export function notFoundPage(ctx) {
  const { lang } = ctx;
  return layout(ctx, { title: `${t(lang, 'notFound.title')} · ${SITE.name}`, body: `<section class="wrap narrow"><h1>${e(t(lang, 'notFound.title'))}</h1><p><a href="/">${e(t(lang, 'notFound.back'))}</a></p></section>`, noindex: true });
}

export function badgeSvg(label, value, ok) {
  const w1 = 6 + label.length * 6.4, w2 = 10 + value.length * 6.6;
  const W = Math.round(w1 + w2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="20" role="img" aria-label="${e(label)}: ${e(value)}">
<rect width="${W}" height="20" rx="4" fill="${ok ? '#16181d' : '#6b6f78'}"/>
<rect x="${Math.round(w1)}" width="${Math.round(w2)}" height="20" rx="4" fill="${ok ? '#c8f04a' : '#c9ccd2'}"/>
<rect x="${Math.round(w1)}" width="6" height="20" fill="${ok ? '#c8f04a' : '#c9ccd2'}"/>
<g font-family="Verdana,DejaVu Sans,sans-serif" font-size="11"><text x="6" y="14" fill="#fff">${e(label)}</text><text x="${Math.round(w1) + 5}" y="14" fill="#16181d">${e(value)}</text></g>
</svg>`;
}
