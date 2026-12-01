// About page and blog pages. They share the docs layout of /protocol (protocol.css): a side navigation,
// the article and an "on this page" list, so the whole site reads as one product.
import { nextWeekday } from './dates.js';
import { readFileSync } from 'node:fs';
import { e, layout } from './render.js';
import { DEMOS } from './demos.js';
import { LOCALE } from './i18n.js';
import { PROJECT, breadcrumb, ids, pageUrl, personNode, projectNodes } from './seo.js';
import { versionFor } from './blog.js';

const spec = readFileSync(new URL('../../spec/PROTOCOL.md', import.meta.url), 'utf8');
export const SPEC_VERSION = spec.match(/^version: (.+)$/m)?.[1].trim() ?? '';

const fmtDate = (lang, d) => new Date(d + 'T00:00:00Z').toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const ext = (href, label) => `<a href="${e(href)}" rel="noopener">${label} ↗</a>`;

/** Email, WhatsApp and Telegram, from PROJECT.contact: the home page and every blog post show the same block. */
export function contactBlock(lang) {
  const c = PROJECT.contact, digits = c.phone.replace(/\D/g, '');
  const vi = lang === 'vi';
  return `<div class="contact-card">
    <p>${vi ? 'Mình đang tìm người cùng thử, góp ý hoặc cùng làm LAP. Cứ nhắn, mình rất vui được làm quen.' : 'I am looking for people to try LAP, tell me where it breaks, or build it with me. Say hello, I would be glad to hear from you.'}</p>
    <p class="contact-buttons">
      <a class="contact-btn" href="mailto:${e(c.email)}">Email: ${e(c.email)}</a>
      <a class="contact-btn" href="https://wa.me/${digits}" rel="noopener">WhatsApp: ${e(c.phoneLocal)}</a>
      <a class="contact-btn" href="https://t.me/+${digits}" rel="noopener">Telegram: ${e(c.phoneLocal)}</a>
    </p>
  </div>`;
}

const UI = {
  vi: { about: 'Giới thiệu', blog: 'Blog', site: 'Trang này', onPage: 'Trong trang này', protocol: 'Giao thức', showcase: 'Ứng dụng mẫu', spec: 'Bản đặc tả', github: 'Mã nguồn trên GitHub', rss: 'Theo dõi qua RSS', read: 'phút đọc', updated: 'Cập nhật', by: 'Viết bởi', back: '← Tất cả bài viết', recent: 'Bài mới', empty: 'Bài viết đầu tiên đang được viết. Trong lúc chờ, hãy xem các ứng dụng mẫu hoặc tài liệu giao thức.', onlyIn: 'Bài này hiện chỉ có bằng tiếng Anh.', blogLead: 'Ghi chép về việc cho AI làm việc trên web bằng một đường link: cách làm, số liệu thử nghiệm và những gì học được từ các ứng dụng mẫu.', blogTitle: 'Blog Link Action Protocol', next: 'Đọc tiếp' },
  en: { about: 'About', blog: 'Blog', site: 'This site', onPage: 'On this page', protocol: 'Protocol', showcase: 'Showcase', spec: 'Specification', github: 'Source on GitHub', rss: 'Follow via RSS', read: 'min read', updated: 'Updated', by: 'By', back: '← All posts', recent: 'Recent posts', empty: 'The first post is being written. Meanwhile, try the demo apps or read the protocol docs.', onlyIn: 'This post is only available in Vietnamese for now.', blogLead: 'Notes on letting AI act on the web with a single link: how to do it, test results and what the demo apps taught us.', blogTitle: 'Link Action Protocol blog', next: 'Read' },
};

