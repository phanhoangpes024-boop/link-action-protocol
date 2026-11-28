// Stock availability, try-on holds and size exchanges.
// Availability = on hand - items in active, unexpired holds - active exchange reservations, always computed
// with the server clock, so stock comes back by itself when a hold expires, even if nobody opens the receipt.
import crypto from 'node:crypto';
import { SHOP } from './catalog-data.js';
import { BRANCH, PRODUCT, VARIANT, findVariant, alternatives, describeVariant, money } from './catalog.js';

export const newId = (prefix) => `${prefix}-${crypto.randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').toUpperCase()}`;

export function availability(db, nowFn) {
  const onHand = db.prepare('SELECT on_hand FROM stock WHERE variant = ? AND branch = ?');
  const held = db.prepare(`SELECT COALESCE(SUM(i.qty), 0) n FROM hold_items i JOIN holds h ON h.id = i.hold_id
    WHERE i.variant = ? AND h.branch = ? AND h.status = 'active' AND h.expires_at > ?`);
  const exch = db.prepare(`SELECT COUNT(*) n FROM exchanges WHERE to_variant = ? AND branch = ? AND status = 'requested' AND expires_at > ?`);
  return (variant, branch) => {
    const row = onHand.get(variant, branch);
    if (!row) return 0;
    const now = nowFn();
    return Math.max(0, row.on_hand - held.get(variant, branch, now).n - exch.get(variant, branch, now).n);
  };
}

/**
 * Parse a list like "SM01-be-M,QK01-xanh-reu-M:1". Duplicate codes are summed. Returns items and issues.
 * Never throws (INV-5).
 */
