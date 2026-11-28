// Group tee design and quote. Shared by the browser (instant preview and price) and the server
// (tee.quote resolution and quote.request commit), so both always agree.
// `pricing` is the object served at /data/tee-pricing.json.

export const POSITIONS = { 'left-chest': 'Ngực trái', 'center-chest': 'Giữa ngực', 'center': 'Giữa thân' };
export const PRINT_SIZES = { small: 'Nhỏ', medium: 'Vừa', large: 'Lớn' };
export const DEFAULT_DESIGN = { nen: 'black', chu: 'white', truoc: '12A3', vt: 'left-chest', co: 'small', sau: '08', cosau: 'large' };

/** Read a design from URLSearchParams (query or fragment). Unknown values fall back with an issue (INV-5). */
export function parseDesign(params, pricing) {
  const get = (k) => (params.get ? params.get(k) : params[k]) ?? undefined;
  const issues = [];
  // The sample texts (12A3 / 08) only fill an empty page. When a link describes a design, a text it leaves out
  // stays empty: a shopper who asked for no back print must not get "08" on the back.
  const described = ['nen', 'chu', 'truoc', 'vt', 'co', 'sau', 'cosau'].some((k) => get(k) !== undefined);
  const d = described ? { ...DEFAULT_DESIGN, truoc: '', sau: '' } : { ...DEFAULT_DESIGN };
  const pickFrom = (key, allowed, label) => {
    const v = get(key);
    if (v === undefined || v === '') return;
    if (allowed.includes(v)) d[key] = v;
    else issues.push({ code: 'invalid_param', param: key, value: v, message: `${label} "${v}" không có. Chọn một trong: ${allowed.join(', ')}.` });
  };
  pickFrom('nen', pricing.baseColors, 'Màu áo');
  pickFrom('chu', pricing.textColors, 'Màu chữ');
  pickFrom('vt', Object.keys(POSITIONS), 'Vị trí chữ');
  pickFrom('co', Object.keys(PRINT_SIZES), 'Cỡ chữ trước');
  pickFrom('cosau', Object.keys(PRINT_SIZES), 'Cỡ chữ sau');
  for (const key of ['truoc', 'sau']) {
    const v = get(key);
    if (v === undefined) continue;
    const text = String(v).trim();
    if (text.length > pricing.maxText) issues.push({ code: 'out_of_range', param: key, value: text, message: `Nội dung tối đa ${pricing.maxText} ký tự.` });
    else d[key] = text;
  }
  if (d.nen === d.chu) issues.push({ code: 'invalid_param', param: 'chu', value: d.chu, message: 'Màu chữ trùng màu áo nên sẽ không nhìn thấy.' });
  return { design: d, issues };
}

/** Design as ordered key/value pairs, for links that reopen exactly this design. */
export const designParams = (d) => ({ nen: d.nen, chu: d.chu, truoc: d.truoc, vt: d.vt, co: d.co, sau: d.sau, cosau: d.cosau });

/** Price for a quantity: tier, shirt, printing per side, one-time setup, total. */
export function quoteFor(design, qty, pricing) {
  const issues = [];
  const n = Number(qty);
  if (!Number.isInteger(n) || n < pricing.minQty || n > pricing.maxQty) {
    issues.push({ code: 'out_of_range', param: 'sl', value: String(qty), message: `Số lượng từ ${pricing.minQty} đến ${pricing.maxQty} áo.` });
    return { issues, total: 0 };
  }
  const tier = pricing.tiers.find((t) => n >= t.min && n <= t.max);
  const sides = [design.truoc ? 'front' : null, design.sau ? 'back' : null].filter(Boolean);
  const printFront = design.truoc ? pricing.print[design.co] : 0;
  const printBack = design.sau ? pricing.print[design.cosau] : 0;
  const perTee = tier.shirt + printFront + printBack;
  const setup = n >= pricing.setupWaivedFrom ? 0 : sides.length * pricing.setupPerSide;
  const total = perTee * n + setup;
  const next = pricing.tiers.find((t) => t.min > n);
  return { issues, qty: n, tier, shirt: tier.shirt, printFront, printBack, perTee, setup, setupWaived: n >= pricing.setupWaivedFrom, total, sides: sides.length, next };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FONT_SIZE = { small: 15, medium: 24, large: 40 };

/** SVG drawing of one side of the tee. `palette` maps color codes to hex. */
export function teeSvg(design, side, palette, { title = '' } = {}) {
  const fill = palette[design.nen] ?? '#222';
  const ink = palette[design.chu] ?? '#fff';
  const body = 'M70 40 L110 22 Q150 44 190 22 L230 40 L270 92 L232 116 L222 98 L222 300 L78 300 L78 98 L68 116 L30 92 Z';
  let text = '';
  if (side === 'front' && design.truoc) {
    const fs = FONT_SIZE[design.co];
    const [x, y, anchor] = design.vt === 'left-chest' ? [186, 104, 'middle'] : design.vt === 'center-chest' ? [150, 112, 'middle'] : [150, 168, 'middle'];
    text = `<text x="${x}" y="${y}" fill="${ink}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fs}" text-anchor="${anchor}">${esc(design.truoc)}</text>`;
  }
  if (side === 'back' && design.sau) {
    const fs = FONT_SIZE[design.cosau] * 2.2;
    text = `<text x="150" y="${120 + fs * 0.6}" fill="${ink}" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="${fs}" text-anchor="middle">${esc(design.sau)}</text>`;
  }
  const collar = side === 'front' ? '<path d="M110 22 Q150 58 190 22" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="3"/>' : '<path d="M112 24 Q150 36 188 24" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="3"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 320" role="img" aria-label="${esc(title)}"><path d="${body}" fill="${fill}" stroke="rgba(0,0,0,.18)" stroke-width="2"/>${collar}${text}</svg>`;
}
