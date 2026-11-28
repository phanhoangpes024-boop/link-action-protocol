// Outfits: evaluate a set of variants (outfit.view) and suggest sets for an occasion (the in-shop stylist).
// Items the customer already owns (for example white sneakers) are pairing conditions only:
// never priced, never held.
import { PRODUCTS, CATEGORIES, OWNED_ITEMS, BRANCHES, OCCASIONS } from './catalog-data.js';
import { PRODUCT, BRANCH, VARIANT, variantCode, sizesOf, alternatives, darkerColors, describeVariant, colorName, money } from './catalog.js';
import { parseItems, checkHoldQuantity } from './holds.js';

import { outfitExample } from './lap.js';

const slotOf = (v) => CATEGORIES[PRODUCT[v.product].cat].slot;

/** Why this item fits the set: the product's own note, plus how it meets owned items and the other pieces. */
function reasonFor(v, others, owned) {
  const p = PRODUCT[v.product];
  const bits = [p.note];
  for (const o of owned) if (p.pairs.includes(o) && !/sneaker|giày/i.test(p.note)) bits.push(`Hợp với ${OWNED_ITEMS[o].name.toLowerCase()}.`);
  for (const x of others) {
    const q = PRODUCT[x.product];
    if (q.code !== p.code && (p.pairs.includes(q.cat) || q.tags.some((t) => p.pairs.includes(t)))) { bits.push(`Đi cùng ${q.name.toLowerCase()} màu ${colorName(x.color).toLowerCase()}.`); break; }
  }
  return bits.join(' ');
}

/**
 * Evaluate an outfit (outfit.view). Query: mon (variants), co (owned items), cn (branch), ngansach (budget).
 * Returns a structure for both the page and the lap=json resolution.
 */
