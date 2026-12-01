// LAP Krita on the website: the human page (/krita, and / on krita.linkactionprotocol.com) and the agent guide.
// Facts come from the plugin's config.json through krita/guide.mjs, the same file the plugin reads (INV-9).
import { statSync } from 'node:fs';
import { e, layout } from './render.js';
import { breadcrumb, ids, pageUrl } from './seo.js';
import { SPEC, LOCAL, examples, guideText } from '../../krita/guide.mjs';

export { guideText, LOCAL };
const ZIP = '/downloads/lap_krita.zip';
const zipSize = (() => {
  try { return Math.round(statSync(new URL('../public/downloads/lap_krita.zip', import.meta.url)).size / 1024); } catch { return null; }
})();
const arrow = '<svg class="ui-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-5-5 5 5-5 5"/></svg>';

const T = {
  vi: {
    title: 'LAP Krita: vẽ trong Krita bằng một đường link',
    eyebrow: 'Plugin Krita · mã nguồn mở',
    h1: 'Bất kỳ AI nào cũng vẽ được trong <span class="hl">Krita</span>, bằng một đường link.',
    lead: 'ChatGPT, Claude hay Gemini viết một link với các bước vẽ: layer, hình, gradient, nét, chữ. Mở ra là thấy ảnh trước và sau; bạn bấm áp dụng thì Krita mở kết quả thành tài liệu mới, đủ từng layer để bạn vẽ tiếp. Bản gốc giữ nguyên, không file nào bị ghi đè.',
    download: 'Tải plugin', how: 'Xem cách hoạt động', size: 'KB, Krita 5 trở lên',
    flowLabel: 'Cách hoạt động',
    flow: [
      ['Nói điều bạn muốn vẽ', 'Hoặc chia sẻ tài liệu đang mở bằng <b>Tools › Scripts › LAP · Chia sẻ tài liệu đang mở</b> để AI thấy kích thước và các layer (không thấy tên file, không thấy đường dẫn).'],
      ['AI viết một đường link', '<code>127.0.0.1:8796/create?ops=layer:sky;gradient:navy/teal;layer:sun;ellipse:440/100/180/180,color=coral</code>'],
      ['Xem trước và sau, bấm áp dụng', 'Trang chạy trên máy bạn vẽ thử ngay trong trình duyệt. Áp dụng thì Krita mở một tài liệu mới có layer; muốn bỏ thì đóng tab đó.'],
    ],
    installH: 'Cài trong một phút',
    install: [
      `Tải <a href="${ZIP}">lap_krita.zip</a>.`,
      'Trong Krita: <b>Tools › Scripts › Import Python Plugin from File</b>, chọn file zip.',
      'Bật <b>LAP Krita</b> ở <b>Settings › Configure Krita › Python Plugin Manager</b>, rồi khởi động lại Krita.',
      'Chọn <b>Tools › Scripts › LAP · Mở trang xem trước</b>: trang <code>http://127.0.0.1:8796</code> mở ra là xong.',
    ],
    tryH: 'Thử ngay khi Krita đang mở',
    tryLead: 'Các link này mở trang xem trước trên máy bạn. Chưa có gì thay đổi cho đến khi bạn bấm áp dụng.',
    agentH: 'Với Claude Code và agent chạy trên máy',
    agent: 'Agent đọc <code>http://127.0.0.1:8796/llms.txt</code>, các tài liệu bạn đã chia sẻ ở <code>/documents.txt</code>, bảng lệnh và màu ở <code>/commands.txt</code>. Nó mở link với <code>&amp;lap=json</code> để thấy lỗi và gợi ý rồi tự sửa, nhưng luôn đưa bạn link cuối để bấm: bản này không cấp quyền tự áp dụng cho agent.',
    vocabH: 'AI làm được gì', ops: 'Thao tác', colors: 'Màu có tên', blends: 'Chế độ hòa trộn', limits: 'Giới hạn',
    limitText: `Khổ 32 đến ${SPEC.limits.canvas} px, tối đa ${SPEC.limits.layers} layer và ${SPEC.limits.operations} thao tác mỗi phương án.`,
    safeH: 'An toàn', safe: ['Plugin chỉ nghe ở 127.0.0.1: máy khác và trang web khác không gửi lệnh vào được.', 'Mở link chỉ để xem; áp dụng cần chính trang xem trước của plugin (cùng nguồn, mã CSRF, khóa idempotency).', 'Kết quả luôn là tài liệu mới; tài liệu gốc không bị sửa, không có file nào bị lưu đè.', 'Không chạy Python, không mở đường dẫn, không tải gì từ mạng. Chữ trong tranh nằm sau dấu #, không đi vào nhật ký máy chủ.'],
    forAi: 'Hướng dẫn cho AI', source: 'Mã nguồn',
  },
  en: {
    title: 'LAP Krita: draw in Krita with a single link',
    eyebrow: 'Krita plugin · open source',
    h1: 'Any AI can draw in <span class="hl">Krita</span> with a single link.',
    lead: 'ChatGPT, Claude or Gemini writes a link with drawing steps: layers, shapes, gradients, strokes, text. Opening it shows the picture before and after; when you confirm, Krita opens the result as a new document with every layer, ready for you to keep painting. The original stays as it was and no file is overwritten.',
    download: 'Download the plugin', how: 'See how it works', size: 'KB, Krita 5 or later',
    flowLabel: 'How it works',
    flow: [
      ['Say what you want drawn', 'Or share the open document with <b>Tools › Scripts › LAP · Chia sẻ tài liệu đang mở</b> (share the open document) so the AI sees its size and layers (never the file name or path).'],
      ['The AI writes a link', '<code>127.0.0.1:8796/create?ops=layer:sky;gradient:navy/teal;layer:sun;ellipse:440/100/180/180,color=coral</code>'],
      ['See before and after, confirm', 'The page on your computer draws it in the browser first. Confirming opens a new layered document in Krita; close that tab to drop it.'],
    ],
    installH: 'Install in a minute',
    install: [
      `Download <a href="${ZIP}">lap_krita.zip</a>.`,
      'In Krita: <b>Tools › Scripts › Import Python Plugin from File</b> and pick the zip.',
      'Enable <b>LAP Krita</b> in <b>Settings › Configure Krita › Python Plugin Manager</b>, then restart Krita.',
      'Choose <b>Tools › Scripts › LAP · Mở trang xem trước</b> (open the preview page): <code>http://127.0.0.1:8796</code> opening means it is ready.',
    ],
    tryH: 'Try it while Krita is open',
    tryLead: 'These links open the preview page on your computer. Nothing changes until you confirm.',
    agentH: 'With Claude Code and agents on your computer',
    agent: 'The agent reads <code>http://127.0.0.1:8796/llms.txt</code>, the documents you shared at <code>/documents.txt</code> and the operations and colours at <code>/commands.txt</code>. It opens links with <code>&amp;lap=json</code> to see problems and fixes, but always hands you the final link: this version gives agents no permission to apply by themselves.',
    vocabH: 'What the AI can do', ops: 'Operations', colors: 'Named colours', blends: 'Blend modes', limits: 'Limits',
    limitText: `Canvas 32 to ${SPEC.limits.canvas} px, at most ${SPEC.limits.layers} layers and ${SPEC.limits.operations} operations per proposal.`,
    safeH: 'Safety', safe: ['The plugin listens on 127.0.0.1 only: other computers and other websites cannot send it anything.', 'Opening a link only previews; confirming needs the plugin\'s own preview page (same origin, CSRF token, idempotency key).', 'The result is always a new document; the original is not changed and no file is saved over.', 'No Python runs, no paths are opened, nothing is downloaded. Words in the picture stay after the #, out of server logs.'],
    forAi: 'Guide for AI', source: 'Source code',
  },
};