/** Docs-style page frame: side navigation, article, table of contents. */
function frame({ side, article, toc, ui }) {
  return `<div class="lap-docs">
    <aside class="docs-side">${side}</aside>
    <details class="docs-mobile"><summary>${ui.site}</summary>${side}</details>
    <article class="docs-article">${article}</article>
    ${toc.length ? `<aside class="docs-toc"><nav aria-label="${ui.onPage}"><strong>${ui.onPage}</strong>${toc.map(([id, title]) => `<a href="#${id}">${e(title)}</a>`).join('')}</nav></aside>` : ''}
  </div>${toc.length ? '<script type="module" src="/js/toc.js"></script>' : ''}`;
}

function sideNav(ui, current, posts = [], lang = 'en') {
  const link = (href, label) => `<a href="${href}"${current === href ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<nav aria-label="${ui.site}"><strong>LAP</strong>${link('/', ui.about)}${link('/blog', ui.blog)}${link('/protocol', ui.protocol)}${link('/showcase', ui.showcase)}</nav>
    ${posts.length ? `<div class="docs-ref"><strong>${ui.recent}</strong>${posts.slice(0, 5).map((p) => link(`/blog/${p.slug}`, e(versionFor(p, lang).title))).join('')}</div>` : ''}
    <div class="docs-ref"><strong>${ui.spec}</strong><a href="/spec/PROTOCOL.md">PROTOCOL.md ↗</a>${ext(PROJECT.repo, 'GitHub')}<a href="/blog/feed.xml?lang=${lang}">RSS ↗</a></div>`;
}

