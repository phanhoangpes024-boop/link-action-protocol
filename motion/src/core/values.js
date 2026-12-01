// Values: parsing what agents write, writing it back the same way, and blending between two values.
// Shared with the browser.
import { COLORS, EASES, LIMITS, PROPS } from './vocab.js';

export const fmt = (n) => {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 10000) / 10000;
  return String(Object.is(r, -0) ? 0 : r);
};
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Numbers keep 4 decimals everywhere, so a project rebuilt from its own ops is exactly the same. */
export const round4 = (n) => { const r = Math.round(n * 10000) / 10000; return Object.is(r, -0) ? 0 : r; };

const HEX = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
/** A colour as rrggbb or rrggbbaa (lower case), or null. Named colours from the palette. */
export function parseColor(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (COLORS[s]) return COLORS[s];
  const m = HEX.exec(s);
  if (!m) return null;
  const h = m[1];
  return h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
}

/** paint: none | colour | linear:c1/c2[/c3...][@angle] | radial:c1/c2[/...]. Returns the canonical text or throws. */
export function parsePaint(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'none' || s === 'transparent') return 'none';
  const g = /^(linear|radial):([^@]+)(?:@(-?[0-9.]+))?$/.exec(s);
  if (g) {
    const stops = g[2].split('/').map(parseColor);
    if (stops.length < 2 || stops.length > 6 || stops.some((c) => !c)) throw new Error('gradient needs 2 to 6 colours joined by /, like linear:ffcc00/ff6600@90');
    const angle = g[3] === undefined ? 90 : Number(g[3]);
    if (!Number.isFinite(angle)) throw new Error('gradient angle must be a number of degrees');
    return g[1] === 'linear' ? `linear:${stops.join('/')}@${fmt(angle)}` : `radial:${stops.join('/')}`;
  }
  const c = parseColor(s);
  if (!c) throw new Error(`not a colour: use a hex code like ff8800, none, a gradient, or one of ${Object.keys(COLORS).join(', ')}`);
  return c;
}

const rgba = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
const PAINTS = new Map();
/** { type: none|solid|linear|radial, stops: [[r,g,b,a]], angle } for a canonical paint text. */
export function paintObj(text) {
  let p = PAINTS.get(text);
  if (p) return p;
  if (typeof text === 'object' && text) return text;
  const s = String(text ?? 'none');
  if (s === 'none') p = { type: 'none', stops: [], angle: 90 };
  else if (s.startsWith('linear:') || s.startsWith('radial:')) {
    const [kind, rest] = s.split(':');
    const [cols, ang] = rest.split('@');
    p = { type: kind, stops: cols.split('/').map(rgba), angle: ang === undefined ? 90 : Number(ang) };
  } else p = { type: 'solid', stops: [rgba(s)], angle: 90 };
  if (PAINTS.size > 5000) PAINTS.clear();
  PAINTS.set(s, p);
  return p;
}

const lerp = (a, b, k) => a + (b - a) * k;
function lerpPaint(a, b, k) {
  const A = paintObj(a), B = paintObj(b);
  if (A.type === 'none' && B.type === 'none') return A;
  // none blends as the other paint made transparent, so fades work.
  const clear = (P) => ({ ...P, stops: P.stops.map(([r, g, bb]) => [r, g, bb, 0]) });
  const a2 = A.type === 'none' ? clear(B) : A, b2 = B.type === 'none' ? clear(A) : B;
  const grad = (P) => P.type === 'linear' || P.type === 'radial';
  let type = a2.type, sa = a2.stops, sb = b2.stops;
  if (a2.type !== b2.type) {
    if (grad(a2) && grad(b2)) return k < 0.5 ? a2 : b2;
    if (grad(b2)) { type = b2.type; sa = b2.stops.map(() => a2.stops[0]); }
    else { type = a2.type; sb = a2.stops.map(() => b2.stops[0]); }
  }
  if (sa.length !== sb.length) return k < 0.5 ? a2 : b2;
  return { type, stops: sa.map((c, i) => c.map((v, j) => lerp(v, sb[i][j], k))), angle: lerp(a2.angle, b2.angle, k) };
}

/** Blend two values of one property kind; kinds that cannot blend hold the first value until k reaches 1. */
export function mix(kind, a, b, k) {
  // Numbers and points follow k past 0..1, so back and elastic easing overshoot; the rest stays inside.
  if (kind === 'num') return lerp(a, b, k);
  if (kind === 'int') return Math.round(lerp(a, b, k));
  if (kind === 'pts' && a.length === b.length) return a.map((p, i) => [lerp(p[0], b[i][0], k), lerp(p[1], b[i][1], k)]);
  if (k <= 0) return a;
  if (k >= 1) return b;
  if (kind === 'paint') return lerpPaint(a, b, k);
  return a;
}

/** Parse x/y|x/y|... into [[x, y], ...]. */
export function parsePts(raw) {
  const parts = String(raw ?? '').split('|').map((s) => s.trim()).filter(Boolean);
  const pts = parts.map((p) => p.split('/').map(Number));
  if (pts.length < 2) throw new Error('needs at least 2 points written x/y|x/y');
  if (pts.some((p) => p.length !== 2 || !p.every(Number.isFinite))) throw new Error('points are written x/y|x/y|x/y (numbers, pixels around the pivot)');
  return pts.map(([x, y]) => [round4(x), round4(y)]);
}

