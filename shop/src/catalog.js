// Catalog index: variants, colors, search, alternatives. Pure functions; stock comes in as a callback
// `avail(variantCode, branchCode) -> number` so the same logic serves pages, JSON and tests.
import { PRODUCTS, COLORS, CATEGORIES, BRANCHES, OCCASIONS } from './catalog-data.js';

export const PRODUCT = Object.fromEntries(PRODUCTS.map((p) => [p.code, p]));
export const BRANCH = Object.fromEntries(BRANCHES.map((b) => [b.code, b]));
export const sizesOf = (p) => Object.keys(p.chart);
export const variantCode = (product, color, size) => `${product}-${color}-${size}`;

/** Every sellable variant. */
export const VARIANTS = PRODUCTS.flatMap((p) => p.colors.flatMap((color) => sizesOf(p).map((size) => ({
  code: variantCode(p.code, color, size), product: p.code, color, size, price: p.price,
}))));
export const VARIANT = Object.fromEntries(VARIANTS.map((v) => [v.code, v]));

/** Parse a variant code leniently: case-insensitive, accepts spaces or underscores. Returns the canonical variant or null. */
export function findVariant(raw) {
  const s = String(raw ?? '').trim().replace(/[\s_]+/g, '-');
  if (Object.hasOwn(VARIANT, s)) return VARIANT[s];
  const lower = s.toLowerCase();
  return VARIANTS.find((v) => v.code.toLowerCase() === lower) ?? null;
}

export const fold = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const money = (n) => `${Math.round(n).toLocaleString('vi-VN')}đ`;
export const colorName = (c) => COLORS[c]?.name ?? c;
export const describeVariant = (v) => `${PRODUCT[v.product].name}, ${colorName(v.color).toLowerCase()}, size ${v.size}`;

/** Search products. Filters: q (free text), cat, color, size, maxPrice, branch, occasion. */
export function search({ q = '', cat = '', color = '', size = '', maxPrice = 0, branch = '', occasion = '' }, avail) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  const results = [];
  for (const p of PRODUCTS) {
    if (cat && p.cat !== cat) continue;
    if (occasion && !p.occasions.includes(occasion)) continue;
    if (maxPrice && p.price > maxPrice) continue;
    if (color && !p.colors.includes(color)) continue;
    if (size && !sizesOf(p).includes(size)) continue;
    if (words.length) {
      const text = fold([p.name, CATEGORIES[p.cat].name, p.material, p.note, ...p.colors.map(colorName), ...p.occasions.map((o) => OCCASIONS[o]), ...p.tags].join(' '));
      if (!words.every((w) => text.includes(w))) continue;
    }
    const colors = color ? [color] : p.colors;
    const sizes = size ? [size] : sizesOf(p);
    const branches = branch ? [branch] : BRANCHES.map((b) => b.code);
    const inStock = [];
    for (const c of colors) for (const s of sizes) for (const b of branches) {
      const n = avail(variantCode(p.code, c, s), b);
      if (n > 0) inStock.push({ variant: variantCode(p.code, c, s), branch: b, qty: n });
    }
    results.push({ product: p, inStock, available: inStock.length > 0 });
  }
  return results.sort((a, b) => Number(b.available) - Number(a.available));
}

/**
 * Alternatives for a variant that is unavailable at a branch, each with what is different.
 * Prefer matching size at the requested branch before suggesting a change of location.
 */
export function alternatives(variant, branch, avail, { limit = 3, maxPrice = 0, quantity = 1, items = [] } = {}) {
  const p = PRODUCT[variant.product];
  const out = [];
  const hasStock = (v, b) => {
    const existing = items.find((i) => i.variant.code === v.code && v.code !== variant.code);
    const needed = quantity + (existing?.qty ?? 0);
    return needed <= 3 && avail(v.code, b) >= needed;
  };
  const push = (v, b, diff) => {
    if (out.length >= limit || out.some((o) => o.variant.code === v.code && o.branch === b)) return;
    if (maxPrice && v.price > maxPrice) return;
    if (hasStock(v, b)) out.push({ variant: v, branch: b, diff });
  };
  for (const c of p.colors) if (c !== variant.color) push(VARIANT[variantCode(p.code, c, variant.size)], branch, `khác màu: ${colorName(c).toLowerCase()} thay cho ${colorName(variant.color).toLowerCase()}`);
  const similar = PRODUCTS.filter((x) => x.code !== p.code && CATEGORIES[x.cat].slot === CATEGORIES[p.cat].slot && (x.cat === p.cat || x.tags.some((t) => p.tags.includes(t) || p.pairs.includes(t))));
  for (const x of similar) {
    const s = variant.size;
    if (!sizesOf(x).includes(s)) continue;
    const c = [variant.color, ...x.colors].find((color) => x.colors.includes(color) && hasStock(VARIANT[variantCode(x.code, color, s)], branch));
    if (!c) continue;
    const v = VARIANT[variantCode(x.code, c, s)];
    const priceDiff = x.price - p.price;
    const parts = [`mẫu khác: ${x.name.toLowerCase()}`];
    if (c !== variant.color) parts.push(`màu ${colorName(c).toLowerCase()}`);
    if (priceDiff) parts.push(`${priceDiff > 0 ? 'đắt hơn' : 'rẻ hơn'} ${money(Math.abs(priceDiff))}`);
    if (x.material !== p.material) parts.push(`chất ${x.material.toLowerCase()}`);
    push(v, branch, parts.join(', '));
  }
  for (const b of BRANCHES) if (b.code !== branch) push(variant, b.code, `cùng món, nhưng ở chi nhánh ${b.name}`);
  return out;
}

/** Same product and size in darker colors, darkest last. Used for "make the trousers darker". */
export function darkerColors(variant) {
  const p = PRODUCT[variant.product];
  const own = COLORS[variant.color].light;
  return p.colors.filter((c) => COLORS[c].light < own).sort((a, b) => COLORS[b].light - COLORS[a].light);
}