// ---------- About ----------
// Facts come from PROJECT, the spec header and demos.js, so this page never drifts from the rest of the site.
function aboutSections(lang) {
  const demoList = DEMOS.map((d) => `<li><a href="/showcase/${e(d.slug)}">${e(d.name[lang])}</a>: ${e(d.tagline[lang])}</li>`).join('');
  const author = ext(PROJECT.author.url, PROJECT.author.name);
  const facts = lang === 'vi'
    ? [['Tên', 'Link Action Protocol (LAP)'], ['Là gì', 'Giao thức mở để AI làm việc trên website bằng cách viết một đường link'], ['Phiên bản', `${e(SPEC_VERSION)} (bản nháp)`], ['Công bố lần đầu', fmtDate(lang, PROJECT.published)], ['Tác giả', author], ['Giấy phép', `Đặc tả: ${PROJECT.licenses.spec}. Mã nguồn: ${PROJECT.licenses.code}`], ['Ứng dụng mẫu', `${DEMOS.length} ứng dụng chạy thật`], ['Mã nguồn', ext(PROJECT.repo, 'GitHub')]]
    : [['Name', 'Link Action Protocol (LAP)'], ['What it is', 'An open protocol that lets AI act on websites by writing a link'], ['Version', `${e(SPEC_VERSION)} (draft)`], ['First published', fmtDate(lang, PROJECT.published)], ['Author', author], ['License', `Specification: ${PROJECT.licenses.spec}. Code: ${PROJECT.licenses.code}`], ['Demo apps', `${DEMOS.length} working apps`], ['Source', ext(PROJECT.repo, 'GitHub')]];
  const factTable = `<div class="table-wrap"><table class="facts"><tbody>${facts.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>`;
  const faq = FAQ[lang];
  return lang === 'vi' ? [
    { id: 'lap-la-gi', title: 'LAP là gì?', html: `<p><strong>Link Action Protocol (LAP) là giao thức mở cho phép bất kỳ trợ lý AI nào làm việc trên website bằng cách viết một đường link.</strong> AI không cần khóa API, plugin hay máy chủ công cụ. Website mở link, cho người dùng thấy chính xác điều sẽ xảy ra, và người dùng quyết định.</p>${factTable}` },
    { id: 'vi-sao', title: 'Vì sao có LAP', html: `<p>AI ngày nay hiểu người dùng muốn gì, nhưng vẫn khó làm được việc trên web một cách an toàn. Cách phổ biến là cấp cho AI khóa API, cài máy chủ công cụ, hoặc để nó tự bấm trong trình duyệt. Cách nào cũng đòi hỏi tin AI rất nhiều.</p><p>LAP đi đường khác: AI chỉ làm việc mà mô hình nào cũng làm được, đó là viết một URL. Mở link không bao giờ tự làm gì cả. Mọi thay đổi thật đều do người dùng xác nhận trên chính website, hoặc do một thiết bị người dùng đã đăng ký ký trong giới hạn họ đặt ra.</p>` },
    { id: 'tac-gia', title: 'Ai làm LAP', html: `<p>LAP do ${author} viết và công bố lần đầu vào tháng 11 năm 2026, là một dự án độc lập, mã nguồn mở. Phần lớn ý tưởng không mới: LAP ghép lại những thứ đã được chứng minh, như GET an toàn của HTTP, REST, Web Intents và nguyên tắc quyền tối thiểu. Câu chuyện có nguồn dẫn nằm ở chương <a href="/protocol/origins">Nguồn gốc ý tưởng</a>.</p>${factTable}` },
    { id: 'trang-nay', title: 'Trên trang này có gì', html: `<ul><li><a href="/">Danh bạ</a>: các website hỗ trợ LAP, được kiểm tra tự động.</li><li><a href="/protocol">Tài liệu giao thức</a> và <a href="/spec/PROTOCOL.md">bản đặc tả đầy đủ</a>.</li><li><a href="/blog">Blog</a>: hướng dẫn, số liệu thử nghiệm, ghi chép.</li><li><a href="/llms.txt">llms.txt</a>: hướng dẫn ngắn cho trợ lý AI.</li></ul><p>Các ứng dụng mẫu, mỗi cái chạy bằng một đường link:</p><ul>${demoList}</ul>` },
    { id: 'hoi-dap', title: 'Câu hỏi thường gặp', html: `<dl>${faq.map(([q, a]) => `<dt>${q}</dt><dd>${a}</dd>`).join('')}</dl>` },
    { id: 'lien-he', title: 'Liên hệ và đóng góp', html: `${contactBlock('vi')}<p>Góp ý, báo lỗi và đề xuất cũng có thể gửi qua ${ext(PROJECT.issues, 'GitHub Issues')}. Muốn thêm LAP vào website của bạn, hãy đưa <a href="/AGENTS.md">AGENTS.md</a> cho trợ lý lập trình AI rồi <a href="/submit">nộp website</a> để được kiểm tra. Nếu dùng hoặc trích dẫn LAP, vui lòng ghi nguồn theo tệp ${ext(PROJECT.repo + '/blob/main/CITATION.cff', 'CITATION.cff')}.</p>` },
  ] : [
    { id: 'what-is-lap', title: 'What is LAP?', html: `<p><strong>The Link Action Protocol (LAP) is an open protocol that lets any AI assistant act on a website by writing a link.</strong> The AI needs no API keys, plugins or tool servers. The website opens the link, shows the person exactly what will happen, and the person decides.</p>${factTable}` },
    { id: 'why', title: 'Why LAP exists', html: `<p>AI now understands what people ask for, yet it still cannot safely do most things on the web. The usual answers are API keys, tool servers, or letting the AI click around a browser. Each one asks people to trust the AI a great deal.</p><p>LAP takes a different route: the AI does the one thing every model can do, which is write a URL. Opening a link never does anything by itself. Every real change is confirmed by the person on the website itself, or signed by a device they registered, within limits they set.</p>` },
    { id: 'author', title: 'Who makes LAP', html: `<p>LAP was written by ${author} and first published in November 2026 as an independent open-source project. It invents very little: it assembles ideas that proved right, such as safe GET in HTTP, REST, Web Intents and least privilege. The story, with sources, is in the <a href="/protocol/origins">origins chapter</a>.</p>${factTable}` },
    { id: 'this-site', title: 'What is on this site', html: `<ul><li><a href="/">Directory</a>: websites that support LAP, checked automatically.</li><li><a href="/protocol">Protocol docs</a> and the <a href="/spec/PROTOCOL.md">full specification</a>.</li><li><a href="/blog">Blog</a>: guides, test results, notes.</li><li><a href="/llms.txt">llms.txt</a>: a short guide for AI assistants.</li></ul><p>Demo apps, each driven by a single link:</p><ul>${demoList}</ul>` },
    { id: 'faq', title: 'Frequently asked questions', html: `<dl>${faq.map(([q, a]) => `<dt>${q}</dt><dd>${a}</dd>`).join('')}</dl>` },
    { id: 'contact', title: 'Contact and contributing', html: `${contactBlock('en')}<p>Feedback, bug reports and proposals are also welcome on ${ext(PROJECT.issues, 'GitHub Issues')}. To add LAP to your website, give <a href="/AGENTS.md">AGENTS.md</a> to your AI coding assistant, then <a href="/submit">submit your site</a> to be checked. If you use or cite LAP, please credit it as described in ${ext(PROJECT.repo + '/blob/main/CITATION.cff', 'CITATION.cff')}.</p>` },
  ];
}

