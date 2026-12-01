// Server-rendered pages. People mostly watch and approve here; agents work through links and read pages.
import { BRAND, inputLabel, TYPES } from './core/vocab.js';
import { fmt } from './core/values.js';
import { apply as applyOps, conditionText, emptyDoc, layersOf } from './core/ops.js';
import { poseSvg } from './core/svg.js';
import { applyM, solve } from './core/runtime.js';
import { effectiveLayer } from './core/doc.js';
import { DRAWN, SAMPLES, SHEET_BODY, SHEET_CLOTHES, SHEET_SAMPLE } from './samples.js';
import { BODY_ROWS, CLOTHES_ROWS, LOOK_MAX, STYLES } from './core/rig.js';
import { opsUrl } from './discovery.js';

export const e = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const REPO = 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/motion';
const time = (iso) => { const d = new Date(iso); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ${d.getUTCDate()}/${d.getUTCMonth() + 1} UTC`; };
const BY = { page: 'bạn bấm', agent: 'agent (có quyền)', undo: 'hoàn tác' };

export function layout({ title, body, bodyClass = '', noindex = false, description = 'Phần mềm hoạt ảnh làm cho AI agent: nhân vật, hoạt ảnh và state machine viết bằng một đường link, xem trước rồi mới áp dụng.' }) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title>
<meta name="description" content="${e(description)}">${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta name="theme-color" content="#1f2430"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="describedby" type="application/json" href="/.well-known/lap.json"><link rel="stylesheet" href="/css/motion.css"></head>
<body class="${e(bodyClass)}">${body}</body></html>`;
}

const top = `<header class="top"><div class="wrap top-in"><a class="brand" href="/" aria-label="${BRAND}, trang chủ"><span class="mark" aria-hidden="true"></span>${BRAND}</a><nav aria-label="Điều hướng"><a href="/draw">Vẽ bằng AI</a><a href="/#samples">Mẫu</a><a href="/#agents">Cho agent</a><a href="/llms.txt">llms.txt</a></nav></div></header>`;
const foot = `<footer class="foot"><div class="wrap foot-in"><span>Một ứng dụng mẫu của <a href="https://linkactionprotocol.com">Link Action Protocol</a>. Dự án là link riêng: ai có link thì xem và đề xuất sửa được, nên chỉ đưa cho người bạn tin.</span><span><a href="/llms.txt">Hướng dẫn cho AI</a> · <a href="/.well-known/lap.json">Manifest</a> · <a href="${REPO}">Mã nguồn</a></span></div></footer>`;

function guideBlock(guide) {
  const linked = e(guide).replace(/https?:\/\/[^\s<>]+/g, (url) => `<a href="${url}">${url.length > 120 ? url.slice(0, 117) + '...' : url}</a>`);
  return `<section class="agent-guide" aria-label="Dành cho trợ lý AI"><div class="wrap"><details><summary>Dành cho trợ lý AI (hướng dẫn đầy đủ)</summary><pre lang="en">${linked}</pre></details></div></section>`;
}

/** A stage the browser player fills. which: key into the page data's docs. */
function stage(which, { controls = true, label = '', big = false } = {}) {
  return `<figure class="stage${big ? ' big' : ''}" data-stage="${e(which)}"${controls ? ' data-controls="1"' : ''}>${label ? `<figcaption>${e(label)}</figcaption>` : ''}<div class="canvas" role="img" aria-label="${e(label || 'Hoạt ảnh')}"><noscript>Bật JavaScript để xem hoạt ảnh chạy.</noscript></div>${controls ? '<div class="controls" aria-label="Điều khiển"></div>' : ''}</figure>`;
}