export function evaluateOutfit({ mon, co, cn, ngansach }, avail, link) {
  const missingItems = !mon?.trim();
  const { items, issues, partial, requested, replaceIn } = parseItems(missingItems ? undefined : mon, { link, path: '/outfit', params: { co, cn, ngansach }, avail });
  checkHoldQuantity(items, issues);
  const owned = String(co ?? '').split(',').map((s) => s.trim()).filter((s) => OWNED_ITEMS[s]);
  for (const s of String(co ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
    if (!OWNED_ITEMS[s]) issues.push({ code: 'unknown_code', param: 'co', value: s, message: `Chưa hiểu món "${s}" bạn có sẵn. Dùng một trong: ${Object.keys(OWNED_ITEMS).join(', ')}.` });
  }
  const branch = Object.hasOwn(BRANCH, String(cn ?? '').toUpperCase()) ? String(cn).toUpperCase() : '';
  const budget = Number(String(ngansach ?? '').replace(/[^\d]/g, '')) || 0;
  const base = { mon, co, cn: branch || cn, ngansach };
  if (cn && !branch) issues.push({ code: 'unknown_code', param: 'cn', value: cn, message: 'Chi nhánh chưa có trong danh mục.' });

  const total = items.reduce((s, i) => s + i.variant.price * i.qty, 0);
  const lines = items.map((i) => {
    const others = items.filter((x) => x !== i).map((x) => x.variant);
    const swaps = darkerColors(i.variant).map((c) => {
      const code = variantCode(i.variant.product, c, i.variant.size);
      return { label: `${colorName(c)}`, color: c, url: link('/outfit', { ...base, mon: replaceIn(i, code) }) };
    });
    const stock = Object.fromEntries(BRANCHES.map((b) => [b.code, avail(i.variant.code, b.code)]));
    return { ...i, reason: reasonFor(i.variant, others, owned), swaps, stock };
  });
  // Branches that have the whole set, in the quantities asked.
  const fullAt = BRANCHES.filter((b) => !partial && items.length && items.every((i) => avail(i.variant.code, b.code) >= i.qty)).map((b) => b.code);
  if (branch && items.length && !fullAt.includes(branch)) {
    for (const l of lines) {
      if (l.stock[branch] >= l.qty) continue;
      const alts = alternatives(l.variant, branch, avail, { quantity: l.qty, items });
      issues.push({
        code: 'unavailable', param: 'mon', value: l.variant.code,
        message: `${describeVariant(l.variant)} không còn đủ tại ${BRANCH[branch].name}.`,
        suggestions: alts.map((a) => ({ label: `${describeVariant(a.variant)} (${a.diff})`, url: link('/outfit', { ...base, mon: replaceIn(l, a.variant.code), cn: a.branch }) })),
      });
    }
    if (fullAt.length) issues.push({ code: 'unavailable', param: 'cn', value: branch, message: `Chi nhánh còn đủ cả bộ: ${fullAt.map((c) => BRANCH[c].name).join(', ')}.`, suggestions: fullAt.map((c) => ({ label: `Xem tại ${BRANCH[c].name}`, url: link('/outfit', { ...base, cn: c }) })) });
  }
  if (!partial && budget && total > budget) {
    // Suggest the cheapest swap in the same slot that brings the set under budget.
    const sugg = [];
    for (const l of lines) {
      const cheaper = PRODUCTS.filter((p) => CATEGORIES[p.cat].slot === slotOf(l.variant) && p.price < l.variant.price && sizesOf(p).includes(l.variant.size))
        .sort((a, b) => a.price - b.price);
      for (const p of cheaper) {
        const color = p.colors.includes(l.variant.color) ? l.variant.color : p.colors[0];
        const v = VARIANT[variantCode(p.code, color, l.variant.size)];
        if (total - l.variant.price * l.qty + v.price * l.qty > budget) continue;
        if (branch && avail(v.code, branch) < l.qty) continue;
        sugg.push({ label: `Đổi ${PRODUCT[l.variant.product].name.toLowerCase()} sang ${describeVariant(v)} (${money(v.price)})`, url: link('/outfit', { ...base, mon: replaceIn(l, v.code) }) });
        break;
      }
    }
    sugg.push({ label: 'Phối lại trong ngân sách', url: link('/stylist', { co, cn: branch || cn, ngansach: budget }) });
    issues.push({ code: 'out_of_range', param: 'ngansach', value: String(budget), message: `Cả bộ ${money(total)}, vượt ngân sách ${money(budget)} là ${money(total - budget)}.`, suggestions: sugg.slice(0, 3) });
  }
  if (missingItems) issues.unshift({
    code: 'missing_param', param: 'mon', message: 'Link này chưa có danh sách món để kiểm tra.',
    suggestions: [
      { label: 'Xem ví dụ một bộ đồ', url: link('/outfit', outfitExample) },
      { label: 'Tự chọn bộ để phối', url: link('/stylist') },
    ],
  });
  if (!branch && !partial && items.length && !fullAt.length) issues.push({ code: 'unavailable', param: 'cn', message: 'Chưa có chi nhánh còn đủ cả bộ.' });
  const ready = issues.length === 0 && items.length > 0;
  return {
    items: lines, missingItems, partial, requested, owned, branch, budget, total, fullAt, issues, ready,
    holdUrl: ready && fullAt.length ? link('/hold', { mon, cn: branch || fullAt[0] }) : null,
  };
}

/**
 * In-shop stylist: suggest up to `limit` complete sets for an occasion, under a budget, all in stock at a
 * branch in the given size. Deterministic, rule based, from catalog data only.
 */
export function suggestOutfits({ dip = 'wedding', co = '', cn = 'Q3', ngansach = 0, size = 'M', kieu = '' }, avail, { limit = 2 } = {}) {
  const owned = String(co).split(',').filter((s) => OWNED_ITEMS[s]);
  const budget = Number(String(ngansach).replace(/[^\d]/g, '')) || Infinity;
  const fits = (p) => p.occasions.includes(dip) && (!owned.length || owned.some((o) => p.pairs.includes(o)) || p.cat === 'accessory');
  const pick = (slot) => PRODUCTS.filter((p) => CATEGORIES[p.cat].slot === slot && fits(p));
  const inStock = (p, color, s) => {
    const v = VARIANT[variantCode(p.code, color, s)];
    return v && avail(v.code, cn) > 0 ? v : null;
  };
  const sets = [];
  const wantDress = kieu === 'dress';
  const wantTwoPiece = kieu === 'separates';
  if (!wantDress) {
    for (const top of pick('top')) for (const bottom of pick('bottom')) {
      if (!sizesOf(top).includes(size) || !sizesOf(bottom).includes(size)) continue;
      for (const tc of top.colors) for (const bc of bottom.colors) {
        if (tc === bc) continue; // avoid one flat color top to bottom
        const a = inStock(top, tc, size); const b = inStock(bottom, bc, size);
        if (!a || !b) continue;
        const total = a.price + b.price;
        if (total > budget) continue;
        const score = (top.pairs.includes(bottom.tags[0]) ? 2 : 0) + (bottom.pairs.includes(top.cat) || bottom.pairs.some((t) => top.tags.includes(t)) ? 2 : 0) + total / 1e6;
        sets.push({ variants: [a, b], total, score });
      }
    }
  }
  if (!wantTwoPiece) {
    for (const dress of pick('dress')) {
      if (!sizesOf(dress).includes(size)) continue;
      for (const c of dress.colors) {
        const d = inStock(dress, c, size);
        if (!d) continue;
        const bags = PRODUCTS.filter((p) => p.tags.includes('bag') && p.occasions.includes(dip));
        let best = null;
        for (const bag of bags) for (const bc of bag.colors) {
          const b = inStock(bag, bc, 'F');
          if (b && d.price + b.price <= budget && (!best || b.price < best.price)) best = b;
        }
        const variants = best ? [d, best] : [d];
        const total = variants.reduce((s, v) => s + v.price, 0);
        if (total <= budget) sets.push({ variants, total, score: 3 + total / 1e6 });
      }
    }
  }
  // Distinct sets: no two suggestions share the same main product.
  sets.sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const s of sets) {
    if (chosen.some((c) => c.variants.some((v) => s.variants.some((w) => w.product === v.product && CATEGORIES[PRODUCT[v.product].cat].slot !== 'accessory')))) continue;
    chosen.push(s);
    if (chosen.length === limit) break;
  }
  return { occasion: OCCASIONS[dip] ?? dip, owned, branch: cn, size, budget: Number.isFinite(budget) ? budget : 0, sets: chosen };
}