// Short answers first: answer engines quote the opening sentence.
const FAQ = {
  vi: [
    ['LAP có thay thế MCP không?', 'Không. MCP nối ứng dụng AI với máy chủ công cụ; LAP để AI viết một link mở thẳng trên website, trước mắt người dùng. Hai thứ dùng chung được: một công cụ MCP có thể trả về link LAP để người dùng xác nhận.'],
    ['AI nào dùng được LAP?', 'Bất kỳ AI nào viết được văn bản: ChatGPT, Claude, Gemini, Grok, DeepSeek hay một mô hình chạy trên máy. AI không cần duyệt web, vì người dùng là người mở link.'],
    ['Mở một link LAP có an toàn không?', 'Có. Mở link chỉ là thao tác đọc (quy tắc INV-1): nó có thể hiện kết quả hoặc bản xem trước, nhưng không ghi dữ liệu, không gửi gì đi và không bật thiết bị nào.'],
    ['Website cần làm gì để hỗ trợ LAP?', 'Tối thiểu là một mẫu URL cho mỗi hành động và một tệp /.well-known/lap.json. Đưa AGENTS.md cho trợ lý lập trình AI là nó tự thêm được.'],
    ['LAP có mất phí không?', `Không. Đặc tả dùng giấy phép ${PROJECT.licenses.spec}, mã nguồn dùng ${PROJECT.licenses.code}.`],
  ],
  en: [
    ['Does LAP replace MCP?', 'No. MCP connects an AI application to tool servers; LAP lets the AI write a link that opens on the website, in front of the person. They work together: an MCP tool can return a LAP link for the person to confirm.'],
    ['Which AI assistants can use LAP?', 'Any AI that can write text: ChatGPT, Claude, Gemini, Grok, DeepSeek or a local model. The AI does not need to browse, because the person opens the link.'],
    ['Is opening a LAP link safe?', 'Yes. Opening a link is read-only (rule INV-1): it may show a result or a preview, but it never writes data, sends anything or switches on a device.'],
    ['What does a website need to support LAP?', 'At minimum, one URL template per action and a /.well-known/lap.json file. Give AGENTS.md to an AI coding assistant and it can add both.'],
    ['Does LAP cost anything?', `No. The specification is licensed under ${PROJECT.licenses.spec} and the code under ${PROJECT.licenses.code}.`],
  ],
};

