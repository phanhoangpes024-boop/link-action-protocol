// Public parameter names (LAP spec 3.4): every name in a link, a form or a resolution is English. The code
// keeps its short internal names; this table is the only place where the two meet. Shared by the server and
// the browser. Only English names are accepted from outside.

const COMMON = {
  mon: 'items', cn: 'branch', co: 'owned', ngansach: 'budget', gio: 'time', tong: 'expected_total', loai: 'category',
  mau: 'color', gia: 'max_price', dip: 'occasion', sp: 'product', ma: 'id', don: 'order', ten: 'name', sdt: 'phone',
  ghi_chu: 'note', kieu: 'style', bai: 'post', sl: 'qty', nen: 'shirt_color', chu: 'text_color', truoc: 'front_text',
  vt: 'position', sau: 'back_text', cosau: 'back_size', idem: 'idempotency_key', version: 'seen_version',
};
// The same internal name means something else on a few routes.
const BY_PATH = [
  [/^\/(tee|api\/quote)/, { co: 'front_size' }],
  [/^\/size/, { loai: 'measure' }],
  [/^\/(exchange|api\/exchange)/, { mon: 'item' }],
];

function table(path) {
  let t = COMMON;
  for (const [re, extra] of BY_PATH) if (re.test(path)) t = { ...t, ...extra };
  return t;
}

const entriesOf = (params) => (typeof params?.entries === 'function' && !Array.isArray(params) && !(params.constructor === Object) ? [...params.entries()] : Object.entries(params ?? {}));

/** Internal name to public name for one route. */
export const wireName = (path, key) => table(path)[key] ?? key;

/** Internal keys to public keys (building links, forms and JSON). */
export function toWire(path, params) {
  const t = table(path);
  return Object.fromEntries(entriesOf(params).map(([k, v]) => [t[k] ?? k, v]));
}

/** Public keys to internal keys (reading links and form posts). Internal short names are not accepted. */
export function fromWire(path, params) {
  const t = table(path);
  const back = Object.fromEntries(Object.entries(t).map(([k, v]) => [v, k]));
  const out = {};
  for (const [k, v] of entriesOf(params)) {
    if (back[k]) out[back[k]] = v;
    else if (!t[k]) out[k] = v; // names that are the same inside and outside: q, size, cm, total, user, lap
  }
  return out;
}