export function homePage({ guide, base }) {
  const ti = SAMPLES[0];
  const drawn = DRAWN.map((s) => `<article class="sample"><a class="thumb" href="/p/${e(s.pid)}"><img src="/p/${e(s.pid)}/board.png?width=480" alt="${e(s.title)}" loading="lazy" width="480" height="${Math.round(480 * s.h / s.w)}"></a><div class="sample-body"><h3><a href="/p/${e(s.pid)}">${e(s.title)}</a></h3><p>${e(s.note)}</p><p class="small"><a href="${e(s.sheet)}">Ảnh GPT vẽ</a> · <a href="/import">Thử thả ảnh</a> · <a href="/p/${e(s.pid)}/file.txt">file.txt</a></p></div></article>`).join('');
  const cards = drawn + SAMPLES.map((s) => `<article class="sample"><a class="thumb" href="/p/${e(s.pid)}"><img src="/p/${e(s.pid)}/board.png?width=480" alt="${e(s.title)}" loading="lazy" width="480" height="${Math.round(480 * s.h / s.w)}"></a><div class="sample-body"><h3><a href="/p/${e(s.pid)}">${e(s.title)}</a></h3><p>${e(s.note)}</p><p class="small"><a href="${e(opsUrl('/new', s.ops))}">Link tạo (${s.ops.split(';').length} bước)</a> · <a href="/p/${e(s.pid)}/file.txt">file.txt</a></p></div></article>`).join('');
  const prompts = [
    `Đọc ${base}/llms.txt rồi làm cho mình một chú mèo hoạt hình: thở, vẫy đuôi, chớp mắt, bấm vào thì kêu meo (miệng mở). Có state machine để mình bật tắt.`,
    `Đọc ${base}/llms.txt. Mở dự án mẫu ${base}/p/${ti.pid} và thêm cho Tí một cái mũ, đội mũ thì nhảy lên khi được bấm.`,
    `Đọc ${base}/llms.txt rồi làm nút "Đăng ký" có ba trạng thái: thường, rê chuột, bấm xuống, kèm hiệu ứng nảy.`,
  ];
  const body = `${top}<main>
${guideBlock(guide)}
<section class="hero"><div class="wrap hero-in">
  <div class="hero-copy">
    <p class="eyebrow">Phần mềm hoạt ảnh cho AI agent</p>
    <h1>AI dựng hoạt ảnh.<br><em>Bạn chỉ việc xem.</em></h1>
    <p class="lead">Nhân vật, hoạt ảnh và state machine như Rive, nhưng giao diện chính là đường link: agent viết từng bước, đọc lại dự án bằng chữ, xem từng khung hình bằng ảnh. Bạn mở link là thấy chạy, ưng thì bấm Áp dụng, lỡ tay thì hoàn tác.</p>
    <p class="cta"><a class="btn primary" href="/p/${e(ti.pid)}">Chơi với Tí</a><a class="btn ghost" href="#agents">Dùng với AI</a></p>
    <p class="small">Thử ngay bên cạnh: rê chuột để Tí nhìn theo, bấm vào bụng để Tí nhảy, bấm tay phải để Tí vẫy.</p>
  </div>
  ${stage('hero', { label: 'Tí', big: true })}
</div></section>
<section class="wrap steps" aria-label="Cách hoạt động">
  <div><span class="n">1</span><h2>Agent viết link</h2><p>Mỗi bước một dòng: thêm hình, đặt khóa hình, tạo trạng thái. Sai tên thì trang chỉ chỗ và đưa link đã sửa.</p></div>
  <div><span class="n">2</span><h2>Agent tự kiểm tra</h2><p>Đọc <code>file.txt</code>, xem dải khung hình PNG, chạy thử state machine bằng kịch bản. Không cần trình duyệt.</p></div>
  <div><span class="n">3</span><h2>Bạn xem và bấm</h2><p>Trang chiếu trước và sau. Bấm Tạo hoặc Áp dụng mới đổi; mỗi lần có biên nhận và nút hoàn tác.</p></div>
</section>
<section class="wrap drawn" id="draw"><div class="drawn-in">
  <div><p class="eyebrow">Mới · Vẽ bằng AI</p><h2>Một bức vẽ thành nhân vật cử động được</h2>
    <p class="lead">AI vẽ ảnh (ChatGPT, Gemini...) vẽ rất đẹp nhưng không biết làm hoạt ảnh. LAP Motion dựng nhân vật theo tầng như búp bê thay đồ: bộ xương, thân trần, da, rồi quần áo. AI vẽ ảnh vẽ hai bảng có quy ước cứng: bảng thân và bảng quần áo. Bạn thả ảnh vào, phần mềm tách mảnh thành hình vector, gắn thân lên xương, mặc đồ lên thân và làm sẵn 10 hoạt ảnh. Vẽ thêm bảng quần áo là có thêm bộ để thay.</p>
    <ol class="how"><li><a href="/draw">Lấy hai prompt vẽ</a>, dán vào AI vẽ ảnh.</li><li><a href="/import">Thả các ảnh nó vẽ vào đây</a>.</li><li>Bấm Tạo dự án, rồi nhờ AI đổi màu, thêm động tác, thêm bộ đồ.</li></ol>
    <p class="cta"><a class="btn primary" href="/draw">Bắt đầu vẽ</a><a class="btn ghost" href="/import">Thả ảnh có sẵn</a></p></div>
  <figure class="drawn-fig"><img src="${SHEET_BODY}" alt="Bảng thân trần" width="768" height="700" loading="lazy"><img src="${SHEET_CLOTHES}" alt="Bảng quần áo" width="768" height="590" loading="lazy"><img src="/p/${e(DRAWN[0].pid)}/board.png?width=360" alt="Nhân vật Bi sau khi ráp" width="360" height="${Math.round(360 * DRAWN[0].h / DRAWN[0].w)}" loading="lazy"></figure>
</div></section>
<section class="wrap" id="samples"><h2>Mẫu</h2><div class="samples">${cards}</div></section>
<section class="wrap agents" id="agents"><h2>Dùng với trợ lý AI</h2>
  <p class="lead">Dán một câu dưới đây vào ChatGPT, Claude, Gemini hay Claude Code. AI đưa lại một đường link; mở ra là thấy hoạt ảnh chạy.</p>
  <ul class="prompts">${prompts.map((p) => `<li><code>${e(p)}</code></li>`).join('')}</ul>
  <div class="why">
    <div><h3>Làm cho agent trước</h3><p>Không có bảng vẽ kéo thả. Mọi thứ là chữ: agent viết, đọc lại và sửa được từng bước, tốn ít token.</p></div>
    <div><h3>Agent nhìn được chuyển động</h3><p>Agent không xem được video, nên mỗi hoạt ảnh có dải 8 khung hình PNG, mỗi lần chạy state machine có bản ghi chuyển trạng thái.</p></div>
    <div><h3>Người giữ quyền</h3><p>Mặc định agent chỉ đề xuất. Muốn agent tự áp dụng thì bạn cấp khóa có hạn giờ, đếm số lần, thu hồi một nút.</p></div>
  </div>
</section>
<script type="application/json" id="page-data">${json({ docs: { hero: SAMPLES[0].doc }, machine: 'Main' })}</script>
</main>${foot}<script type="module" src="/js/page.js"></script>`;
  return layout({ title: `${BRAND} · Phần mềm hoạt ảnh cho AI agent`, body, bodyClass: 'home' });
}

