// Plan page and home page: tabs, the 3D house, downloads, and plans that never reach the server
// (#local=<id> from localStorage, or #plan=<fields> in the fragment, which browsers do not send).
import { readPlanText } from '/js/core.js';
import { issuesHtml, panelsHtml } from '/js/panels.js';
import { resolvePlan } from '/js/resolve.js';
import { mountHouse } from '/js/view3d.js';

export const STORE = 'nhamo:plans';
export const loadSaved = () => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } };

const $ = (id) => document.getElementById(id);
const dataEl = $('plan-data');
let data = dataEl ? JSON.parse(dataEl.textContent) : null;

function fromHash() {
  const hash = new URLSearchParams(location.hash.slice(1));
  let text = null, saved = null;
  if (hash.get('local')) { saved = loadSaved().find((p) => p.id === hash.get('local')); text = saved?.text ?? null; }
  else if (hash.get('plan')) text = hash.get('plan');
  if (!text) return hash.get('local') ? 'missing' : null;
  const r = resolvePlan(readPlanText(text), location.origin);
  if (r.empty) return 'missing';
  if (saved?.title && !r.plan.title) r.plan.title = saved.title;
  return r;
}

function fill(r) {
  // The same panels the server writes for a link, built here for a plan that stayed in the browser.
  const panels = panelsHtml(r);
  for (const [key, html] of Object.entries(panels)) document.querySelector(`[data-panel="${key === 'plans' ? 'plans' : key}"]`).innerHTML = html;
  $('plan-title').textContent = r.plan.title || 'Ngôi nhà của bạn';
  $('plan-summary').textContent = r.resolution.summary;
  $('plan-issues').innerHTML = issuesHtml(r.resolution);
  $('plan-empty').hidden = true;
  $('floor-pick').innerHTML = '<option value="all">Cả nhà</option>' + r.plan.floors.map((_, i) => `<option value="${i + 1}">Tầng ${i + 1}</option>`).join('');
  document.title = `${r.plan.title || 'Ngôi nhà của bạn'} · Nhà Mơ`;
}

if (!data && document.body.classList.contains('is-plan') && location.hash) {
  const r = fromHash();
  if (r === 'missing') $('plan-empty').innerHTML = '<p>Không tìm thấy bản thiết kế này trên máy. Bản thiết kế dán vào chỉ lưu trong trình duyệt đã dán. <a href="/paste">Dán lại</a>.</p>';
  else if (r) { fill(r); data = { plan: r.plan }; }
}

for (const sw of document.querySelectorAll('.swatch[data-color]')) sw.style.background = sw.dataset.color;

// Tabs.
const tabs = [...document.querySelectorAll('[data-tab]')];
for (const tab of tabs) tab.addEventListener('click', () => {
  for (const t of tabs) t.setAttribute('aria-selected', String(t === tab));
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== tab.dataset.tab;
  for (const sw of document.querySelectorAll('.swatch[data-color]')) sw.style.background = sw.dataset.color;
});

// 3D.
const canvas = $('house3d');
let view = null;
if (canvas && data?.plan) {
  view = mountHouse(canvas, data.plan, { demo: !!data.demo });
  if (!view) { const n = $('nogl'); if (n) n.hidden = false; canvas.hidden = true; }
  else {
    if (data.demo) view.setLabels(false);
    $('floor-pick')?.addEventListener('change', (ev) => view.setFloor(ev.target.value));
    const hour = $('hour-pick'), out = $('hour-out');
    hour?.addEventListener('input', () => { view.setHour(hour.value); const h = Number(hour.value); out.textContent = `${Math.floor(h)}:${h % 1 ? '30' : '00'}`; });
    // Walk-through: on the floor picked (floor 1 for the whole house), with on-screen buttons for touch screens.
    for (const b of document.querySelectorAll('[data-walk]')) {
      b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); view.walkPush(Number(b.dataset.walk)); });
      for (const end of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(end, () => view.walkPush(0));
    }
    $('labels-pick')?.addEventListener('change', (ev) => view.setLabels(ev.target.checked));
  }
  window.__house = view; // read by the browser test
}

const download = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
const slug = () => (document.getElementById('plan-title')?.textContent || 'nha').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-|-$/g, '') || 'nha';

document.addEventListener('click', async (ev) => {
  const svgBtn = ev.target.closest('[data-download-svg]');
  if (svgBtn) {
    const svg = svgBtn.closest('figure').querySelector('svg');
    download(new Blob([svg.outerHTML], { type: 'image/svg+xml' }), `${slug()}-${({ elevation: 'mat-dung-chinh', side: 'mat-dung-ben', roof: 'mat-bang-mai' })[svgBtn.dataset.downloadSvg] ?? 'tang-' + (Number(svgBtn.dataset.downloadSvg) + 1)}.svg`);
  }
  const copy = ev.target.closest('[data-copy]');
  if (copy) {
    const text = document.getElementById(copy.dataset.copy).textContent;
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Đã chép'; } catch {
      const range = document.createRange(); range.selectNodeContents(document.getElementById(copy.dataset.copy));
      getSelection().removeAllRanges(); getSelection().addRange(range); copy.textContent = 'Đã chọn sẵn, bấm Ctrl+C';
    }
  }
  const act = ev.target.closest('[data-act]');
  if (act && view) {
    if (act.dataset.act === 'walk') {
      const on = act.getAttribute('aria-pressed') !== 'true';
      act.setAttribute('aria-pressed', String(on));
      act.textContent = on ? 'Thoát đi bộ' : 'Đi trong nhà';
      const pick = $('floor-pick').value;
      view.setWalk(on, pick === 'all' ? 1 : Number(pick));
      $('walkpad').hidden = !on;
    }
    if (act.dataset.act === 'shot') { const url = view.snapshot(); download(await (await fetch(url)).blob(), `${slug()}.png`); }
    if (act.dataset.act === 'gltf') { act.disabled = true; try { download(await view.exportGlb(), `${slug()}.glb`); } finally { act.disabled = false; } }
  }
});