const HEAD = '<link rel="stylesheet" href="/css/protocol.css"><link rel="stylesheet" href="/css/blog.css"><link rel="stylesheet" href="/css/showcase.css"><link rel="stylesheet" href="/css/landing.css"><link rel="stylesheet" href="/css/blender.css">';

/** ctx.sub is set on krita.linkactionprotocol.com, where the page is the home page. */
export function kritaPage(ctx) {
  const { lang } = ctx;
  const t = T[lang] ?? T.en;
  const base = ctx.base ?? '';
  const home = ctx.sub ? '' : '/krita';
  const list = (items) => `<ol class="bl-install">${items.map((x) => `<li>${x}</li>`).join('')}</ol>`;
  const vocab = `<dl class="bl-vocab">
    <dt>${t.ops}</dt><dd>${Object.keys(SPEC.operations).map((k) => `<code>${k}</code>`).join(' ')}</dd>
    <dt>${t.colors}</dt><dd>${Object.keys(SPEC.colors).map((k) => `<code>${k}</code>`).join(' ')}</dd>
    <dt>${t.blends}</dt><dd>${Object.keys(SPEC.blend_modes).map((k) => `<code>${k}</code>`).join(' ')}</dd>
    <dt>${t.limits}</dt><dd>${t.limitText}</dd>
  </dl>`;
  const showcase = ctx.sub ? 'https://linkactionprotocol.com/showcase/krita' : '/showcase/krita';
  const body = `<div class="landing bl">
  <section class="wrap landing-hero bl-hero">
    <div>
      <p class="eyebrow">${t.eyebrow}</p>
      <h1>${t.h1}</h1>
      <p class="lead">${t.lead}</p>
      <p class="hero-actions"><a class="btn-submit" href="${ZIP}" download>${t.download}${arrow}</a><a class="hero-more" href="${showcase}">${t.how}</a></p>
      <p class="muted small">v${SPEC.version}${zipSize ? ` · ${zipSize} ${t.size}` : ''} · <a href="${home}/llms.txt">${t.forAi}</a> · <a href="https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/krita">${t.source}</a></p>
    </div>
    <figure class="bl-render"><img src="/images/demo/krita-render.webp" alt="" width="960" height="540"></figure>
  </section>
  <section class="wrap landing-flow" aria-label="${t.flowLabel}">
    <ol>${t.flow.map(([title, text], i) => `<li><span class="step" aria-hidden="true">${i + 1}</span><strong>${title}</strong><p>${text}</p></li>`).join('')}</ol>
  </section>
  <div class="wrap landing-body"><article class="docs-article">
    <section id="install"><h2>${t.installH}</h2>${list(t.install)}</section>
    <section id="try"><h2>${t.tryH}</h2><p>${t.tryLead}</p><ul>${examples(LOCAL).map((x) => `<li><a href="${e(x.url)}" rel="nofollow">${e(x[lang] ?? x.en)}</a></li>`).join('')}</ul></section>
    <section id="agents"><h2>${t.agentH}</h2><p>${t.agent}</p></section>
    <section id="vocabulary"><h2>${t.vocabH}</h2>${vocab}</section>
    <section id="safety"><h2>${t.safeH}</h2><ul>${t.safe.map((x) => `<li>${x}</li>`).join('')}</ul></section>
  </article></div>
</div>`;
  const path = ctx.sub ? '/' : '/krita';
  const jsonld = [
    { '@type': 'SoftwareApplication', name: 'LAP Krita', applicationCategory: 'DesignApplication', operatingSystem: 'Windows, macOS, Linux (Krita 5+)', softwareVersion: SPEC.version, downloadUrl: `${base}${ZIP}`, url: pageUrl(base, path, lang), description: t.lead, isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, author: { '@id': ids(base).person }, image: `${base}/images/demo/krita-render.webp` },
    breadcrumb(base, lang, [['LAP', '/'], ['Krita', path]]),
  ];
  return layout(ctx, { title: t.title, description: t.lead, active: '/showcase', jsonld, image: '/images/og/demo-krita.jpg', body, head: HEAD });
}