function issuesHtml(r, fixedUrl) {
  if (!r.issues.length && !r.notes.length) return '';
  const items = r.issues.map((i) => `<li>${e(i.message)}</li>`).join('');
  const notes = r.notes.map((n) => `<li>${e(n)}</li>`).join('');
  return `<section class="issues${r.issues.length ? ' bad' : ''}">${r.issues.length ? `<h2>Link này còn ${r.issues.length} chỗ cần sửa</h2><ul>${items}</ul>${fixedUrl ? `<p><a class="btn small" href="${e(fixedUrl)}">Mở link đã sửa</a></p>` : '<p>Nhờ AI sửa các chỗ trên rồi gửi lại link.</p>'}` : ''}${notes ? `<h3>Ghi chú</h3><ul class="notes">${notes}</ul>` : ''}</section>`;
}

function changesHtml(changes) {
  if (!changes.length) return '';
  return `<details class="changes"><summary>Xem đủ ${changes.length} bước</summary><ol>${changes.map(c => `<li>${e(c)}</li>`).join('')}</ol></details>`;
}

function editRequest({ base, project, preview, sample, doc }) {
  const url = `${base}/p/${project.id}`;
  const context = [
    `Dự án LAP Motion phiên bản ${project.version}: ${url}`,
    `Đọc dữ liệu dự án tại ${url}/file.txt và hướng dẫn tại ${base}/llms.txt.`,
    ...(preview ? [`Bản sửa đang xem: ${preview}`, 'Hãy đưa toàn bộ thay đổi của bản đang xem và góp ý mới vào cùng một link sửa trên phiên bản gốc.'] : []),
    'Trả về một link sửa để mình xem trước và xác nhận. Đặt số bước và phiên bản trước ops trong link.',
  ].join('\n');
  return `<details class="card edit-request" data-edit-request>
    <summary>${preview ? 'Nhờ AI chỉnh tiếp' : sample ? 'Nhờ AI sửa mẫu này' : 'Nhờ AI sửa'}</summary>
    ${sample ? '<p class="small">Khi xác nhận, bản sửa sẽ được lưu thành bản sao của bạn.</p>' : ''}
    <label>Phần muốn sửa <select data-edit-target><option value="">Cả dự án</option>${doc.anims.map(a => `<option value="Hoạt ảnh ${e(a.name)}">Hoạt ảnh · ${e(a.name)}</option>`).join('')}${doc.nodes.map(n => `<option value="Bộ phận ${e(n.name)}">Bộ phận · ${e(n.name)}</option>`).join('')}</select></label>
    <label>Bạn muốn đổi gì? <textarea rows="3" maxlength="2000" data-edit-message placeholder="Ví dụ, cho nhân vật chớp mắt mỗi 2 giây"></textarea></label>
    <button type="button" class="btn" data-edit-copy>Chép yêu cầu cho AI</button>
    <p class="small" role="status" data-edit-status>Dán vào trợ lý bạn đang dùng, rồi mở link xem trước mà trợ lý gửi lại.</p>
    <textarea hidden readonly rows="5" aria-label="Yêu cầu hoàn chỉnh" data-edit-output></textarea>
    <pre hidden data-edit-context>${e(context)}</pre>
  </details>`;
}

function animationReview(before, after) {
  const previous = new Map(before.anims.map(a => [a.name, a]));
  const machineMotions = new Set();
  for (const machine of after.machines) {
    const oldMachine = before.machines.find(m => m.name === machine.name);
    const oldStates = new Map(oldMachine?.states.map(state => [state.name, state]));
    for (const state of machine.states) {
      if (state.anim && JSON.stringify(oldStates.get(state.name)) !== JSON.stringify(state)) machineMotions.add(state.anim);
    }
  }
  return after.anims.flatMap(a => {
    const old = previous.get(a.name);
    const animationChanged = JSON.stringify(a) !== JSON.stringify(old);
    if (!animationChanged && !machineMotions.has(a.name)) return [];
    const duration = old && old.dur !== a.dur ? ` từ ${fmt(old.dur)} ${a.dur > old.dur ? 'lên' : 'xuống'} ${fmt(a.dur)} giây` : '';
    const name = a.name === 'Blink' ? 'Chớp mắt' : a.name === 'Roar' || a.name === 'Fire' ? 'Phun lửa' : a.name;
    const summary = !old ? `Thêm ${name} · ${fmt(a.dur)} giây` : duration ? `${name} · ${a.loop === 'loop' ? 'chu kỳ' : 'thời lượng'}${duration}`
      : animationChanged ? `Đã chỉnh hoạt ảnh ${name}` : `Đã chỉnh trạng thái dùng hoạt ảnh ${name}`;
    return [{ id: a.name, name, summary, animationChanged }];
  });
}

