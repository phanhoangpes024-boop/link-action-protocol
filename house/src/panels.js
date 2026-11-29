// The tab panels of a plan page: drawings, numbers and the plan text. Pure strings, used by the server for links and
// by the browser for plans pasted into localStorage, so both look the same.
import { ROOMS, fmt, planText } from './core.js';
import { elevationSvg, floorPlanSvg, roofPlanSvg } from './drawing.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

export function issuesHtml(resolution) {
  if (!resolution.issues.length) return '';
  const suggestions = resolution.issues[0].suggestions ?? [];
  return `<div class="notice" role="status"><b>Trang đã kiểm tra bản thiết kế:</b><ul>${resolution.issues.map((i) => `<li>${esc(i.message)}</li>`).join('')}</ul>${suggestions.map((s) => `<a class="chip" href="${esc(s.url)}">${esc(s.label)}</a>`).join(' ')}</div>`;
}

export function panelsHtml({ plan, resolution, fixedFields, fixedUrl }) {
  const sum = resolution.understood;
  const plans = plan.floors.map((_, i) => `<figure class="sheet">${floorPlanSvg(plan, i)}<figcaption><button type="button" class="btn small" data-download-svg="${i}">Tải SVG tầng ${i + 1}</button></figcaption></figure>`).join('');
  const rows = sum.floors.map((f) => f.rooms.map((r, k) => `<tr>${k ? '' : `<th rowspan="${f.rooms.length}">Tầng ${f.floor}<small>${fmt(f.area)} m²</small></th>`}<td><i class="swatch" data-color="${ROOMS[r.code].color}"></i>${esc(r.name)}</td><td>${fmt(r.w)} × ${fmt(r.d)}</td><td>${fmt(r.area)} m²</td></tr>`).join('')).join('');
  return {
    plans: `<div class="sheets">${plans}</div>`,
    elevation: `<div class="sheets"><figure class="sheet">${elevationSvg(plan)}<figcaption><button type="button" class="btn small" data-download-svg="elevation">Tải SVG mặt đứng chính</button></figcaption></figure><figure class="sheet">${elevationSvg(plan, { side: 'side' })}<figcaption><button type="button" class="btn small" data-download-svg="side">Tải SVG mặt đứng bên</button></figcaption></figure></div>`,
    roof: `<figure class="sheet">${roofPlanSvg(plan)}<figcaption><button type="button" class="btn small" data-download-svg="roof">Tải SVG mặt bằng mái</button></figcaption></figure>`,
    numbers: `<table class="rooms"><thead><tr><th>Tầng</th><th>Phòng</th><th>Kích thước (m)</th><th>Diện tích</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="3">Lô đất ${fmt(sum.lot[0])} × ${fmt(sum.lot[1])} m (${fmt(sum.lot_area)} m²), xây ${fmt(sum.coverage)}% lô</td><td><b>${fmt(sum.total_area)} m² sàn</b></td></tr></tfoot></table>`,
    text: `<p>Bản thiết kế với tọa độ từng phòng (mét, gốc ở góc trước bên trái lô). Chép cho AI để sửa tiếp, hoặc dán vào trang <a href="/paste">Dán bản thiết kế</a>.</p>
      <pre class="plan-text" id="plan-text">${esc(planText(fixedFields))}</pre>
      <p class="actions"><button type="button" class="btn" data-copy="plan-text">Chép cho AI</button> <a class="btn ghost" href="${esc(fixedUrl)}">Mở link của bản này</a></p>`,
  };
}
