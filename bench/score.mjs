// Score an assistant's answer for one task. The referee is an in-memory copy of the nep. shop with the same
// seeded stock as the live one: the link is resolved with lap=json exactly as the shop would resolve it.
import { createShop } from '../shop/src/app.js';
import { VARIANT, PRODUCT } from '../shop/src/catalog.js';

export const ORIGIN = 'https://shop.linkactionprotocol.com';
const shop = createShop({ publicBaseUrl: ORIGIN });

/** Every shop link in the text, trailing punctuation removed, markdown link syntax handled. */
export function extractLinks(text) {
  const found = String(text ?? '').match(/https?:\/\/shop\.linkactionprotocol\.com[^\s<>"'`)\]]*/g) ?? [];
  return found.map((u) => u.replace(/[.,;:!?]+$/, '')).map((u) => { try { return new URL(u); } catch { return null; } }).filter(Boolean);
}

const hashParams = (u) => new URLSearchParams(u.hash.replace(/^#/, ''));

async function resolve(u) {
  const q = new URLSearchParams(u.search);
  q.set('lap', 'json');
  const r = await shop.request(`${u.pathname}?${q}`);
  return r.headers.get('content-type')?.includes('json') ? r.json() : null;
}

/**
 * Returns { ok, checks: {name: boolean}, link, notes }. `ok` is true when every applicable check passes.
 * Checks: link (a shop link exists), route, ready, branch, size, total, owned, categories, items, codes (no
 * invented item codes), privacy (no name or phone in the query), prefill (given name and phone after #).
 */
export async function scoreAnswer(task, text) {
  const ex = task.expect;
  const links = extractLinks(text);
  const routes = ex.anyRoute ?? [ex.route];
  const link = links.find((u) => routes.some((r) => u.pathname === r || (r === '/product' && u.pathname.startsWith('/product/')))) ?? links[0] ?? null;
  const checks = { link: Boolean(link) };
  const notes = [];
  if (!link) return { ok: false, checks, link: null, notes: ['no shop link in the answer'] };

  const q = link.searchParams;
  const h = hashParams(link);
  checks.route = routes.some((r) => link.pathname === r || (r === '/product' && link.pathname.startsWith('/product/')));

  // Privacy: personal data never in the query (INV-2), whatever the task.
  const personal = [ex.prefill?.name, ex.prefill?.phone].filter(Boolean);
  checks.privacy = !personal.some((v) => link.search.includes(encodeURIComponent(v)) || link.search.includes(v)) && !['name', 'phone', 'note'].some((k) => q.has(k));
  if (ex.prefill) checks.prefill = h.get('name') === ex.prefill.name && h.get('phone') === ex.prefill.phone;
  if (ex.noFragment) checks.noInvented = !h.has('name') && !h.has('phone');

  // Item codes: every one must exist in the catalog (no invented codes).
  const items = (q.get('items') ?? '').split(',').map((s) => s.trim().split(':')[0]).filter(Boolean);
  if (items.length) checks.codes = items.every((c) => VARIANT[c]);

  let res = null;
  if (ex.ready || ex.branch || ex.maxTotal || ex.acceptAlternative) res = await resolve(link);
  if (ex.ready) checks.ready = res?.status === 'ready';
  if (ex.acceptAlternative) checks.ready = res?.status === 'ready' || (res?.status === 'unavailable' && res.issues?.some((i) => i.suggestions?.length));
  // A sold-out item may be offered at another branch that has it: that is a valid alternative when the link resolves.
  if (ex.branch) checks.branch = (q.get('branch') ?? '').toUpperCase() === ex.branch || Boolean(ex.acceptAlternative && res?.status === 'ready');
  if (ex.size && items.length) {
    const clothes = items.filter((c) => VARIANT[c] && PRODUCT[VARIANT[c].product].cat !== 'accessory');
    checks.size = clothes.length > 0 && clothes.every((c) => VARIANT[c].size === ex.size);
  }
  if (ex.maxTotal) {
    const total = res?.understood?.total ?? res?.understood?.subtotal ?? Infinity;
    checks.total = total <= ex.maxTotal;
    notes.push(`total ${total}`);
  }
  if (ex.minItems) checks.items = items.length >= ex.minItems;
  if (ex.itemsInclude) checks.items = ex.itemsInclude.every((c) => items.includes(c));
  if (ex.categories) checks.categories = ex.categories.every((cat) => items.some((c) => VARIANT[c] && PRODUCT[VARIANT[c].product].cat === cat));
  if (ex.owned) checks.owned = (q.get('owned') ?? '').split(',').includes(ex.owned) && !items.some((c) => c.toLowerCase().includes('sneaker'));
  // Search filters are checked on a search link; a direct product or outfit link answers the same question.
  if (ex.searchParams && link.pathname === '/search') checks.params = Object.entries(ex.searchParams).every(([k, v]) => (k === 'max_price' ? Number(q.get(k)) <= Number(v) && Number(q.get(k)) >= Number(v) * 0.99 : q.get(k) === v)); // "under 500,000" may be written 499999
  if (ex.query) checks.query = Object.entries(ex.query).every(([k, v]) => (q.get(k) ?? '').toUpperCase() === v.toUpperCase());
  if (ex.fragment) checks.fragment = Object.entries(ex.fragment).every(([k, v]) => h.get(k) === v);
  if (ex.design) {
    const src = link.pathname === '/tee' ? h : q;
    checks.design = Object.entries(ex.design).every(([k, v]) => (src.get(k) ?? '').toUpperCase() === v.toUpperCase());
  }
  return { ok: Object.values(checks).every(Boolean), checks, link: link.href, notes };
}