/** The preview for /new and /p/ID/edit. */
export function previewPage({ mode, project, r, before, after, opsText, form, fixedUrl, sample, base, canonical, draft = false }) {
  const isNew = mode === 'new';
  const title = isNew ? `Xem trước: ${after.board.name}` : `Xem trước thay đổi · ${project.doc.board.name}`;
  const ok = !r.issues.length && r.steps.length;
  const review = before ? animationReview(before, after) : [];
  const commit = !ok ? '' : `<form class="commit" method="post" action="${e(form.action)}">
    <input type="hidden" name="ops" value="${e(opsText)}"><input type="hidden" name="token" value="${e(form.token)}"><input type="hidden" name="idem" value="${e(form.idem)}">${form.version !== undefined ? `<input type="hidden" name="version" value="${e(form.version)}">` : ''}
    <button class="btn primary" type="submit"${isNew ? '' : ' name="return_to" value="project"'}>${e(form.label)}</button>${isNew ? ' <button class="btn ghost" type="button" hidden data-save-copy>Lưu và chép link</button>' : ''}<span class="small">${e(form.hint)}</span></form>`;
  const stages = isNew ? stage('after', { label: 'Kết quả', big: true }) : `<section class="review" data-review>
    <div class="review-tools" hidden>
      <div class="review-switch" role="group" aria-label="So sánh"><button class="btn" type="button" data-side="before" aria-pressed="false">Trước</button><button class="btn" type="button" data-side="after" aria-pressed="true">Sau</button></div>
      ${review.filter(a => a.animationChanged).map(a => `<button class="btn" type="button" data-review-anim="${e(a.id)}">Thử ${e(a.name.toLowerCase())}</button>`).join('')}
      <button class="btn" type="button" data-review-live${review.some(a => a.animationChanged) ? '' : ' hidden'}>Thử cả dự án</button>
      <button class="btn" type="button" data-review-pause>Tạm dừng</button>
      <button class="btn" type="button" data-review-replay>Chạy lại</button>
    </div>
    ${stage('before', { label: `Trước · phiên bản ${project.version}`, big: true })}${stage('after', { label: 'Sau khi sửa', big: true })}
  </section>`;
  const inputs = [...new Set(after.machines.flatMap(m => m.inputs.filter(i => ['bool', 'trigger'].includes(i.type)).map(inputLabel)))];
  const body = `${top}<main class="wrap preview">
  <p class="eyebrow">${isNew ? (draft ? 'Bản nháp qua link' : 'Dự án mới') : sample ? 'Dự án mẫu · tạo bản sao có thay đổi' : `Dự án ${e(project.id)} · phiên bản ${project.version}`}</p>
  <h1>${e(title)}</h1>
  ${isNew ? `<p class="lead">${after.nodes.length} bộ phận · ${after.anims.length} hoạt ảnh${inputs.length ? ` · ${e(inputs.join(' · '))}` : ''}</p><p class="small" data-unsaved>Hoạt ảnh đang ở bản xem trước.</p>`
    : `<p class="lead">${e(review[0]?.summary ?? r.changes[0] ?? 'So sánh bản hiện tại và bản sửa.')}</p>${review.length > 1 ? `<ul class="review-summary">${review.slice(1).map(a => `<li>${e(a.summary)}</li>`).join('')}</ul>` : ''}`}
  ${issuesHtml(r, fixedUrl)}
  ${stages}
  ${commit}
  ${ok && isNew ? '<p role="status" data-save-status></p>' : ''}
  ${!isNew ? editRequest({ base, project, preview: canonical, sample, doc: after }) : ''}
  ${changesHtml(r.steps.map(step => step.text))}
  <script type="application/json" id="page-data">${json({ docs: { before, after } })}</script>
</main>${foot}<script type="module" src="/js/page.js"></script>`;
  return layout({ title: `${title} · ${BRAND}`, body, noindex: true });
}

function treeHtml(doc) {
  const walk = (parent) => {
    const kids = doc.nodes.filter((n) => n.parent === parent);
    if (!kids.length) return '';
    return `<ul>${kids.map((n) => `<li><span class="node-name">${e(n.name)}</span> <span class="tag">${e(TYPES[n.type].vi)}</span>${n.props.layer ? ` <span class="tag layer-tag">lớp ${e(n.props.layer)}</span>` : ''}${walk(n.name)}</li>`).join('')}</ul>`;
  };
  return walk(null) || '<p class="small">Chưa có phần nào.</p>';
}

/** Draw layers, front first as in a layer panel, with how many parts each holds. */
function layersHtml(doc) {
  const layers = doc.layers ?? [];
  if (!layers.length) return '<p class="small">Chưa chia lớp: các phần vẽ theo thứ tự trong cây. Dựng bằng <code>skeleton:</code> hoặc thêm <code>layer:TÊN</code> để chia lớp.</p>';
  const byName = new Map(doc.nodes.map((n) => [n.name, n]));
  const count = (l) => doc.nodes.filter((n) => n.type !== 'group' && n.type !== 'bone' && effectiveLayer(doc, n.name, byName) === l).length;
  const loose = count('');
  return `<ol class="layers">${[...layers].reverse().map((l) => `<li><b>${e(l.name)}</b> <span class="small">${count(l.name)} hình${l.visible === false ? ' · đang ẩn' : ''}${l.opacity !== undefined ? ` · mờ ${fmt(l.opacity)}` : ''}</span></li>`).join('')}</ol>${loose ? `<p class="small">${loose} hình chưa thuộc lớp nào (vẽ dưới cùng).</p>` : ''}<p class="small">Trên cùng là lớp vẽ trước nhất. Đổi thứ tự: <code>layer:ArmL,below=Body</code>.</p>`;
}

function machinesHtml(doc) {
  if (!doc.machines.length) return '<p class="small">Chưa có state machine.</p>';
  return doc.machines.map((m) => `<div class="machine"><h3>${e(m.name)}</h3>
    <p class="small">Đầu vào: ${m.inputs.map((i) => `<code>${e(i.name)}</code> ${e(i.type)}`).join(', ') || 'chưa có'}</p>
    ${layersOf(m).map((l) => `<p class="layer"><b>${e(l)}</b> ${m.states.filter((s) => s.layer === l).map((s) => `<span class="st">${e(s.name)}</span>`).join(' ')}</p>`).join('')}
    <ul class="gos">${m.gos.map((g) => `<li>${e(g.from === 'any' ? 'bất kỳ' : g.from)} → ${e(g.to)} ${g.when.length ? `khi <code>${e(g.when.map(conditionText).join(' và '))}</code>` : 'khi chạy xong'}</li>`).join('')}</ul></div>`).join('');
}

