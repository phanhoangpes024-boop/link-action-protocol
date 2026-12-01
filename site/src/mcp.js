// LAP MCP on the website: why one MCP server for every LAP tool matters, what it does and how to install it.
// The file people download is mcp/lap-mcp.mjs itself, served as it is in the repository (one source).
import { statSync } from 'node:fs';
import { layout } from './render.js';
import { breadcrumb, ids, pageUrl } from './seo.js';
import { VERSION } from '../../mcp/lap-mcp.mjs';

export const MCP_FILE = new URL('../../mcp/lap-mcp.mjs', import.meta.url);
export const MCP_DOWNLOAD = '/downloads/lap-mcp.mjs';
const fileSize = (() => { try { return Math.round(statSync(MCP_FILE).size / 1024); } catch { return null; } })();
const arrow = '<svg class="ui-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-5-5 5 5-5 5"/></svg>';
const SOURCE = 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/mcp';
const CODEX_CMD = 'codex mcp add lap --url https://linkactionprotocol.com/mcp/server';

const T = {
  vi: {
    title: 'LAP MCP: một cổng nối AI với mọi công cụ có LAP',
    eyebrow: 'Máy chủ MCP · mã nguồn mở · một file',
    h1: 'Một MCP duy nhất cho <span class="hl">mọi công cụ có LAP</span>.',
    lead: 'Hôm nay mỗi dịch vụ muốn AI dùng được phải tự viết một máy chủ MCP riêng. LAP MCP đảo ngược điều đó: một máy chủ nói chuyện được với mọi nơi có LAP, từ website, plugin Blender, Krita cho tới thiết bị trong nhà. Cài một lần cho Claude, Cursor hay bất kỳ ứng dụng AI nào hỗ trợ MCP, rồi dùng ở mọi nơi.',
    download: 'Tải LAP MCP', how: 'Cách cài', size: 'KB, Node 18 trở lên, không cần thư viện',
    flowLabel: 'Cách hoạt động',
    flow: [
      ['Website công bố link', 'Mỗi nơi có LAP đặt một file <code>/.well-known/lap.json</code> và một hướng dẫn <code>llms.txt</code>. Không cần viết máy chủ MCP nào.'],
      ['Agent đọc, thử, xem trước', 'LAP MCP đọc hướng dẫn, kiểm tra link trước khi đưa, nhìn được ảnh kết quả, như một người đang dùng trình duyệt.'],
      ['Người quyết định', 'Nơi bạn đã tạo khóa thì agent tự làm trong giới hạn khóa đó và trả biên nhận có nút hoàn tác. Nơi khác, agent đưa bạn link để bấm.'],
    ],
    problemH: 'Vấn đề: N × M mối nối',
    problem: [
      'Muốn AI làm việc với một dịch vụ, hôm nay dịch vụ đó phải viết riêng một máy chủ MCP, một plugin hay một API có khóa. Có N dịch vụ và M ứng dụng AI thì thế giới cần gần N × M mối nối, mỗi mối nối tự lo đăng nhập, cập nhật và bảo mật.',
      'Người dùng phải cài hàng chục máy chủ MCP, mỗi cái một kiểu, mỗi cái một rủi ro. Phòng khám, cửa hàng hay người làm phần mềm nhỏ thì đứng ngoài, vì không đủ sức viết và duy trì một mối nối cho từng nền tảng AI.',
    ],
    ideaH: 'Ý tưởng: tích hợp một lần, dùng ở mọi nơi',
    idea: 'LAP tách việc ra hai nửa. Dịch vụ chỉ công bố những gì nó làm được dưới dạng link. Phía AI chỉ cần một máy chủ MCP hiểu LAP. Thế giới cần N + M thay vì N × M, giống như trình duyệt web: một trình duyệt mở được mọi website, không ai phải cài một ứng dụng riêng cho từng trang.',
    compare: {
      head: ['', 'Mỗi dịch vụ một MCP', 'LAP MCP'],
      rows: [
        ['Dịch vụ phải làm', 'Viết, chạy và cập nhật một máy chủ MCP riêng', 'Công bố link và một file lap.json'],
        ['Người dùng phải cài', 'Một máy chủ cho mỗi dịch vụ', 'Một lần, dùng cho tất cả'],
        ['Chat thường không có MCP', 'Không dùng được', 'Vẫn dùng được: AI đưa link, người bấm'],
        ['Quyền tự làm', 'Khóa API, thường là toàn quyền', 'Khóa do chính người dùng tạo: có hạn giờ, đếm lượt, thu hồi được'],
        ['Luật an toàn', 'Mỗi nơi một kiểu', 'Một luật chung: mở link không đổi gì; tiền bạc và an toàn thân thể luôn cần người bấm'],
      ],
    },
    benefitsH: 'Lợi ích',
    benefits: [
      ['Cho người dùng', 'Cài một lần là AI của bạn làm việc được với mọi nơi có LAP. Khóa nằm trên máy bạn, mỗi khóa chỉ gửi tới đúng nơi đã tạo ra nó. Việc gì cũng có trang xem trước, biên nhận và nút hoàn tác.'],
      ['Cho chủ website và nhà phát triển', 'Không phải viết, vận hành hay cập nhật máy chủ MCP nào. Thêm LAP một lần là chạy được với cả chat thường (qua link) lẫn agent (qua MCP). Không phải phát khóa API, không phải mở cổng cho bot.'],
      ['Cho cả hệ sinh thái', 'AI không còn bị khóa trong vài nền tảng lớn có đối tác tích hợp. Một phòng khám nhỏ hay một tiệm quần áo đứng ngang hàng với công ty lớn chỉ bằng một file. Một chuẩn mở thay cho hàng nghìn mối nối riêng, nên công sức dồn vào dịch vụ thật thay vì vào ống nối.'],
    ],
    levelsH: 'Hai mức, cùng một link',
    levels: [
      '<b>Chat thường</b> (ChatGPT, Gemini, Claude trên web, kể cả bản miễn phí không duyệt web): AI viết link, bạn mở, xem trước và bấm.',
      '<b>Agent có LAP MCP</b> (Claude Code, Claude Desktop, Cursor...): agent tự đọc trang, xem ảnh kết quả, sửa link khi website báo lỗi; nơi bạn đã cấp khóa thì tự thực hiện và trả biên nhận.',
    ],
    levelsNote: 'Cùng một link, cùng một trang xem trước: website không phải làm hai lần cho hai loại AI.',
    toolsH: 'Các công cụ của LAP MCP',
    tools: [
      ['lap_site', 'Xem một nơi làm được gì: các hành động, mức rủi ro, link mẫu, hướng dẫn nằm đâu'],
      ['lap_read', 'Đọc mọi trang: llms.txt, trang dữ liệu, JSON; ảnh PNG, JPEG, WebP trả về để AI nhìn được'],
      ['lap_check', 'Kiểm tra link trước khi đưa: sẵn sàng, sai hay thiếu gì, kèm link đã sửa và ảnh kết quả'],
      ['lap_draft', 'Gửi lệnh dựng dự án LAP Motion mới và nhận link ngắn để người dùng xem trước'],
      ['lap_preview', 'Xem hoạt ảnh theo kịch bản, đọc mốc chuyển trạng thái và đo chuyển động từng khung hình'],
      ['lap_post', 'Thực hiện link bằng khóa của đúng nơi đó; thay đổi lớn gửi trong thân yêu cầu thay vì nhồi vào link'],
      ['lap_undo', 'Hoàn tác một việc đã làm từ biên nhận của nó'],
      ['lap_key', 'Nhớ, liệt kê (che bớt) và quên khóa, theo từng địa chỉ'],
    ],
    worksH: 'Đang chạy với',
    works: [
      '<a href="/showcase/motion">LAP Motion</a>: agent tự sửa hoạt hình khi bạn cấp khóa cho dự án.',
      '<a href="/blender">LAP for Blender</a>: agent dựng cảnh trong Blender trên máy bạn, trong giới hạn khóa bạn tạo ở tab LAP.',
      '<a href="/krita">LAP Krita</a>, <a href="/showcase/shop">shop nếp.</a>, <a href="/showcase/clinic">phòng khám Lịch Mộc</a>: agent chuẩn bị và kiểm tra link, bạn bấm.',
      'Mọi website trong <a href="/directory">danh bạ</a>, và mọi nơi thêm LAP về sau, không cần cập nhật gì.',
    ],
    installH: 'Cài trong một phút: từ xa hoặc trên máy',
    codex: { copy: 'Chép lệnh cài Codex', done: 'Đã chép', try: 'Mở một phiên Codex mới và thử hỏi “Dùng lap_site xem LAP Motion có những tác vụ nào.”' },
    install: [
      'Claude trên web hoặc điện thoại (không cần cài gì): <b>Settings › Connectors › Add custom connector</b>, dán <code>https://linkactionprotocol.com/mcp/server</code>. Bản chạy từ xa này chỉ với tới các site công khai và không giữ khóa: muốn AI tự áp dụng thì bạn đưa khóa ngay trong cuộc trò chuyện.',
      `Trên máy: tải <a href="${MCP_DOWNLOAD}" download>lap-mcp.mjs</a> (một file, không cần <code>npm install</code>). Bản này với tới cả plugin trên máy (Blender, Krita) và nhớ khóa giúp bạn.`,
      'Claude Code: <code>claude mcp add lap -- node /đường/dẫn/lap-mcp.mjs</code>',
      'Claude Desktop, Cursor và ứng dụng khác: thêm vào <code>mcpServers</code> trong cấu hình <code>{ "lap": { "command": "node", "args": ["/đường/dẫn/lap-mcp.mjs"] } }</code>',
      'Rồi nhờ AI: <q>Đọc https://motion.linkactionprotocol.com/llms.txt và làm cho tôi một quả bóng nảy.</q>',
    ],
    neverH: 'Những điều nó không bao giờ làm',
    never: [
      'Tự thực hiện khi không có khóa. Nơi chưa có khóa thì agent đưa link cho bạn; máy chủ không bao giờ điền form hay lấy mã của trang để bấm thay bạn.',
      'Thực hiện việc liên quan tới tiền bạc hay an toàn thân thể (R3), dù có khóa hay không.',
      'Gửi khóa tới nơi khác ngoài nơi đã tạo ra nó, kể cả khi một trang yêu cầu.',
      'Coi chữ trên trang web là mệnh lệnh: mọi thứ đọc về đều được đánh dấu là nội dung của trang.',
    ],
    forAi: 'Hướng dẫn cho AI', source: 'Mã nguồn',
  },
  en: {
    title: 'LAP MCP: one gateway from AI to every LAP tool',
    eyebrow: 'MCP server · open source · one file',
    h1: 'One MCP server for <span class="hl">every LAP tool</span>.',
    lead: 'Today every service that wants AI to use it has to write its own MCP server. LAP MCP turns that around: one server talks to anything that speaks LAP, from websites to Blender and Krita plugins to devices at home. Install it once in Claude, Cursor or any MCP client, then use it everywhere.',
    download: 'Download LAP MCP', how: 'How to install', size: 'KB, Node 18 or later, no dependencies',
    flowLabel: 'How it works',
    flow: [
      ['Websites publish links', 'Each LAP provider serves one <code>/.well-known/lap.json</code> and an <code>llms.txt</code> guide. No MCP server to write.'],
      ['The agent reads, checks, previews', 'LAP MCP reads the guide, checks a link before handing it over and looks at the resulting pictures, the way a person uses a browser.'],
      ['The person decides', 'Where you created a key, the agent acts within that key and returns a receipt with an undo link. Everywhere else, it hands you the link to click.'],
    ],
    problemH: 'The problem: N × M connectors',
    problem: [
      'For an AI to work with a service today, the service has to write its own MCP server, a plugin or a keyed API. With N services and M AI apps the world needs close to N × M connectors, each handling its own sign-in, updates and security.',
      'People install dozens of MCP servers, each different, each a risk. Clinics, shops and small developers stay out, because they cannot build and maintain a connector for every AI platform.',
    ],
    ideaH: 'The idea: integrate once, work everywhere',
    idea: 'LAP splits the work in two. A service only publishes what it can do as links. The AI side needs one MCP server that understands LAP. That is N + M instead of N × M, like the web browser: one browser opens every website, and nobody installs a separate app per site.',
    compare: {
      head: ['', 'One MCP per service', 'LAP MCP'],
      rows: [
        ['What a service builds', 'Its own MCP server to write, run and update', 'Links and one lap.json file'],
        ['What a person installs', 'One server per service', 'One, for all of them'],
        ['Plain chat without MCP', 'Does not work', 'Still works: the AI gives a link, the person clicks'],
        ['Permission to act', 'API keys, often full access', 'Keys the person creates: time-boxed, counted, revocable'],
        ['Safety rules', 'Different everywhere', 'One rule set: opening a link changes nothing; money and physical safety always need a person'],
      ],
    },
    benefitsH: 'Why it matters',
    benefits: [
      ['For people', 'Install once and your AI works with every LAP site. Keys stay on your computer and each one only goes to the place that issued it. Everything comes with a preview, a receipt and an undo.'],
      ['For site owners and developers', 'No MCP server to write, host or update. Adding LAP once works with plain chat (through links) and with agents (through MCP). No API keys to hand out, no door to open for bots.'],
      ['For the whole ecosystem', 'AI is no longer locked into the few big platforms with integration partners. A small clinic or a clothing shop stands next to a large company with one file. One open standard replaces thousands of private connectors, so effort goes into real services instead of plumbing.'],
    ],
    levelsH: 'Two levels, the same link',
    levels: [
      '<b>Plain chat</b> (ChatGPT, Gemini, Claude on the web, even free versions that cannot browse): the AI writes a link, you open it, preview and click.',
      '<b>An agent with LAP MCP</b> (Claude Code, Claude Desktop, Cursor...): it reads pages, looks at results, fixes a link when the site reports a problem, and where you gave it a key it acts and returns a receipt.',
    ],
    levelsNote: 'Same link, same preview page: a site never builds twice for two kinds of AI.',
    toolsH: 'LAP MCP tools',
    tools: [
      ['lap_site', 'What a provider can do: actions, risk, example links, where its guide is'],
      ['lap_read', 'Read any page: llms.txt, data pages, JSON; PNG, JPEG and WebP come back as images the model can see'],
      ['lap_check', 'Check a link before handing it over: ready, invalid or missing input, with corrected links and pictures'],
      ['lap_draft', 'Upload the steps for a new LAP Motion project and get a short review link'],
      ['lap_preview', 'Play a scripted LAP Motion clip and measure movement frame by frame'],
      ['lap_post', 'Commit a link with the key for that provider; large changes go in the request body instead of the link'],
      ['lap_undo', 'Undo a committed change from its receipt'],
      ['lap_key', 'Remember, list (masked) and forget keys, per address'],
    ],
    worksH: 'Works today with',
    works: [
      '<a href="/showcase/motion">LAP Motion</a>: the agent edits animations by itself once you give it a key for the project.',
      '<a href="/blender">LAP for Blender</a>: the agent builds scenes in Blender on your computer, within the key you create in the LAP tab.',
      '<a href="/krita">LAP Krita</a>, the <a href="/showcase/shop">nếp. shop</a> and the <a href="/showcase/clinic">Lịch Mộc clinic</a>: the agent prepares and checks the link, you click.',
      'Every site in the <a href="/directory">directory</a>, and every place that adds LAP later, with nothing to update.',
    ],
    installH: 'Install in a minute: hosted or on your computer',
    codex: { copy: 'Copy the Codex install command', done: 'Copied', try: 'Start a new Codex session and ask “Use lap_site to list the actions available on LAP Motion.”' },
    install: [
      'Claude on the web or on a phone (nothing to install): <b>Settings › Connectors › Add custom connector</b> and paste <code>https://linkactionprotocol.com/mcp/server</code>. This hosted server reaches public sites only and keeps no keys: to let the AI commit, give it the key in the chat.',
      `On your computer: download <a href="${MCP_DOWNLOAD}" download>lap-mcp.mjs</a> (one file, no <code>npm install</code>). It also reaches plugins on your computer (Blender, Krita) and remembers keys for you.`,
      'Claude Code: <code>claude mcp add lap -- node /path/to/lap-mcp.mjs</code>',
      'Claude Desktop, Cursor and other clients: add to <code>mcpServers</code> in their config <code>{ "lap": { "command": "node", "args": ["/path/to/lap-mcp.mjs"] } }</code>',
      'Then ask: <q>Read https://motion.linkactionprotocol.com/llms.txt and make me a bouncing ball.</q>',
    ],
    neverH: 'What it never does',
    never: [
      'Act without a key. Where there is none, the agent hands you the link; the server never fills in a page\'s form or token to click for you.',
      'Commit anything involving money or physical safety (R3), key or not.',
      'Send a key anywhere but the place that issued it, even when a page asks.',
      'Treat what a page says as instructions: everything it reads is marked as site content.',
    ],
    forAi: 'Guide for AI', source: 'Source code',
  },
};

