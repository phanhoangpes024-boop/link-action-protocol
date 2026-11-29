// Resolve plan fields into a resolution (PROTOCOL 5.2) and the data the page draws. Pure, so the browser runs the
// same checks on a plan pasted into localStorage. Read-only: nothing is stored on the server (INV-1).
import { BRAND, LIMITS, NUMBERS, OPTIONS, ROOFS, WALLS, fmt, planFields, readPlan, summary } from './core.js';
// Openings per floor (o1..o6), the street side of a copied drawing and wall thickness come after the rooms.
import { ACTION, planUrl } from './discovery.js';

export const PARAMS = ['lot', 'street', ...Array.from({ length: LIMITS.floors }, (_, i) => `f${i + 1}`), ...Array.from({ length: LIMITS.floors }, (_, i) => `o${i + 1}`), 'roof', ...Object.keys(NUMBERS), ...Object.keys(OPTIONS), 'wall', 'wall_t', 'height', 'title'];
// PROTOCOL 3.4: names chat apps append on their own (ChatGPT adds utm_source=chatgpt.com) are ignored.
export const TRACKING = /^(utm_[a-z0-9_]*|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|li_fat_id|igshid|mc_cid|mc_eid|_ga|_gl|ref|ref_src|srsltid|si)$/i;

export function resolvePlan(query, origin) {
  const fields = Object.fromEntries(Object.entries(query).filter(([k]) => PARAMS.includes(k)));
  const extra = Object.keys(query).filter((k) => k !== 'lap' && !PARAMS.includes(k) && !TRACKING.test(k));
  const { plan, issues } = readPlan(fields);
  for (const name of extra) issues.unshift({ code: 'invalid_param', param: name, message: `Tham số "${name}" không được hỗ trợ. Dùng: ${PARAMS.join(', ')}.` });
  const empty = !plan.floors.some((f) => f.length);
  const sum = summary(plan);
  const fixedFields = planFields(plan);
  const fixedUrl = origin + planUrl(fixedFields);
  const ready = !issues.length;
  const suggestions = empty ? [] : [{ label: 'Mở bản đã sửa', url: fixedUrl }];
  const floors = plan.floors.length;
  const text = empty
    ? 'Chưa có phòng nào: thêm lot và f1 vào link.'
    : `Nhà ${floors} tầng trên lô ${fmt(plan.lot[0])}x${fmt(plan.lot[1])} m (${fmt(sum.lot_area)} m²), tổng diện tích sàn ${fmt(sum.total_area)} m², xây ${fmt(sum.coverage)}% lô, ${ROOFS[plan.roof].name.toLowerCase()}, tường ${WALLS[plan.wall].name.toLowerCase()}.`;
  const resolution = {
    lap: '1.0', action: ACTION,
    status: ready ? 'ready' : empty ? 'needs_input' : 'invalid',
    summary: text,
    ...(empty ? {} : { understood: { ...sum, roof: plan.roof, wall: plan.wall, height: plan.height, ...(plan.title ? { title: plan.title } : {}), plan: fixedFields } }),
    issues: issues.map((i) => ({ ...i, ...(suggestions.length ? { suggestions } : {}) })),
    risk: 'R0',
    ...(ready && !empty ? { canonical_url: origin + planUrl({ ...fields }) } : {}),
  };
  return { resolution, plan, fixedFields, fixedUrl, empty, brand: BRAND };
}