export function projectPage({ p, base, sample, grantKey, grants, flash, saved }) {
  const doc = p.doc;
  const url = `${base}/p/${p.id}`;
  const history = [...p.history].reverse().slice(0, 12).map((h) => {
    const r = p.receipts[h.rid];
    const canUndo = !sample && r && r.kind !== 'create' && r.status === 'committed' && p.version === r.version && p.snapshots[r.prev_version];
    return `<li><a href="/p/${e(p.id)}/r/${e(h.rid)}">Phiên bản ${h.version}</a> <span class="small">${e(time(h.at))} · ${e(h.kind === 'create' ? 'tạo mới' : BY[h.by] ?? h.by)}${r?.status === 'undone' ? ' · đã hoàn tác' : ''}</span>${r?.changes?.length ? `<span class="small"> · ${e(r.changes.slice(0, 2).join('; '))}${r.changes.length > 2 ? '…' : ''}</span>` : ''}${canUndo ? `<form method="post" action="/p/${e(p.id)}/r/${e(h.rid)}/undo" class="inline"><button class="btn small" type="submit">Hoàn tác</button></form>` : ''}</li>`;
  }).join('');
  const grantBox = sample ? '' : `<section class="card"><h2>Cho agent tự áp dụng</h2>
    ${grantKey ? `<div class="key"><p>Khóa cho agent (chỉ hiện một lần). Chép rồi dán cho agent:</p><pre id="grant-text">${e(`Bạn được phép tự áp dụng thay đổi cho dự án ${url}\nPOST ${url}/apply\nAuthorization: Bearer ${grantKey}\nContent-Type: application/json\n{"ops": "...", "version": ${p.version}}\nHướng dẫn: ${base}/llms.txt`)}</pre><button class="btn small" type="button" data-copy="grant-text">Chép</button></div>` : ''}
    <p class="small">${grants.length ? `Đang có ${grants.length} khóa: ${grants.map((g) => `còn ${g.left} lần, tới ${e(time(g.until))}`).join('; ')}.` : 'Mặc định agent chỉ đưa link để bạn bấm. Cấp khóa thì agent tự áp dụng được, mỗi lần có biên nhận và hoàn tác.'}</p>
    <form method="post" action="/p/${e(p.id)}/grant" class="grant-form"><label>Trong <select name="minutes"><option value="15">15 phút</option><option value="60" selected>1 giờ</option><option value="240">4 giờ</option><option value="1440">1 ngày</option></select></label><label>Tối đa <select name="applies"><option value="10">10 lần</option><option value="30" selected>30 lần</option><option value="100">100 lần</option></select></label><button class="btn small" type="submit">Tạo khóa cho agent</button></form>
    ${grants.length ? `<form method="post" action="/p/${e(p.id)}/grant/revoke"><button class="btn small danger" type="submit">Thu hồi mọi khóa</button></form>` : ''}
  </section>`;
  const body = `${top}<main class="wrap project">
  ${flash ? `<p class="flash">${e(flash)}</p>` : ''}
  ${saved ? `<div class="flash saved"><strong>${saved.kind === 'create' ? 'Đã lưu bản sao' : 'Đã áp dụng bản sửa'}</strong>
    <a href="/p/${e(p.id)}/r/${e(saved.id)}">Biên nhận</a>
    ${!sample && saved.kind !== 'create' && saved.status === 'committed' && p.snapshots[saved.prev_version]
    ? `<form method="post" action="/p/${e(p.id)}/r/${e(saved.id)}/undo"><button class="btn small" type="submit">Hoàn tác</button></form>` : ''}</div>` : ''}
  <div class="project-head"><div><p class="eyebrow">${sample ? 'Dự án mẫu (chỉ xem; sửa sẽ tạo bản sao)' : `Dự án ${e(p.id)}`} · phiên bản ${p.version}</p><h1>${e(doc.board.name)}</h1><p class="small">${doc.nodes.length} phần · ${doc.anims.length} hoạt ảnh · ${doc.machines.length} state machine · cập nhật ${e(time(p.updated))}</p></div></div>
  <div class="project-grid">
    <div>${stage('doc', { label: doc.board.name, big: true })}
      ${editRequest({ base, project: p, sample, doc })}
      <section class="card"><h2>Hoạt ảnh</h2>${doc.anims.length ? `<ul class="anims">${doc.anims.map((a) => `<li><button type="button" class="chip" data-anim="${e(a.name)}">${e(a.name)}</button> <span class="small">${fmt(a.dur)} giây · ${e(a.loop)}</span> <a class="small" href="/p/${e(p.id)}/anim/${encodeURIComponent(a.name)}.png">khung hình</a></li>`).join('')}</ul><p class="small">Bấm tên để xem riêng hoạt ảnh đó; bấm lại để quay về state machine.</p>` : '<p class="small">Chưa có hoạt ảnh.</p>'}</section>
      <section class="card"><h2>State machine</h2>${machinesHtml(doc)}</section>
    </div>
    <aside>
      <section class="card"><h2>Tệp dự án</h2><p class="small links"><a href="/p/${e(p.id)}/file.txt">file.txt</a> · <a href="/p/${e(p.id)}/board.png">board.png</a> · <a href="/p/${e(p.id)}/project.json">project.json</a></p></section>
      <section class="card"><h2>Dùng ở nơi khác</h2>
        <p class="small">Dán đoạn này vào trang web bất kỳ. Nhân vật chạy luôn state machine; trang gọi <code>set</code>, <code>fire</code> và nghe sự kiện <code>lapmotion</code>.</p>
        <pre id="embed-code">${e(`<script type="module" src="${base}/js/lap-motion.js"></script>\n<lap-motion src="${url}/project.json"></lap-motion>`)}</pre>
        <button class="btn small" type="button" data-copy="embed-code">Chép mã nhúng</button>
        <p class="small links"><a href="/p/${e(p.id)}/export.html">Tải file HTML chạy offline</a> · <a href="/p/${e(p.id)}/embed?bg=0">Trang nền trong suốt (OBS)</a></p></section>
      ${grantBox}
      <section class="card"><h2>Lịch sử</h2><ul class="history">${history || `<li class="small">${sample ? 'Dự án mẫu không có lịch sử.' : 'Chưa có thay đổi.'}</li>`}</ul></section>
      <section class="card"><h2>Lớp vẽ</h2>${layersHtml(doc)}</section>
      <section class="card"><h2>Các phần</h2><div class="tree">${treeHtml(doc)}</div></section>
    </aside>
  </div>
  <script type="application/json" id="page-data">${json({ docs: { doc } })}</script>
</main>${foot}<script type="module" src="/js/page.js"></script>`;
  return layout({ title: `${doc.board.name} · ${BRAND}`, body, noindex: true });
}