function parseWeights(text) {
  if (!text || text === 'none') return [];
  const rows = text.split('|');
  if (rows.length > LIMITS.pts) throw new RangeError(`at most ${LIMITS.pts} weighted points`);
  const indices = new Set();
  return rows.map(row => {
    const match = /^(\d+):([\d./]+)$/.exec(row.trim());
    if (!match) throw new Error('write POINT:WEIGHT/WEIGHT, such as 0:1/0|1:0.7/0.3');
    const index = Number(match[1]);
    const weights = match[2].split('/').map(value => value ? round4(Number(value)) : NaN);
    if (!Number.isSafeInteger(index) || index >= LIMITS.pts || indices.has(index)) throw new Error('point indices must be unique and zero-based');
    if (weights.length > 8 || weights.some(w => !Number.isFinite(w) || w < 0 || w > 1) || !weights.some(w => w > 0)) {
      throw new Error('use weights between 0 and 1, with at least one positive weight per point');
    }
    indices.add(index);
    return [index, weights];
  }).sort(([a], [b]) => a - b);
}

/** Parse one property value from link text, or throw with a helpful message. */
export function parseValue(prop, raw) {
  const def = PROPS[prop];
  const s = String(raw ?? '').trim();
  switch (def.kind) {
    case 'num': case 'int': {
      const n = Number(s);
      if (s === '' || !Number.isFinite(n)) throw new Error(`${prop} must be a number`);
      const v = def.kind === 'int' ? Math.round(n) : round4(n);
      if ((def.min !== undefined && v < def.min) || (def.max !== undefined && v > def.max)) throw new RangeError(`${prop} must be between ${def.min ?? '-'} and ${def.max ?? '-'}`);
      return v;
    }
    case 'bool': {
      if (/^(1|true|yes|on)$/i.test(s)) return true;
      if (/^(0|false|no|off)$/i.test(s)) return false;
      throw new Error(`${prop} is 1 or 0`);
    }
    case 'enum':
      if (!def.values.includes(s.toLowerCase())) throw new Error(`${prop} is one of ${def.values.join(', ')}`);
      return s.toLowerCase();
    case 'text': return s.replace(/\\n/g, '\n').slice(0, LIMITS.text);
    case 'paint': return parsePaint(s);
    case 'pts': return parsePts(s);
    case 'weights': return parseWeights(s);
    case 'ref': return s === 'none' ? '' : s;
    case 'refs': return s === '' || s === 'none' ? [] : s.split('/').map((x) => x.trim()).filter(Boolean);
    default: return s;
  }
}

/** A value written back the way an agent writes it. */
export function formatValue(prop, v) {
  const def = PROPS[prop];
  if (!def) return String(v);
  switch (def.kind) {
    case 'num': case 'int': return fmt(v);
    case 'bool': return v ? '1' : '0';
    case 'pts': return v.map((p) => `${fmt(p[0])}/${fmt(p[1])}`).join('|');
    case 'weights': return v.length ? v.map(([index, weights]) => `${index}:${weights.map(fmt).join('/')}`).join('|') : 'none';
    case 'text': { const t = String(v).replaceAll('\n', '\\n'); return /[,;"=]/.test(t) ? `"${t.replaceAll('"', "'")}"` : t; }
    case 'ref': return v || 'none';
    case 'refs': return v.length ? v.join('/') : 'none';
    default: return String(v);
  }
}

// Easing ---------------------------------------------------------------------------------------------------------
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t, sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x, d = dx(t);
      if (Math.abs(e) < 1e-5) break;
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    if (t < 0 || t > 1 || Math.abs(sx(t) - x) > 1e-3) { // bisection fallback
      let lo = 0, hi = 1; t = x;
      for (let i = 0; i < 30; i++) { if (sx(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    }
    return sy(t);
  };
}
const EASE_FN = {
  linear: (t) => t,
  hold: () => 0,
  in: bezier(0.42, 0, 1, 1),
  out: bezier(0, 0, 0.58, 1),
  inout: bezier(0.42, 0, 0.58, 1),
  back: bezier(0.34, 1.56, 0.64, 1),
  elastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  bounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};
const CUSTOM = new Map();
export function parseEase(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (EASES[s]) return s;
  const m = /^bezier:(-?[0-9.]+)\/(-?[0-9.]+)\/(-?[0-9.]+)\/(-?[0-9.]+)$/.exec(s);
  if (m && [m[1], m[3]].every((v) => Number(v) >= 0 && Number(v) <= 1)) return `bezier:${[m[1], m[2], m[3], m[4]].map((v) => fmt(Number(v))).join('/')}`;
  throw new Error(`ease is one of ${Object.keys(EASES).join(', ')} or bezier:x1/y1/x2/y2`);
}
export function easeFn(name) {
  if (EASE_FN[name]) return EASE_FN[name];
  let f = CUSTOM.get(name);
  if (!f) {
    const [x1, y1, x2, y2] = name.slice(7).split('/').map(Number);
    f = bezier(x1, y1, x2, y2);
    CUSTOM.set(name, f);
  }
  return f;
}

// Names ----------------------------------------------------------------------------------------------------------
export const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export function distance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  // Optimal string alignment: a swap of two neighbouring letters counts as one typo.
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}
/** The closest name in a list, if it is close enough to be a typo. */
export function nearest(word, names) {
  const w = fold(word);
  let best = null, bestD = Infinity;
  for (const n of names) {
    const f = fold(n);
    if (f === w) return n;
    const d = f.startsWith(w) || w.startsWith(f) ? Math.abs(f.length - w.length) * 0.5 : distance(w, f);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best !== null && bestD <= Math.max(1, Math.floor(w.length / 3)) ? best : null;
}
