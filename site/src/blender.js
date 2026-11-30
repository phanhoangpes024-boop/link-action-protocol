// LAP for Blender on the website: the human page (/blender), the agent guide (/blender/llms.txt) and a
// hand-over page (/blender/go) for chats that cannot show links to 127.0.0.1. Facts come from the add-on's
// ops.json through blender/guide.mjs, the same source the add-on serves (INV-9).
import { statSync } from 'node:fs';
import { e, layout } from './render.js';
import { breadcrumb, ids, pageUrl } from './seo.js';
import { SPEC, LOCAL, PUBLIC, examples, guideText } from '../../blender/guide.mjs';

export { guideText, LOCAL };
const ZIP = '/downloads/lap_blender.zip';
const zipSize = (() => {
  try { return Math.round(statSync(new URL('../public/downloads/lap_blender.zip', import.meta.url)).size / 1024); } catch { return null; }
})();
const arrow = '<svg class="ui-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-5-5 5 5-5 5"/></svg>';

const T = {
  vi: {
    title: 'LAP cho Blender: điều khiển Blender bằng một đường link',
    eyebrow: 'Add-on Blender · mã nguồn mở',
    h1: 'Bất kỳ AI nào cũng điều khiển được <span class="hl">Blender</span>, bằng một đường link.',
    lead: 'ChatGPT, Claude, Gemini hay Claude Code viết một link. Mở ra là thấy ảnh render trước và sau; bạn bấm Áp dụng thì cảnh trong Blender mới đổi, và luôn hoàn tác được. Không cài gì cho AI, không có dòng code nào chạy trong Blender.',
    download: 'Tải add-on', how: 'Xem cách hoạt động', size: 'KB, Blender 4.2 trở lên',
    flowLabel: 'Cách hoạt động',
    flow: [
      ['Chép cảnh cho AI', 'Bảng LAP trong Blender có nút <b>Copy scene for AI</b>: một đoạn có sẵn tên vật thể, vị trí, kích thước. Dán vào khung chat rồi nói bạn muốn gì.'],
      ['AI viết một đường link', '<code>127.0.0.1:8795/edit?ops=add:table,name=Desk;add:laptop,at=0/0/0.75;world:sky=sunset</code>'],
      ['Xem ảnh trước và sau, bấm Áp dụng', 'Một Blender chạy nền render từ bản sao cảnh, nên cảnh thật không bị đụng tới cho đến khi bạn bấm. Mỗi lần áp dụng là một bước Ctrl+Z.'],
    ],
    installH: 'Cài trong một phút',
    install: [
      `Tải <a href="${ZIP}">lap_blender.zip</a>.`,
      'Trong Blender 4.2 trở lên: <b>Edit › Preferences › Get Extensions</b>, bấm mũi tên góc phải, chọn <b>Install from Disk</b> rồi chọn file zip.',
      'Trong khung 3D bấm <b>N</b>, mở tab <b>LAP</b>: thấy dòng <code>Listening: http://127.0.0.1:8795</code> là xong.',
      'Bấm <b>Copy scene for AI</b>, dán vào ChatGPT, Claude hoặc Gemini và nói điều bạn muốn.',
    ],
    tryH: 'Thử ngay khi Blender đang mở',
    tryLead: 'Các link này mở thẳng trang xem trước trên máy bạn. Chưa có gì thay đổi cho đến khi bạn bấm Áp dụng.',
    compareH: 'Khác Blender MCP ở đâu',
    compare: [['', 'Blender MCP', 'LAP cho Blender'], ['AI dùng được', 'AI trên máy có hỗ trợ MCP', 'Bất kỳ AI nào, kể cả ChatGPT trên web'], ['AI gửi gì', 'Code Python tùy ý', 'Các bước đã khai báo, không có code'], ['Trước khi đổi cảnh', 'Không xem trước', 'Ảnh render trước và sau'], ['Khi sai', 'Có thể hỏng file', 'Một nút Hoàn tác, hoặc Ctrl+Z'], ['Prompt injection', 'Có thể chạy code lạ', 'Không có code để chạy']],
    agentH: 'Với Claude Code và agent chạy trên máy',
    agent: 'Agent đọc <code>http://127.0.0.1:8795/llms.txt</code> (có sẵn cảnh đang mở), mở link với <code>&amp;lap=json</code> để thấy lỗi và gợi ý, xem ảnh xem trước rồi tự sửa link. Khi ưng, nó đưa bạn đúng một link cuối. Agent không tự áp dụng được: nút Áp dụng là của bạn.',
    vocabH: 'AI làm được gì', ops: 'Thao tác', kits: 'Đồ dựng sẵn', shapes: 'Hình khối', presets: 'Vật liệu', skies: 'Bầu trời',
    safeH: 'An toàn', safe: ['Add-on chỉ nghe ở 127.0.0.1: máy khác và trang web khác không gửi lệnh vào được.', 'Mở link chỉ để xem; áp dụng cần chính trang xem trước của add-on.', 'Link không chứa code. Mỗi thao tác có giới hạn (tối đa 60 bước, 200 vật thể) để Blender không bị treo.'],
    forAi: 'Hướng dẫn cho AI', source: 'Mã nguồn',
    goTitle: 'Mở trong Blender', goLead: 'Trợ lý AI đã chuẩn bị thay đổi này cho cảnh Blender trên máy bạn. Bấm nút để mở trang xem trước của add-on LAP cho Blender. Chưa có gì thay đổi cho đến khi bạn bấm Áp dụng ở đó.',
    goSteps: 'Các bước trong link', goOpen: 'Mở trang xem trước trong Blender', goMissing: 'Chưa cài add-on hoặc Blender chưa mở? Nút trên sẽ không mở được.', goInstall: 'Cài LAP cho Blender', goEmpty: 'Link chưa có bước nào.',
  },
  en: {
    title: 'LAP for Blender: control Blender with a single link',
    eyebrow: 'Blender add-on · open source',
    h1: 'Any AI can drive <span class="hl">Blender</span> with a single link.',
    lead: 'ChatGPT, Claude, Gemini or Claude Code writes a link. Opening it shows rendered before and after images; the scene in Blender only changes when you click Apply, and you can always undo. Nothing to install for the AI, and no code ever runs in Blender.',
    download: 'Download the add-on', how: 'See how it works', size: 'KB, Blender 4.2 or later',
    flowLabel: 'How it works',
    flow: [
      ['Copy the scene for the AI', 'The LAP panel in Blender has a <b>Copy scene for AI</b> button: a ready prompt with object names, positions and sizes. Paste it into the chat and say what you want.'],
      ['The AI writes a link', '<code>127.0.0.1:8795/edit?ops=add:table,name=Desk;add:laptop,at=0/0/0.75;world:sky=sunset</code>'],
      ['See before and after, click Apply', 'A background Blender renders a copy of the scene, so the real one is untouched until you click. Every apply is one Ctrl+Z step.'],
    ],
    installH: 'Install in a minute',
    install: [
      `Download <a href="${ZIP}">lap_blender.zip</a>.`,
      'In Blender 4.2 or later: <b>Edit › Preferences › Get Extensions</b>, open the arrow menu at the top right, choose <b>Install from Disk</b> and pick the zip.',
      'In the 3D view press <b>N</b> and open the <b>LAP</b> tab: <code>Listening: http://127.0.0.1:8795</code> means it is ready.',
      'Click <b>Copy scene for AI</b>, paste into ChatGPT, Claude or Gemini and say what you want.',
    ],
    tryH: 'Try it while Blender is open',
    tryLead: 'These links open the preview page on your computer. Nothing changes until you click Apply.',
    compareH: 'How it differs from Blender MCP',
    compare: [['', 'Blender MCP', 'LAP for Blender'], ['Which AI', 'A desktop AI with MCP', 'Any AI, even ChatGPT on the web'], ['What the AI sends', 'Any Python code', 'Declared steps, no code'], ['Before the scene changes', 'No preview', 'Rendered before and after'], ['When it is wrong', 'The file can break', 'One Undo button, or Ctrl+Z'], ['Prompt injection', 'Can run foreign code', 'There is no code to run']],
    agentH: 'With Claude Code and agents on your computer',
    agent: 'The agent reads <code>http://127.0.0.1:8795/llms.txt</code> (it includes the open scene), opens links with <code>&amp;lap=json</code> to see problems and fixes, looks at the preview images and corrects the link. When it is right, it hands you one final link. Agents cannot apply: the Apply button is yours.',
    vocabH: 'What the AI can do', ops: 'Operations', kits: 'Ready-made objects', shapes: 'Shapes', presets: 'Materials', skies: 'Skies',
    safeH: 'Safety', safe: ['The add-on listens on 127.0.0.1 only: other computers and other websites cannot send it anything.', 'Opening a link only previews; applying needs the add-on\'s own preview page.', 'Links carry no code. Every operation has limits (60 steps, 200 objects) so Blender never hangs.'],
    forAi: 'Guide for AI', source: 'Source code',
    goTitle: 'Open in Blender', goLead: 'An AI assistant prepared this change for the Blender scene on your computer. Click the button to open the LAP for Blender preview page. Nothing changes until you click Apply there.',
    goSteps: 'Steps in this link', goOpen: 'Open the preview in Blender', goMissing: 'Add-on not installed or Blender closed? The button will not open.', goInstall: 'Install LAP for Blender', goEmpty: 'This link has no steps.',
  },
};