export function parseItems(raw, link = null) {
  const items = [];
  const issues = [];
  for (const part of String(raw ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const [code, qtyRaw] = part.split(':');
    const v = findVariant(code);
    const qty = qtyRaw === undefined ? 1 : Number(qtyRaw);
    if (!v) { issues.push({ code: 'unknown_code', param: 'mon', value: code, message: `Không có món mã ${code}. Mã đúng có dạng SẢNPHẨM-màu-SIZE, ví dụ SM01-be-M.`, suggestions: link ? suggestCodes(code, link) : [] }); continue; }
    if (!Number.isInteger(qty) || qty < 1 || qty > 3) { issues.push({ code: 'out_of_range', param: 'mon', value: part, message: 'Mỗi món giữ từ 1 đến 3 cái.' }); continue; }
    const same = items.find((i) => i.variant.code === v.code);
    if (same) same.qty += qty; else items.push({ variant: v, qty });
  }
  return { items, issues };
}

/** Nearest real codes for a mistyped one: same product prefix first, otherwise a catalog search. */
function suggestCodes(code, link) {
  const prefix = String(code ?? '').split('-')[0].toUpperCase();
  const product = PRODUCT[prefix];
  if (product) return product.colors.slice(0, 3).map((c) => ({ label: `${product.name}, màu ${c}, size ${Object.keys(product.chart)[0]}`, url: link('/sp/' + product.code, { mau: c }) }));
  return [{ label: 'Tìm trong danh mục', url: link('/tim', { q: code }) }];
}

/** A stable fingerprint of what the customer saw: items, quantities, unit prices, branch (seen_version). */
export function versionOf(items, branch) {
  const text = items.map((i) => `${i.variant.code}x${i.qty}@${PRODUCT[i.variant.product].price}`).sort().join('|') + `#${branch}`;
  return crypto.createHash('sha256').update(text).digest('base64url').slice(0, 12);
}

/**
 * Evaluate a hold request: every item must be available at the branch, or nothing is held.
 * Returns { items, branch, total, version, issues, ready }.
 */
export function evaluateHold({ mon, cn, gio }, avail, link, nowMs) {
  const { items, issues } = parseItems(mon, link);
  const branch = BRANCH[String(cn ?? '').toUpperCase()] ? String(cn).toUpperCase() : null;
  if (!mon) issues.push({ code: 'missing_param', param: 'mon', message: 'Chưa có món nào để giữ.', suggestions: [{ label: 'Tìm đồ', url: link('/tim') }] });
  if (!branch) issues.push({ code: cn ? 'unknown_code' : 'missing_param', param: 'cn', value: cn || undefined, message: 'Chọn chi nhánh để giữ đồ.', suggestions: Object.values(BRANCH).map((b) => ({ label: `Giữ tại ${b.name}`, url: link('/giu', { mon, cn: b.code, gio }) })) });
  const count = items.reduce((n, i) => n + i.qty, 0);
  if (count > SHOP.holdMaxItems) issues.push({ code: 'out_of_range', param: 'mon', value: String(count), message: `Mỗi lần giữ tối đa ${SHOP.holdMaxItems} món.` });
  let fitting = null;
  if (gio) {
    const t = Date.parse(gio.length === 16 ? `${gio}:00+07:00` : gio);
    if (!Number.isFinite(t)) issues.push({ code: 'invalid_param', param: 'gio', value: gio, message: 'Giờ thử viết dạng 2026-11-28T15:00.' });
    else if (t < nowMs) issues.push({ code: 'past_date', param: 'gio', value: gio, message: 'Giờ thử đã qua.' });
    else if (t > nowMs + SHOP.holdHours * 3600000) issues.push({ code: 'out_of_range', param: 'gio', value: gio, message: `Giờ thử phải trong ${SHOP.holdHours} giờ giữ đồ.` });
    else fitting = t;
  }
  if (branch) {
    for (const i of items) {
      const n = avail(i.variant.code, branch);
      i.available = n;
      if (n < i.qty) {
        const alts = alternatives(i.variant, branch, avail);
        issues.push({
          code: 'unavailable', param: 'mon', value: i.variant.code,
          message: `${describeVariant(i.variant)} vừa hết tại ${BRANCH[branch].name}. Chưa giữ món nào, mời bạn chọn lại.`,
          suggestions: alts.map((a) => ({
            label: `Thay bằng ${describeVariant(a.variant)} (${a.diff})`,
            url: link('/giu', { mon: items.map((x) => (x === i ? a.variant.code : x.variant.code) + (x.qty > 1 ? `:${x.qty}` : '')).join(','), cn: a.branch, gio }),
          })),
        });
      }
    }
  }
  const total = items.reduce((s, i) => s + PRODUCT[i.variant.product].price * i.qty, 0);
  return { items, branch, total, fitting, version: versionOf(items, branch), issues, ready: issues.length === 0 && items.length > 0 };
}

/**
 * Commit a hold atomically. Recomputes everything (INV-3) inside one transaction, so two customers
 * racing for the last item cannot both win and a set is never half held.
 */
export function commitHold(db, avail, { mon, cn, gio, seenVersion, name, phone }, link, nowMs) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const ev = evaluateHold({ mon, cn, gio }, avail, link, nowMs);
    if (!ev.ready) { db.exec('ROLLBACK'); return { status: 409, ev }; }
    if (seenVersion !== ev.version) {
      db.exec('ROLLBACK');
      ev.issues.push({ code: 'changed', message: 'Giá hoặc món đã thay đổi so với lúc bạn xem. Mời xem lại.', suggestions: [{ label: 'Xem lại bản giữ đồ', url: link('/giu', { mon, cn, gio }) }] });
      return { status: 409, ev };
    }
    const id = newId('GIU');
    const expires = nowMs + SHOP.holdHours * 3600000;
    db.prepare('INSERT INTO holds (id, branch, status, created_at, expires_at, fitting_at, name, phone, total) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id, ev.branch, 'active', nowMs, expires, ev.fitting, name, phone, ev.total);
    const add = db.prepare('INSERT INTO hold_items (hold_id, variant, qty) VALUES (?,?,?)');
    for (const i of ev.items) add.run(id, i.variant.code, i.qty);
    db.exec('COMMIT');
    return { status: 201, id, ev, expires };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function loadHold(db, id) {
  const h = db.prepare('SELECT * FROM holds WHERE id = ?').get(id);
  if (!h) return null;
  h.items = db.prepare('SELECT variant, qty FROM hold_items WHERE hold_id = ?').all(id).map((r) => ({ variant: VARIANT[r.variant], qty: r.qty }));
  return h;
}

/** Receipt state from stored status and the server clock. */
export function holdState(h, nowMs) {
  if (h.status === 'cancelled') return 'cancelled';
  if (h.expires_at <= nowMs) return 'expired';
  return 'committed';
}

/** Cancel once: the conditional update makes a second cancel a no-op, so stock returns exactly once. */
export function cancelHold(db, id, nowMs) {
  const r = db.prepare("UPDATE holds SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'active' AND expires_at > ?").run(nowMs, id, nowMs);
  return r.changes === 1;
}

export const maskPhone = (p) => (p ? `${String(p).slice(0, 3)}****${String(p).slice(-3)}` : '');
export { money };