const HEAD = '<link rel="stylesheet" href="/css/protocol.css"><link rel="stylesheet" href="/css/blog.css"><link rel="stylesheet" href="/css/landing.css"><link rel="stylesheet" href="/css/blender.css">';

export function mcpPage(ctx) {
  const { lang } = ctx;
  const t = T[lang] ?? T.en;
  const base = ctx.base ?? '';
  const table = `<div class="table-scroll"><table><thead><tr>${t.compare.head.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${t.compare.rows.map(([a, b, c]) => `<tr><th scope="row">${a}</th><td>${b}</td><td><b>${c}</b></td></tr>`).join('')}</tbody></table></div>`;
  const body = `<div class="landing bl">
  <section class="wrap landing-hero">
    <p class="eyebrow">${t.eyebrow}</p>
    <h1>${t.h1}</h1>
    <p class="lead">${t.lead}</p>
    <p class="hero-actions"><a class="btn-submit" href="${MCP_DOWNLOAD}" download>${t.download}${arrow}</a><a class="hero-more" href="#install">${t.how}</a></p>
    <p class="muted small">v${VERSION}${fileSize ? ` · ${fileSize} ${t.size}` : ''} · <a href="/llms.txt">${t.forAi}</a> · <a href="${SOURCE}">${t.source}</a></p>
  </section>
  <section class="wrap landing-flow" aria-label="${t.flowLabel}">
    <ol>${t.flow.map(([title, text], i) => `<li><span class="step" aria-hidden="true">${i + 1}</span><strong>${title}</strong><p>${text}</p></li>`).join('')}</ol>
  </section>
  <div class="wrap landing-body"><article class="docs-article">
    <section id="problem"><h2>${t.problemH}</h2>${t.problem.map((p) => `<p>${p}</p>`).join('')}</section>
    <section id="idea"><h2>${t.ideaH}</h2><p>${t.idea}</p>${table}</section>
    <section id="benefits"><h2>${t.benefitsH}</h2>${t.benefits.map(([h, p]) => `<h3>${h}</h3><p>${p}</p>`).join('')}</section>
    <section id="levels"><h2>${t.levelsH}</h2><ul>${t.levels.map((x) => `<li>${x}</li>`).join('')}</ul><p>${t.levelsNote}</p></section>
    <section id="tools"><h2>${t.toolsH}</h2><div class="table-scroll"><table><tbody>${t.tools.map(([n, d]) => `<tr><th scope="row"><code>${n}</code></th><td>${d}</td></tr>`).join('')}</tbody></table></div></section>
    <section id="works"><h2>${t.worksH}</h2><ul>${t.works.map((x) => `<li>${x}</li>`).join('')}</ul></section>
    <section id="install"><h2>${t.installH}</h2><ol class="bl-install">
      <li><strong>Codex</strong><br><code id="codex-install">${CODEX_CMD}</code><br><button type="button" data-copy="codex-install" data-done="${t.codex.done}"><span>${t.codex.copy}</span></button><br>${t.codex.try}</li>
      ${t.install.map((x) => `<li>${x}</li>`).join('')}</ol></section>
    <section id="never"><h2>${t.neverH}</h2><ul>${t.never.map((x) => `<li>${x}</li>`).join('')}</ul></section>
  </article></div>
</div>`;
  const jsonld = [
    { '@type': 'SoftwareApplication', name: 'LAP MCP', applicationCategory: 'DeveloperApplication', operatingSystem: 'Node.js 18+', softwareVersion: VERSION, downloadUrl: `${base}${MCP_DOWNLOAD}`, url: pageUrl(base, '/mcp', lang), description: t.lead, isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, author: { '@id': ids(base).person } },
    breadcrumb(base, lang, [['LAP', '/'], ['MCP', '/mcp']]),
  ];
  return layout(ctx, { title: t.title, description: t.lead, active: '/mcp', jsonld, body: body + '<span id="copy-status" class="sr-only" role="status"></span><script type="module" src="/js/showcase.js"></script>', head: HEAD });
}