const HEAD = '<link rel="stylesheet" href="/css/protocol.css"><link rel="stylesheet" href="/css/blog.css"><link rel="stylesheet" href="/css/showcase.css"><link rel="stylesheet" href="/css/landing.css"><link rel="stylesheet" href="/css/blender.css">';

export function blenderPage(ctx) {
  const { lang } = ctx;
  const t = T[lang] ?? T.en;
  const base = ctx.base ?? '';
  const list = (items) => `<ol class="bl-install">${items.map((x) => `<li>${x}</li>`).join('')}</ol>`;
  const vocab = `<dl class="bl-vocab">
    <dt>${t.ops}</dt><dd>${Object.keys(SPEC.ops).map((k) => `<code>${k}</code>`).join(' ')}</dd>
    <dt>${t.kits}</dt><dd>${Object.keys(SPEC.kits).map((k) => `<code>${k}</code>`).join(' ')}</dd>
    <dt>${t.shapes}</dt><dd>${Object.keys(SPEC.shapes).map((k) => `<code>${k}</code>`).join(' ')}</dd>
    <dt>${t.presets}</dt><dd>${Object.keys(SPEC.presets).map((k) => `<code>${k}</code>`).join(' ')}</dd>
    <dt>${t.skies}</dt><dd>${Object.keys(SPEC.skies).map((k) => `<code>${k}</code>`).join(' ')}</dd>
  </dl>`;
  const table = `<div class="table-wrap"><table><thead><tr>${t.compare[0].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${t.compare.slice(1).map((r) => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td><td><strong>${r[2]}</strong></td></tr>`).join('')}</tbody></table></div>`;
  const body = `<div class="landing bl">
  <section class="wrap landing-hero bl-hero">
    <div>
      <p class="eyebrow">${t.eyebrow}</p>
      <h1>${t.h1}</h1>
      <p class="lead">${t.lead}</p>
      <p class="hero-actions"><a class="btn-submit" href="${ZIP}" download>${t.download}${arrow}</a><a class="hero-more" href="/showcase/blender">${t.how}</a></p>
      <p class="muted small">v${SPEC.version}${zipSize ? ` · ${zipSize} ${t.size}` : ''} · <a href="/blender/llms.txt">${t.forAi}</a> · <a href="https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/blender">${t.source}</a></p>
    </div>
    <figure class="bl-render"><img src="/images/demo/blender-render.webp" alt="" width="1280" height="800"></figure>
  </section>
  <section class="wrap landing-flow" aria-label="${t.flowLabel}">
    <ol>${t.flow.map(([title, text], i) => `<li><span class="step" aria-hidden="true">${i + 1}</span><strong>${title}</strong><p>${text}</p></li>`).join('')}</ol>
  </section>
  <div class="wrap landing-body"><article class="docs-article">
    <section id="install"><h2>${t.installH}</h2>${list(t.install)}</section>
    <section id="try"><h2>${t.tryH}</h2><p>${t.tryLead}</p><ul>${examples(LOCAL).map((x) => `<li><a href="${e(x.url)}" rel="nofollow">${e(x[lang] ?? x.en)}</a></li>`).join('')}</ul></section>
    <section id="compare"><h2>${t.compareH}</h2>${table}</section>
    <section id="agents"><h2>${t.agentH}</h2><p>${t.agent}</p></section>
    <section id="vocabulary"><h2>${t.vocabH}</h2>${vocab}</section>
    <section id="safety"><h2>${t.safeH}</h2><ul>${t.safe.map((x) => `<li>${x}</li>`).join('')}</ul></section>
  </article></div>
