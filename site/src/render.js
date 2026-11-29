// Server-side HTML: readable by people, search engines and AI agents that do not run JavaScript.
// EVERY value supplied by a submitter goes through e() (XSS, threat #6). Never insert raw HTML from a submitter.
// Every view takes ctx = { lang, here }: the interface language and the current path with query (for the switcher).
import { SITE, CATEGORIES, CATEGORY } from './catalog.js';
import { LANGS, LOCALE, TIMEZONE, t, actionName } from './i18n.js';
import { DEMOS, ASSISTANTS } from './demos.js';
import { alternateTags, socialTags, jsonLd, projectNodes, breadcrumb, pageUrl, ids } from './seo.js';

export const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Only https links (or internal paths) may go into an href attribute. */
export const safeHref = (u) => { try { const x = new URL(u, 'https://x.invalid'); return /^https?:$/.test(x.protocol) ? e(u) : '#'; } catch { return '#'; } };

const paths = {
  link: '<path d="m10 14 4-4m-5 6-1.4 1.4a3.5 3.5 0 0 1-5-5L7 9a3.5 3.5 0 0 1 5 0m0 6a3.5 3.5 0 0 0 5 0l4.4-4.4a3.5 3.5 0 0 0-5-5L15 7"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 4.5 4.5"/>',
  arrow: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5s1.1-6.1 3.4-8.5z"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  prev: '<path d="m14.5 6-6 6 6 6"/>',
  next: '<path d="m9.5 6 6 6-6 6"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>',
  // Category icons, same line style as the rest of the site.
  tools: '<path d="M14.6 6.4a4.2 4.2 0 0 0-5.3 5.3l-5.6 5.6a1.9 1.9 0 0 0 2.7 2.7l5.6-5.6a4.2 4.2 0 0 0 5.3-5.3l-2.7 2.7-2.4-.3-.3-2.4z"/>',
  lookup: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 9h5M8 12h3"/>',
  bookings: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15.2l2 2 4-4"/>',
  publishing: '<path d="M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4z"/>',
  devices: '<path d="M4 11 12 4.5l8 6.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.3 15.6a3.8 3.8 0 0 1 5.4 0M12 18.2h.01"/>',
  other: '<path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6.3 6.3l2.4 2.4M15.3 15.3l2.4 2.4M6.3 17.7l2.4-2.4M15.3 8.7l2.4-2.4"/>',
};
function icon(name, cls = 'ui-icon') {
  return `<svg class="${cls}" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

/** The current page in another language: same path and query, with lang replaced. */
function langHref(here = '/', lang) {
  const u = new URL(here, 'https://x.invalid');
  u.searchParams.set('lang', lang);
  return u.pathname + u.search + u.hash;
}

const LANG_NAME = { vi: 'Tiếng Việt', en: 'English' };

export const categoryLabel = (lang, key) => t(lang, `cat.${CATEGORY[key] ? key : 'other'}`);

export function layout(ctx, { title, body, active = '', noindex = false, description, head = '', image, ogType, jsonld, published, modified }) {
  const { lang } = ctx;
  const base = ctx.base ?? '';
  const pathname = new URL(ctx.here ?? '/', 'https://x.invalid').pathname;
  const desc = description ?? SITE.tagline[lang];
  const nav = [['/', 'nav.directory'], ['/protocol', 'nav.protocol'], ['/showcase', 'nav.showcase'], ['/blog', 'nav.blog'], ['/about', 'foot.about']];
  // Indexable pages get a canonical URL per language, hreflang alternates, a social card and structured data.
  const seo = noindex ? '<meta name="robots" content="noindex, nofollow">' : [
    '<meta name="robots" content="max-image-preview:large">',
    alternateTags(base, pathname, lang, e),
    socialTags({ base, pathname, lang, title, description: desc, image, type: ogType, published, modified }, e),
    jsonLd(jsonld ?? []),
  ].filter(Boolean).join('\n');
  // Language: one link to the other language, named in that language (people look for their own language's name).
  const other = LANGS.find((l) => l !== lang);
  const switcher = `<a class="lang-switch" href="${e(langHref(ctx.here, other))}" hreflang="${other}" lang="${other}" title="${e(t(lang, 'nav.language'))}">${icon('globe')}<span class="lang-long">${LANG_NAME[other]}</span><span class="lang-short">${other.toUpperCase()}</span></a>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">
${seo}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="describedby" href="/.well-known/lap.json" type="application/json" title="${e(SITE.protocol)}">
<link rel="alternate" type="text/plain" href="/llms.txt" title="${e(t(lang, 'head.llms'))}">
<link rel="stylesheet" href="/css/site.css">
<link rel="stylesheet" href="/css/directory.css">
<link rel="alternate" type="application/rss+xml" href="/blog/feed.xml?lang=${lang}" title="${e(t(lang, 'blog.feed'))}">
${head}
</head>
<body>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="/" aria-label="${e(SITE.protocol)} · ${e(t(lang, 'nav.home'))}">${icon('link')}<strong>LAP</strong><span>Link Action<br>Protocol</span></a>
    <nav class="nav" aria-label="${e(t(lang, 'nav.main'))}">${nav.map(([h, key]) => `<a href="${h}"${active === h ? ' aria-current="page"' : ''}>${e(t(lang, key))}</a>`).join('')}</nav>
    ${switcher}
  </div>
</header>
<main>
${body}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <p class="foot-title">${icon('link')} ${e(SITE.protocol)}</p>
    <div class="foot-links"><a href="/about">${e(t(lang, 'foot.about'))}</a><a href="/blog">${e(t(lang, 'nav.blog'))}</a><a href="/spec/PROTOCOL.md">${e(t(lang, 'foot.spec'))}</a><a href="/llms.txt">${e(t(lang, 'foot.ai'))}</a><a href="/data/sites.json">${e(t(lang, 'foot.data'))}</a></div>
  </div>
</footer>
</body>
</html>`;
}

function catChip(lang, key) {
  const c = CATEGORY[key] ?? CATEGORY.other;
  return `<span class="chip">${icon(CATEGORY[key] ? key : 'other', 'ui-icon chip-icon')} ${e(categoryLabel(lang, key))}</span>`;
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
      <div><h1>${t(lang, 'home.h1')}</h1><p>${e(SITE.tagline[lang])}</p>
        <p class="hero-actions"><a class="btn-submit" href="/submit">${e(t(lang, 'nav.submit'))}${icon('arrow')}</a><a class="hero-more" href="/protocol">${e(t(lang, 'home.addLap'))}</a></p></div>
      <iframe class="atlas-globe" src="/images/atlas-globe.html" loading="lazy" aria-hidden="true" title="${e(t(lang, 'home.globe'))}" tabindex="-1"></iframe>
    </section>
    ${filtered ? '' : homeDemos(lang)}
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
  // Filtered result pages are for people; only the plain directory is indexed.
  return layout(ctx, { title: `${t(lang, 'home.title')} · ${SITE.protocol}`, body, active: '/', noindex: filtered, jsonld: projectNodes(ctx.base ?? '', SITE.tagline[lang]), head: filtered ? '' : '<link rel="stylesheet" href="/css/showcase.css">' });
}

/** Demo apps on the home page: the same cards as /showcase (one source, demos.js), so people try LAP first. */
function homeDemos(lang) {
  const cards = DEMOS.map((d) => `<a class="demo-card" href="/showcase/${e(d.slug)}">
    ${browserShot(d.preview.desktop, new URL(d.origin).host, 'browser-card')}
    <strong>${e(d.name[lang])}</strong>
    <span>${e(d.tagline[lang])}</span>
    <span class="demo-card-go">${e(t(lang, 'showcase.openDemo'))} ${icon('arrow')}</span>
  </a>`).join('');
  return `<section class="home-demos" aria-labelledby="demos-heading">
      <div class="directory-caption"><h2 id="demos-heading">${e(t(lang, 'home.demos'))}</h2><a href="/showcase">${e(t(lang, 'home.demosAll'))}</a></div>
      <div class="demo-cards">${cards}</div>
    </section>`;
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
  <p>${catChip(lang, s.category)} ${s.showcase ? `<span class="chip">${icon('star', 'ui-icon chip-icon')} ${e(t(lang, 'site.showcase'))}</span>` : ''}</p>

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
    <select id="f-cat">${CATEGORIES.map((c) => `<option value="${c.key}">${e(categoryLabel(lang, c.key))}</option>`).join('')}</select>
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

/** A screenshot inside a simple browser window frame. */
function browserShot(src, host, cls = '') {
  return `<figure class="browser ${cls}"><div class="browser-bar"><i></i><i></i><i></i><span>${e(host)}</span></div><img src="${e(src)}" alt="" loading="lazy" width="1280" height="800"></figure>`;
}

export function showcasePage(ctx, { sites }) {
  const { lang } = ctx;
  const demoCards = DEMOS.map((d) => `<a class="demo-card" href="/showcase/${e(d.slug)}">
    ${browserShot(d.preview.desktop, new URL(d.origin).host, 'browser-card')}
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
  const base = ctx.base ?? '';
  const jsonld = [{ '@type': 'CollectionPage', url: pageUrl(base, '/showcase', lang), name: t(lang, 'showcase.h1'), inLanguage: lang, isPartOf: { '@id': ids(base).site }, hasPart: DEMOS.map((d) => ({ '@type': 'WebApplication', name: d.name[lang], url: pageUrl(base, `/showcase/${d.slug}`, lang) })) }, breadcrumb(base, lang, [['LAP', '/'], [t(lang, 'showcase.title'), '/showcase']])];
  return layout(ctx, { title: `${t(lang, 'showcase.title')} · ${SITE.name}`, body, active: '/showcase', jsonld, description: t(lang, 'showcase.lead'), head: '<link rel="stylesheet" href="/css/showcase.css">' });
}