// ---------- Home: the intro page ----------
// Order follows what a first-time visitor needs: what it is, how it works, proof it works, why, questions, who.
const HOME = {
  vi: {
    title: 'Link Action Protocol (LAP): AI làm việc trên web bằng một đường link',
    eyebrow: 'Giao thức mở cho trợ lý AI',
    h1: 'Bất kỳ AI nào cũng làm được việc trên web, chỉ bằng <span class="hl">một đường link</span>.',
    lead: 'Link Action Protocol (LAP) là giao thức mở: AI viết một URL, website cho bạn xem trước điều sẽ xảy ra, và bạn quyết định. Không khóa API, không plugin.',
    primary: 'Đọc giao thức', secondary: 'Một MCP cho mọi công cụ LAP',
    flowLabel: 'LAP hoạt động thế nào',
    flow: [
      ['Bạn nhắn cho AI', '<q>Đặt giúp tôi lịch khám tổng quát sáng thứ Bảy.</q>'],
      ['AI viết một đường link', '<code>clinic.example/book?service=checkup&amp;date={SAT}&amp;time=09:00</code>'],
      ['Website cho xem trước, bạn xác nhận', 'Trang mở ra đã điền sẵn, kiểm tra lịch trống rồi chờ bạn bấm. AI không tự làm gì.'],
    ],
    mcpH: 'Một MCP nối mọi công cụ có LAP',
    mcpText: 'Hôm nay mỗi dịch vụ muốn AI dùng được phải tự viết một máy chủ MCP riêng: N dịch vụ, M ứng dụng AI, gần N × M mối nối. Với LAP, dịch vụ chỉ công bố link, còn phía AI chỉ cần <a href="/mcp">LAP MCP</a>, một máy chủ dùng được cho mọi website, plugin và thiết bị có LAP. Tích hợp một lần, dùng ở mọi nơi, và một phòng khám nhỏ đứng ngang hàng với công ty lớn chỉ bằng một file.',
    build: 'Có website? Thêm LAP', buildText: 'Đưa <a href="/AGENTS.md">AGENTS.md</a> cho trợ lý lập trình AI, rồi <a href="/submit">nộp website</a> vào <a href="/directory">danh bạ</a> để được kiểm tra tự động.',
  },
  en: {
    title: 'Link Action Protocol (LAP): AI acts on the web with a single link',
    eyebrow: 'An open protocol for AI assistants',
    h1: 'Any AI can get things done on the web by writing <span class="hl">a single link</span>.',
    lead: 'The Link Action Protocol (LAP) is an open protocol: the AI writes a URL, the website shows you what will happen, and you decide. No API keys, no plugins.',
    primary: 'Read the protocol', secondary: 'One MCP for every LAP tool',
    flowLabel: 'How LAP works',
    flow: [
      ['You ask your AI', '<q>Book me a general checkup on Saturday morning.</q>'],
      ['The AI writes a link', '<code>clinic.example/book?service=checkup&amp;date={SAT}&amp;time=09:00</code>'],
      ['The website shows a preview, you confirm', 'The page opens filled in, checks the slot is free and waits for your click. The AI did nothing by itself.'],
    ],
    mcpH: 'One MCP for every LAP tool',
    mcpText: 'Today every service that wants AI to use it writes its own MCP server: N services, M AI apps, close to N × M connectors. With LAP, a service only publishes links and the AI side needs just <a href="/mcp">LAP MCP</a>, one server for every LAP website, plugin and device. Integrate once, work everywhere, and a small clinic stands next to a large company with one file.',
    build: 'Have a website? Add LAP', buildText: 'Give <a href="/AGENTS.md">AGENTS.md</a> to your AI coding assistant, then <a href="/submit">submit your site</a> to the <a href="/directory">directory</a> to have it checked automatically.',
  },
};