</div>`;
  const jsonld = [
    { '@type': 'SoftwareApplication', name: 'LAP for Blender', applicationCategory: 'DesignApplication', operatingSystem: 'Windows, macOS, Linux (Blender 4.2+)', softwareVersion: SPEC.version, downloadUrl: `${base}${ZIP}`, url: pageUrl(base, '/blender', lang), description: t.lead, isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, author: { '@id': ids(base).person }, image: `${base}/images/demo/blender-render.webp` },
    breadcrumb(base, lang, [['LAP', '/'], ['Blender', '/blender']]),
  ];
  return layout(ctx, { title: t.title, description: t.lead, active: '/showcase', jsonld, image: '/images/og/demo-blender.jpg', body, head: HEAD });
}

/** Hand-over page: shows the steps and links to the same query on 127.0.0.1. Opening it changes nothing. */
export function blenderGoPage(ctx, query) {
  const { lang } = ctx;
  const t = T[lang] ?? T.en;
  const ops = String(query.get('ops') ?? '');
  const steps = ops.split(/[;\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, SPEC.limits.steps);
  const keep = new URLSearchParams();
  for (const k of ['ops', 'scene', 'title']) if (query.get(k)) keep.set(k, query.get(k).slice(0, SPEC.limits.link_chars));
  keep.set('lang', lang);
  const target = `${LOCAL}/edit?${keep.toString()}`;
  const body = `<div class="wrap narrow bl-go">
    <p class="eyebrow">LAP · Blender</p>
    <h1>${t.goTitle}</h1>
    <p class="lead">${t.goLead}</p>
    ${steps.length ? `<h2>${t.goSteps} (${steps.length})</h2><ol class="bl-steps">${steps.map((s) => `<li><code>${e(s)}</code></li>`).join('')}</ol>
    <p class="hero-actions"><a class="btn-submit" href="${e(target)}">${t.goOpen}${arrow}</a></p>` : `<p>${t.goEmpty}</p>`}
    <p class="muted">${t.goMissing} <a href="/blender">${t.goInstall}</a></p>
  </div>`;
  return layout(ctx, { title: t.goTitle, body, noindex: true, head: '<link rel="stylesheet" href="/css/landing.css"><link rel="stylesheet" href="/css/blender.css">' });
}