/** One demo app: what it is, an animated walkthrough, ready-made prompts with copy and open buttons. */
export function demoPage(ctx, d) {
  const { lang } = ctx;
  const p = d.phone;
  // The phone: a chat screen that slides away to the app's page, then a receipt. Pure CSS animation (demo.css).
  const phone = `<div class="phone" aria-hidden="true"><div class="phone-screen">
    <div class="ph-chat">
      <div class="ph-head">${e(t(lang, 'demo.ai'))}</div>
      <div class="ph-msg ph-user"><small>${e(t(lang, 'demo.you'))}</small>${e(p.ask[lang])}</div>
      <div class="ph-typing"><i></i><i></i><i></i></div>
      <div class="ph-msg ph-ai"><small>${e(t(lang, 'demo.ai'))}</small>${e(p.reply[lang])}<span class="ph-link">${e(p.link)}<span class="ph-tap ph-tap1"></span></span></div>
    </div>
    <div class="ph-shop">
      <div class="ph-shop-head"><b>${e(p.brand).replace(/\.$/, '<em>.</em>')}</b><span>${e(new URL(d.origin).host)}</span></div>
      <p class="ph-title">${e(p.title[lang])}</p>
      <div class="ph-items">${p.images.map((src) => `<img src="${e(src)}" alt="" width="64" height="64">`).join('')}</div>
      <p class="ph-total">${e(p.total[lang])}</p>
      <span class="ph-btn">${e(p.button[lang])}<span class="ph-tap ph-tap2"></span></span>
      <div class="ph-receipt"><span class="ph-check">✓</span><strong>${e(p.done[lang])}</strong><span>${e(p.receipt[lang])}</span></div>
    </div>
  </div></div>`;
  const steps = d.steps.map((s, i) => `<li><button type="button" class="dst dst${i + 1}" data-mark="${d.marks[i]}"><span>${i + 1}</span>${e(s[lang])}</button></li>`).join('');
  const controls = `<div class="stage-controls">
    <button type="button" class="ctl" data-ctl="prev" aria-label="${e(t(lang, 'demo.prev'))}" title="${e(t(lang, 'demo.prev'))}">${icon('prev')}</button>
    <button type="button" class="ctl ctl-play" data-ctl="toggle" data-play="${e(t(lang, 'demo.play'))}" data-pause="${e(t(lang, 'demo.pause'))}">${icon('pause', 'ui-icon i-pause')}${icon('play', 'ui-icon i-play')}<span>${e(t(lang, 'demo.pause'))}</span></button>
    <button type="button" class="ctl" data-ctl="next" aria-label="${e(t(lang, 'demo.next'))}" title="${e(t(lang, 'demo.next'))}">${icon('next')}</button>
  </div>`;
  const prompts = d.prompts.map((x, i) => {
    const text = x.prompt[lang];
    return `<article class="prompt-card">
    <h3>${e(x.title[lang])}</h3>
    <p class="prompt-text" id="prompt-${i}">${e(text)}</p>
    <div class="prompt-actions">
      <button type="button" class="btn small copy-btn" data-copy="prompt-${i}" data-done="${e(t(lang, 'demo.copied'))}" data-hint="${e(t(lang, 'demo.copyHint'))}">${icon('copy', 'ui-icon i-copy')}${icon('check', 'ui-icon i-check')}<span>${e(t(lang, 'demo.copy'))}</span></button>
      ${ASSISTANTS.map((a) => `<a class="btn small ghost open-btn" href="${safeHref(a.url(text))}" target="_blank" rel="noopener noreferrer">${e(t(lang, 'demo.openIn', { name: a.name }))} ${icon('external')}</a>`).join('')}
    </div>
    <p class="prompt-expect"><b>${e(t(lang, 'demo.expect'))}:</b> ${e(x.expect[lang])}</p>
  </article>`;
  }).join('');
  const body = `
<section class="hero hero-sm demo-hero">
  <div class="wrap">
    <p class="eyebrow"><a href="/showcase">${e(t(lang, 'showcase.title'))}</a> / ${e(t(lang, 'demo.label'))}</p>
    <div class="demo-hero-in">
      <div>
        <h1>${e(d.name[lang])}</h1>
        <p class="lead">${e(d.lead[lang])}</p>
        <p class="demo-ctas"><a class="btn" href="${safeHref(d.origin)}" target="_blank" rel="noopener">${e(t(lang, 'demo.open'))} ${icon('external')}</a>${d.directory ? ` <a class="btn ghost" href="${e(d.directory)}">${e(t(lang, 'demo.directory'))}</a>` : ''}</p>
      </div>
      <a class="demo-shots" href="${safeHref(d.origin)}" target="_blank" rel="noopener" aria-label="${e(t(lang, 'demo.open'))}">${browserShot(d.preview.desktop, new URL(d.origin).host)}<img class="demo-phone-shot" src="${e(d.preview.mobile)}" alt="" width="390" height="780"></a>
    </div>
  </div>
</section>
<section class="wrap">
  <h2>${e(t(lang, 'demo.howTitle'))}</h2>
  <div class="stage">${phone}<div><ol class="demo-steps">${steps}</ol>${controls}<p class="muted small">${e(t(lang, 'demo.stepsHint'))}</p></div></div>
</section>
<section class="wrap">
  <h2>${e(t(lang, 'demo.tryTitle'))}</h2>
  <p class="lead">${e(t(lang, 'demo.tryLead'))}</p>
  <div class="prompts">${prompts}</div>
  <p class="sr-only" role="status" aria-live="polite" id="copy-status"></p>
</section>
<section class="wrap demo-notes">
  <h2>${e(t(lang, 'demo.notesTitle'))}</h2>
  <ul>${['demo.note1', 'demo.note2', 'demo.note3'].map((k) => `<li>${e(t(lang, k))}</li>`).join('')}</ul>
  <h2>${e(t(lang, 'demo.devTitle'))}</h2>
  <p>${e(t(lang, 'demo.devText'))}</p>
  <p class="demo-ctas"><a class="btn ghost" href="${safeHref(d.source)}">${e(t(lang, 'demo.source'))}</a> <a class="btn ghost" href="https://github.com/phanhoangpes024-boop/link-action-protocol/blob/main/AGENTS.md">${e(t(lang, 'demo.agents'))}</a></p>
</section>
<script type="module" src="/js/showcase.js"></script>`;
  const base = ctx.base ?? '';
  const jsonld = [{ '@type': 'WebApplication', name: d.name[lang], url: d.origin, description: d.tagline[lang], applicationCategory: 'DemoApplication', operatingSystem: 'Web browser', isAccessibleForFree: true, inLanguage: lang, screenshot: `${base}${d.preview.desktop}`, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, author: { '@id': ids(base).person }, subjectOf: { '@type': 'WebPage', url: pageUrl(base, `/showcase/${d.slug}`, lang) } },
    breadcrumb(base, lang, [['LAP', '/'], [t(lang, 'showcase.title'), '/showcase'], [d.name[lang], `/showcase/${d.slug}`]])];
  return layout(ctx, { title: `${d.name[lang]} · ${t(lang, 'showcase.title')} · ${SITE.name}`, body, active: '/showcase', description: d.tagline[lang], image: `/images/og/demo-${d.slug}.jpg`, jsonld, head: '<link rel="stylesheet" href="/css/showcase.css">' });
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