export function receiptPage({ p, r, sample }) {
  const latest = p.version === r.version;
  const canUndo = !sample && r.kind !== 'create' && r.status === 'committed' && latest && p.snapshots[r.prev_version];
  const status = r.status === 'undone' ? 'Đã hoàn tác' : r.kind === 'create' ? 'Đã tạo dự án' : r.kind === 'undo' ? 'Đã hoàn tác một thay đổi' : 'Đã áp dụng';
  const body = `${top}<main class="wrap receipt">
  <p class="eyebrow">Biên nhận ${e(r.id)}</p><h1>${e(status)}</h1>
  <p class="lead">Dự án <a href="/p/${e(p.id)}">${e(p.doc.board.name)}</a> · phiên bản ${r.version} · ${e(time(r.at))} · ${e(r.kind === 'create' ? 'tạo mới' : BY[r.by] ?? r.by)}</p>
  ${r.kind === 'create' ? `<p>Đây là link riêng của dự án. Lưu lại để xem và nhờ AI sửa tiếp:</p><p class="bigurl"><a href="/p/${e(p.id)}">/p/${e(p.id)}</a></p>` : ''}
  ${changesHtml(r.changes ?? [])}
  ${canUndo ? `<form method="post" action="/p/${e(p.id)}/r/${e(r.id)}/undo"><button class="btn" type="submit">Hoàn tác thay đổi này</button></form>` : r.status === 'committed' && r.kind !== 'create' && !latest ? '<p class="small">Đã có thay đổi mới hơn; hoàn tác các thay đổi sau trước.</p>' : ''}
  <p><a class="btn primary" href="/p/${e(p.id)}">Mở dự án</a></p>
</main>${foot}<script type="module" src="/js/page.js"></script>`;
  return layout({ title: `${status} · ${BRAND}`, body, noindex: true });
}

export function embedPage({ doc, transparent }) {
  const body = `<main class="embed${transparent ? ' clear' : ''}">${stage('doc', { controls: false })}<script type="application/json" id="page-data">${json({ docs: { doc }, transparent })}</script></main><script type="module" src="/js/page.js"></script>`;
  return layout({ title: `${doc.board.name} · ${BRAND}`, body, bodyClass: 'embed-body', noindex: true });
}

export function messagePage({ title, text, status = 400 }) {
  const body = `${top}<main class="wrap message"><h1>${e(title)}</h1><p class="lead">${e(text)}</p><p><a class="btn" href="/">Về trang chủ</a></p></main>${foot}`;
  return { html: layout({ title: `${title} · ${BRAND}`, body, noindex: true }), status };
}

const ROLE_VI_CLOTHES = { Top: 'áo (không có tay áo)', SleeveL: 'tay áo trái', SleeveR: 'tay áo phải', PantsL: 'ống quần trái', PantsR: 'ống quần phải', ShoeL: 'giày trái', ShoeR: 'giày phải', Dressed: 'nhân vật mặc bộ đồ này, để so' };
const ROLE_VI = { ...ROLE_VI_CLOTHES, Head: 'đầu', HairBack: 'tóc sau', Bangs: 'tóc mái', Torso: 'thân', UpperArmL: 'tay trên trái', UpperArmR: 'tay trên phải', ForearmL: 'cẳng tay trái', ForearmR: 'cẳng tay phải', LegL: 'chân trái', LegR: 'chân phải', EyeL: 'mắt mở trái', EyeR: 'mắt mở phải', Reference: 'hình toàn thân để so', ShutL: 'mắt nhắm trái', ShutR: 'mắt nhắm phải', BrowL: 'lông mày trái', BrowR: 'lông mày phải', MouthRest: 'miệng ngậm', MouthA: 'miệng A', MouthE: 'miệng E', MouthO: 'miệng O', MouthSmile: 'miệng cười lớn', MouthM: 'miệng M' };