export function homePage(ctx) {
  const { lang } = ctx;
  const h = HOME[lang] ?? HOME.en;
  const base = ctx.base ?? '';
  // The article part keeps the facts, the reasons, the questions and the author, in the docs typography.
  const keep = lang === 'vi' ? ['vi-sao', 'hoi-dap', 'tac-gia', 'lien-he'] : ['why', 'faq', 'author', 'contact'];
  const all = aboutSections(lang);
  const sections = keep.map((id) => all.find((s) => s.id === id));
  const body = `<div class="landing">
  <section class="wrap landing-hero">
    <p class="eyebrow">${h.eyebrow}</p>
    <h1>${h.h1}</h1>
    <p class="lead">${h.lead}</p>
    <p class="hero-actions"><a class="btn-submit" href="/protocol">${h.primary}<svg class="ui-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-5-5 5 5-5 5"/></svg></a><a class="hero-more" href="/mcp">${h.secondary}</a></p>
  </section>
  <section class="wrap landing-flow" aria-label="${h.flowLabel}">
    <ol>${h.flow.map(([title, text], i) => `<li><span class="step" aria-hidden="true">${i + 1}</span><strong>${title}</strong><p>${text.replace('{SAT}', nextWeekday(6).iso)}</p></li>`).join('')}</ol>
  </section>
  <div class="wrap landing-body"><article class="docs-article">
    ${sections.map((s) => `<section id="${s.id}"><h2>${s.title}</h2>${s.html}</section>`).join('')}
    <section id="mcp"><h2>${h.mcpH}</h2><p>${h.mcpText}</p></section>
    <section class="landing-build"><h2>${h.build}</h2><p>${h.buildText}</p></section>
  </article></div>
</div>`;
  const jsonld = [
    ...projectNodes(base, h.lead),
    { '@type': 'WebPage', '@id': pageUrl(base, '/', lang), url: pageUrl(base, '/', lang), name: h.title, description: h.lead, inLanguage: lang, isPartOf: { '@id': ids(base).site }, about: { '@id': ids(base).org }, author: { '@id': ids(base).person } },
    { '@type': 'FAQPage', mainEntity: FAQ[lang].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  return layout(ctx, { title: h.title, description: h.lead, active: '/', jsonld, body, head: '<link rel="stylesheet" href="/css/protocol.css"><link rel="stylesheet" href="/css/blog.css"><link rel="stylesheet" href="/css/landing.css">' });
}

// ---------- Blog ----------
function postMeta(lang, ui, v) {
  return `<p class="post-meta"><time datetime="${v.date}">${fmtDate(lang, v.date)}</time><span aria-hidden="true">·</span>${v.minutes} ${ui.read}${v.updated && v.updated !== v.date ? `<span aria-hidden="true">·</span>${ui.updated} <time datetime="${v.updated}">${fmtDate(lang, v.updated)}</time>` : ''}</p>`;
}

export function blogIndexPage(ctx, { posts }) {
  const { lang } = ctx;
  const ui = UI[lang] ?? UI.en;
  const base = ctx.base ?? '';
  const [first, ...rest] = posts;
  const card = (p, big = false) => {
    const v = versionFor(p, lang);
    return `<article class="post-card${big ? ' is-featured' : ''}"${v.lang !== lang ? ` lang="${v.lang}"` : ''}>
      ${big && v.image ? `<a class="post-cover" href="/blog/${e(p.slug)}" tabindex="-1" aria-hidden="true"><img src="${e(v.image)}" alt="" width="1200" height="630" loading="lazy"></a>` : ''}
      <div class="post-card-body">
        ${v.tags.length ? `<p class="post-tags">${v.tags.slice(0, 3).map((t) => `<span>${e(t)}</span>`).join('')}</p>` : ''}
        <h2><a href="/blog/${e(p.slug)}">${e(v.title)}</a></h2>
        <p class="post-desc">${e(v.description)}</p>
        ${postMeta(lang, ui, v)}
      </div>
    </article>`;
  };
  const body = `<div class="wrap blog">
    <header class="blog-hero"><p class="eyebrow">${ui.blog}</p><h1>${ui.blogTitle}</h1><p class="lead">${ui.blogLead}</p>
      <p class="blog-links"><a href="/blog/feed.xml?lang=${lang}">${ui.rss}</a><a href="/about">${ui.about}</a></p></header>
    ${posts.length ? `${card(first, true)}${rest.length ? `<div class="post-grid">${rest.map((p) => card(p)).join('')}</div>` : ''}`
      : `<div class="blog-empty"><p>${ui.empty}</p><p><a href="/showcase">${ui.showcase} →</a> <a href="/protocol">${ui.protocol} →</a></p></div>`}
  </div>`;
  const jsonld = [
    { '@type': 'Blog', '@id': `${base}/blog#blog`, url: pageUrl(base, '/blog', lang), name: ui.blogTitle, description: ui.blogLead, inLanguage: lang, publisher: { '@id': ids(base).org },
      blogPost: posts.slice(0, 20).map((p) => { const v = versionFor(p, lang); return { '@type': 'BlogPosting', headline: v.title, url: pageUrl(base, `/blog/${p.slug}`, lang), datePublished: v.date }; }) },
    breadcrumb(base, lang, [['LAP', '/'], [ui.blog, '/blog']]),
  ];
  return layout(ctx, { title: `${ui.blogTitle}`, description: ui.blogLead, active: '/blog', jsonld, body, head: '<link rel="stylesheet" href="/css/blog.css">' });
}

export function blogPostPage(ctx, { post, posts }) {
  const { lang } = ctx;
  const ui = UI[lang] ?? UI.en;
  const base = ctx.base ?? '';
  const v = versionFor(post, lang);
  const others = posts.filter((p) => p.slug !== post.slug);
  const idx = posts.findIndex((p) => p.slug === post.slug);
  const older = posts[idx + 1];
  const newer = posts[idx - 1];
  const adjacent = (p, label) => (p ? `<a href="/blog/${e(p.slug)}"><small>${label}</small><strong>${e(versionFor(p, lang).title)}</strong></a>` : '');
  const article = `<header><p class="docs-crumb"><a href="/blog">${ui.blog}</a> <span>/</span> ${v.tags[0] ? e(v.tags[0]) : ui.blog}</p>
      <h1>${e(v.title)}</h1><p class="docs-lead">${e(v.description)}</p>
      <div class="post-byline">${ui.by} <a href="/#${lang === 'vi' ? 'tac-gia' : 'author'}">${e(PROJECT.author.name)}</a>${postMeta(lang, ui, v)}</div></header>
    ${v.lang !== lang ? `<p class="post-note">${ui.onlyIn}</p>` : ''}
    <div class="post-body"${v.lang !== lang ? ` lang="${v.lang}"` : ''}>${v.html}</div>
    <section class="post-contact"><h2 id="${lang === 'vi' ? 'lien-he' : 'contact'}">${lang === 'vi' ? 'Làm quen' : 'Say hello'}</h2>${contactBlock(lang)}</section>
    <nav class="docs-pager" aria-label="${ui.blog}">${adjacent(newer, lang === 'vi' ? '← Bài mới hơn' : '← Newer')}${adjacent(older, lang === 'vi' ? 'Bài cũ hơn →' : 'Older →')}</nav>
    <p class="post-back"><a href="/blog">${ui.back}</a></p>`;
  const url = pageUrl(base, `/blog/${post.slug}`, lang);
  const jsonld = [
    { '@type': 'BlogPosting', '@id': url, mainEntityOfPage: url, url, headline: v.title, description: v.description, datePublished: v.date, dateModified: v.updated ?? v.date, inLanguage: v.lang, wordCount: v.words, keywords: v.tags.join(', ') || undefined, image: `${base}${v.image ?? PROJECT.image}`, author: personNode(base), publisher: { '@id': ids(base).org }, isPartOf: { '@id': `${base}/blog#blog` } },
    breadcrumb(base, lang, [['LAP', '/'], [ui.blog, '/blog'], [v.title, `/blog/${post.slug}`]]),
  ];
  return layout(ctx, {
    title: `${v.title} · LAP`, description: v.description, active: '/blog', ogType: 'article', image: v.image ?? undefined,
    published: v.date, modified: v.updated ?? v.date, jsonld,
    body: frame({ ui, side: sideNav(ui, `/blog/${post.slug}`, others.length ? posts : [], lang), article, toc: v.headings.map((h) => [h.id, h.text]) }),
    head: '<link rel="stylesheet" href="/css/protocol.css"><link rel="stylesheet" href="/css/blog.css">',
  });
}