// The skeleton the import page builds first, with its bone names, for the draw page.
const SKELETON_ROWS = [
  ['Spine', 'thân', 'áo', 'Body'],
  ['Neck', 'đầu, mắt, lông mày, miệng', 'tóc mái (tóc sau ở lớp Back)', 'Head'],
  ['ShoulderL/R, ElbowL/R', 'tay trên, cẳng tay và bàn tay', 'tay áo, một mảnh uốn theo khuỷu', 'ArmL / ArmR'],
  ['HipL/R, KneeL/R', 'chân và bàn chân, uốn theo gối', 'ống quần uốn theo gối, giày', 'LegL / LegR'],
];
const SKELETON_FIGURE = (() => {
  const doc = applyOps(emptyDoc(), 'board:size=360/430,bg=ffffff;skeleton:human,at=180/415,height=390,body=1').doc;
  const { W } = solve(doc, null);
  const labels = doc.nodes.filter((n) => n.type === 'bone' && !/R$/.test(n.name)).map((n) => {
    const [x, y] = applyM(W.get(n.name), n.props.length / 2, 0);
    const left = n.name.endsWith('L');
    return `<text x="${Math.round(left ? x - 14 : x + 12)}" y="${Math.round(y + 4)}" text-anchor="${left ? 'end' : 'start'}" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="#1f2430" stroke="#ffffff" stroke-width="4" paint-order="stroke">${n.name}</text>`;
  }).join('');
  return poseSvg(doc, null, { width: 360, bones: true, background: false }).replace('</svg>', `${labels}</svg>`);
})();

/** Step 1: the prompts for the image model, one for the bare body and one per outfit. */
export function drawPage({ look, style, prompts }) {
  const rowsOf = (rows) => rows.map((r, i) => `<li><b>Hàng ${i + 1}</b>: ${r.map((x) => ROLE_VI[x] ?? x).join(', ')}</li>`).join('');
  const sheet = (id, n, title, text, rows, img, alt) => `<section class="sheet-step">
    <h2>${n}. ${title}</h2><p>${text}</p>
    <div class="prompt-box"><pre id="${id}" lang="en">${e(prompts[id === 'prompt-body' ? 'body' : 'clothes'])}</pre><button class="btn primary" type="button" data-copy="${id}">Chép prompt</button></div>
    <div class="draw-grid"><section><p>Phần mềm biết mảnh nào là gì nhờ vị trí trên bảng:</p><ol class="rows">${rowsOf(rows)}</ol></section>
      <figure><img src="${img}" alt="${alt}" width="768" height="${img.includes('clothes') ? 590 : 700}" loading="lazy"><figcaption>${alt}.</figcaption></figure></div>
  </section>`;
  const body = `${top}<main class="wrap draw">
  <p class="eyebrow">Vẽ bằng AI · xương, thân trần, rồi mới đến quần áo</p>
  <h1>Vẽ nhân vật theo tầng</h1>
  <p class="lead">Nhân vật được dựng theo thứ tự: bộ xương có sẵn, rồi thân trần (chưa da, chưa đồ), rồi bọc da, rồi mặc đồ. Bạn nhờ AI vẽ ảnh (ChatGPT, Gemini...) vẽ hai bảng: <b>bảng thân</b> và <b>bảng quần áo</b>. Mỗi bảng quần áo là một bộ đồ: vẽ thêm bảng là có thêm bộ để thay. Rồi thả các ảnh vào <a href="/import">trang thả ảnh</a>.</p>
  <section class="skeleton-first">
    <figure>${SKELETON_FIGURE}<figcaption>Bộ xương <code>skeleton:human</code> với thân trần. Trong mỗi lớp: thân nằm dưới, da ở giữa, quần áo trên cùng.</figcaption></figure>
    <div><h2>1. Bộ xương và các tầng</h2><p>Khi bạn thả ảnh, máy dựng bộ xương trước, chỉnh từng xương cho khớp với bảng thân, gắn thân trần lên xương, rồi mặc từng bảng quần áo lên trên:</p>
      <table class="bones"><thead><tr><th>Xương</th><th>Bảng thân</th><th>Bảng quần áo</th><th>Lớp</th></tr></thead><tbody>${SKELETON_ROWS.map((r) => `<tr><td><code>${r[0]}</code></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody></table>
      <p class="small">Thứ tự lớp từ sau ra trước: Back, LegL, LegR, Body, Head, ArmL, ArmR. Trên trang dự án có nút <b>Thân trần</b> (xám, chưa da), <b>Có da</b> và <b>Mặc đồ</b>, cùng nút chọn bộ đồ. AI đổi bộ bằng <code>wear:Outfit2</code>. Muốn thú 4 chân, chim, rắn: nhờ AI dùng <code>skeleton:animal</code>, <code>bird</code>, <code>snake</code> rồi vẽ từng phần bằng <code>part:</code>, xem <a href="/p/samplecat222">Mèo Mun</a>.</p></div>
  </section>
  <h2>2. Phong cách và nhân vật</h2>
  <nav class="styles" aria-label="Phong cách">${Object.entries(STYLES).map(([k, st]) => `<a class="style${k === style ? ' on' : ''}" href="/draw?style=${k}${look ? `&amp;look=${encodeURIComponent(look)}` : ''}"${k === style ? ' aria-current="true"' : ''}><b>${e(st.vi)}</b><span>${e(st.about)}</span></a>`).join('')}</nav>
  <p class="small">Kiểu hợp nhất: đầu to, thân tròn, tay chân ngắn, áo ôm người. Kiểu nên tránh: anime vẽ kỹ, váy xòe, áo choàng, tay áo rộng, tóc dài rủ qua vai (ghép mảnh cứng sẽ lộ khớp).</p>
  <form method="get" action="/draw" class="look"><input type="hidden" name="style" value="${e(style)}"><label for="look">Nhân vật trông thế nào, mặc gì (tiếng Việt hay tiếng Anh đều được)</label><textarea id="look" name="look" maxlength="${LOOK_MAX}" rows="2" placeholder="${e(STYLES[style].look)}">${e(look)}</textarea><button class="btn small" type="submit">Cập nhật prompt</button></form>
  ${sheet('prompt-body', 3, 'Bảng 1: thân trần', 'Một thân búp bê trơn một màu da: đầu trọc không mặt, thân, tay, chân trần, kèm mắt, lông mày, miệng để làm mặt. Không quần áo, không tóc.', BODY_ROWS, SHEET_BODY, 'Ví dụ bảng thân của Bi')}
  ${sheet('prompt-clothes', 4, 'Bảng 2: quần áo (mỗi bảng một bộ)', 'Tóc và quần áo cho cùng nhân vật: tóc sau, tóc mái, áo không tay, hai tay áo, hai ống quần, hai chiếc giày. Muốn nhiều bộ: dán lại prompt này với mô tả bộ khác (đồ ngủ, đồ đi học...), mỗi ảnh là một bộ.', CLOTHES_ROWS, SHEET_CLOTHES, 'Ví dụ bảng quần áo của Bi')}
  <p>Mỗi mảnh vẽ trọn, kể cả phần bị che; tay chân, tay áo, ống quần vẽ thẳng đứng, đầu khớp ở trên. Viền đen phải khép kín, màu bên trong phẳng, không tô màu đen. Hình toàn thân ở hàng cuối được giữ ẩn trong dự án để so tỉ lệ. Vẽ sai một chút vẫn nhập được: phần mềm báo chỗ lệch, AI của bạn ráp lại bằng link. Bảng kiểu cũ (một nhân vật mặc sẵn đồ, 23 mảnh) vẫn nhập được.</p>
  <p class="cta"><a class="btn primary" href="/import">Có ảnh rồi: thả vào đây</a></p>
</main>${foot}<script type="module" src="/js/page.js"></script>`;
  return layout({ title: `Vẽ nhân vật theo tầng · ${BRAND}`, body, description: 'Prompt cho AI vẽ ảnh: bảng thân trần và bảng quần áo, để LAP Motion dựng xương, thân, da rồi mặc từng bộ đồ.' });
}

/** Step 2: the person drops the pictures; tracing and rigging run in the browser (public/js/import.js). */
export function importPage() {
  const body = `${top}<main class="wrap import">
  <p class="eyebrow">Vẽ bằng AI · thả ảnh</p>
  <h1>Thả bảng thân và bảng quần áo</h1>
  <p class="lead">Thả <a href="/draw">bảng thân</a> và bao nhiêu bảng quần áo cũng được, thứ tự nào cũng được. Máy của bạn tách từng mảnh thành hình vector giữ nguyên màu, dựng bộ xương, gắn thân trần lên xương, rồi mặc từng bảng quần áo lên thành một bộ đồ, kèm sẵn 10 hoạt ảnh. Ảnh không được tải lên; chỉ khi bấm Tạo dự án thì các bước dựng nhân vật mới được lưu.</p>
  <div class="drop" id="drop" tabindex="0" role="button" aria-label="Chọn hoặc thả ảnh">
    <p><b>Kéo ảnh vào đây</b> (được nhiều ảnh), dán bằng Ctrl+V, hoặc <label class="linkish">chọn file<input type="file" id="file" accept="image/*" multiple hidden></label>.</p>
    <p class="small">Chưa có ảnh? <button type="button" class="linkish" data-src="${SHEET_BODY}">Dùng bảng thân mẫu</button> · <button type="button" class="linkish" data-src="${SHEET_CLOTHES}">Dùng bảng quần áo mẫu</button> · <button type="button" class="linkish" data-src="${SHEET_SAMPLE}">Bảng kiểu cũ</button></p>
  </div>
  <p class="status" id="status" role="status" aria-live="polite"></p>
  <ul class="notes" id="notes"></ul>
  <div class="import-grid" id="result" hidden>
    <div class="sheets" id="sheets"></div>
    <figure class="stage big"><figcaption>Kết quả: rê chuột, bấm vào nhân vật, thử các nút</figcaption><div class="canvas" id="stage"></div><p class="small" id="ref-row" hidden><button type="button" class="btn small" id="ref" aria-pressed="false">So với hình mẫu</button> Hình toàn thân AI vẽ, đè mờ lên nhân vật đã ráp.</p><div class="controls" id="controls"></div></figure>
  </div>
  <form class="commit" id="create" hidden><label>Tên <input id="title" maxlength="40" value="Nhân vật" required></label><button class="btn primary" type="submit">Tạo dự án</button><span class="small">Bạn nhận một link riêng; AI đọc file.txt của dự án để sửa màu, thêm động tác, thêm bộ đồ.</span></form>
</main>${foot}<script type="module" src="/js/import.js"></script>`;
  return layout({ title: `Thả bảng thân và quần áo · ${BRAND}`, body, description: 'Thả ảnh bảng thân và bảng quần áo: LAP Motion dựng xương, thân trần, da rồi mặc từng bộ đồ ngay trên máy bạn.' });
}

