// The runtime: animations, state machines, constraints, skinning and the drawing list. The browser player and the
// server (PNG strips, state machine traces) run this same file, so what an agent sees is what a person sees (INV-9).
import { PROPS } from './vocab.js';
import { clamp, easeFn, fmt, mix, paintObj } from './values.js';
import { animOf, bareBones, drawLayers, effectiveCoat, effectiveLayer, effectiveOutfit, layersOf, machineOf, nodeOf, outfitsOf, wornOutfit } from './doc.js';

// Animations ------------------------------------------------------------------------------------------------------
export function animTime(anim, t) {
  const d = anim.dur > 0 ? anim.dur : 1e-4;
  if (anim.loop === 'loop') return ((t % d) + d) % d;
  if (anim.loop === 'pingpong') {
    const c = ((t % (2 * d)) + 2 * d) % (2 * d);
    return c <= d ? c : 2 * d - c;
  }
  return clamp(t, 0, d);
}

export function trackValue(track, t) {
  const ks = track.keys;
  const kind = PROPS[track.prop].kind;
  if (t <= ks[0].t) return ks[0].v;
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i], b = ks[i + 1];
    if (t < b.t) {
      if (a.e === 'hold') return a.v;
      const span = b.t - a.t;
      return mix(kind, a.v, b.v, easeFn(a.e)(span > 0 ? (t - a.t) / span : 1));
    }
  }
  return ks[ks.length - 1].v;
}

/** Values an animation writes at its local time: Map node -> { prop: value }. */
export function animPose(anim, time) {
  const out = new Map();
  for (const tr of anim.tracks) {
    if (!tr.keys.length) continue;
    let o = out.get(tr.node);
    if (!o) out.set(tr.node, (o = {}));
    o[tr.prop] = trackValue(tr, time);
  }
  return out;
}

/** Timeline events passed while an animation's raw time goes from t0 to t1 (loops and ping-pong included). */
export function eventsBetween(anim, t0, t1) {
  const evs = anim.events ?? [];
  if (!evs.length || !(t1 > t0)) return [];
  const d = anim.dur > 0 ? anim.dur : 1e-4;
  const out = [];
  if (anim.loop === 'once') { for (const e of evs) if (e.t > t0 && e.t <= t1) out.push(e); return out; }
  const period = anim.loop === 'pingpong' ? 2 * d : d;
  for (const e of evs) {
    const marks = anim.loop === 'pingpong' && e.t > 0 && e.t < d ? [e.t, 2 * d - e.t] : [e.t];
    for (const c of marks) {
      for (let k = Math.ceil((t0 - c) / period); c + k * period <= t1 && out.length < 50; k++) if (c + k * period > t0) out.push(e);
    }
  }
  return out;
}

const baseValue = (doc, node, prop) => {
  const n = nodeOf(doc, node);
  return n && n.props[prop] !== undefined ? n.props[prop] : PROPS[prop].def;
};
/** Blend two poses; a property only one side writes blends with the part's own value. */
export function blendPoses(doc, a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const out = new Map();
  for (const name of new Set([...a.keys(), ...b.keys()])) {
    const pa = a.get(name) ?? {}, pb = b.get(name) ?? {};
    const o = {};
    for (const prop of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
      const va = prop in pa ? pa[prop] : baseValue(doc, name, prop);
      const vb = prop in pb ? pb[prop] : baseValue(doc, name, prop);
      o[prop] = mix(PROPS[prop].kind, va, vb, k);
    }
    out.set(name, o);
  }
  return out;
}

// State machines --------------------------------------------------------------------------------------------------
export class Machine {
  constructor(doc, name) {
    this.doc = doc;
    this.def = machineOf(doc, name) ?? doc.machines[0];
    this.time = 0;
    this.inputs = {};
    this.fired = new Set();
    this.trace = [];
    this.pending = []; // events not yet taken by the host
    this.eventLog = []; // every event, for traces
    if (!this.def) { this.layers = []; return; }
    for (const i of this.def.inputs) this.inputs[i.name] = i.type === 'trigger' ? false : i.value;
    this.layers = layersOf(this.def).map((layer) => {
      const states = this.def.states.filter((s) => s.layer === layer);
      return { name: layer, cur: states.find((s) => s.entry) ?? states[0], t: 0, prev: null, fadeT: 0, fade: 0 };
    });
    for (const L of this.layers) if (L.cur) this.started(L.cur);
  }
  input(name) { return this.def?.inputs.find((i) => i.name === name); }
  set(name, value) {
    const i = this.input(name);
    if (!i) return false;
    if (i.type === 'trigger') { if (value) this.fired.add(name); return true; }
    if (i.type === 'text') this.inputs[name] = String(value ?? '').slice(0, 400);
    else this.inputs[name] = i.type === 'number' ? Number(value) || 0 : Boolean(value) && value !== '0' && value !== 'false';
    return true;
  }
  fire(name) { return this.set(name, true); }
  /** Record an event; hosts take them with takeEvents(). */
  event(name, from) {
    const e = { name, t: this.time, from };
    this.pending.push(e);
    this.eventLog.push(e);
    if (this.pending.length > 100) this.pending.shift();
    if (this.eventLog.length > 300) this.eventLog.shift();
  }
  takeEvents() { const out = this.pending; this.pending = []; return out; }
  started(s) {
    if (s.enter) this.event(s.enter, `state ${s.name}`);
    const a = s.anim ? animOf(this.doc, s.anim) : null;
    for (const e of a?.events ?? []) if (e.t === 0) this.event(e.name, `${a.name} at 0s`);
  }
  stateDur(s) {
    if (s.anim) return animOf(this.doc, s.anim)?.dur ?? 0;
    if (s.blend) return Math.max(0, ...s.blend.points.map((p) => animOf(this.doc, p.anim)?.dur ?? 0));
    return 0;
  }
  check(c) {
    if (c.op === 'fire') return this.fired.has(c.input);
    let v = this.inputs[c.input];
    if (typeof c.value === 'string') return c.op === '==' ? String(v ?? '') === c.value : String(v ?? '') !== c.value;
    if (typeof c.value === 'boolean') return c.op === '==' ? Boolean(v) === c.value : Boolean(v) !== c.value;
    v = Number(v) || 0;
    switch (c.op) {
      case '==': return Math.abs(v - c.value) < 1e-9;
      case '!=': return Math.abs(v - c.value) >= 1e-9;
      case '>': return v > c.value;
      case '>=': return v >= c.value;
      case '<': return v < c.value;
      case '<=': return v <= c.value;
      default: return false;
    }
  }
  advance(dt) {
    if (!this.def) return;
    this.time += dt;
    for (const L of this.layers) {
      if (!L.cur) continue;
      const t0 = L.t;
      L.t += dt * L.cur.speed;
      const a = L.cur.anim ? animOf(this.doc, L.cur.anim) : null;
      if (a) for (const e of eventsBetween(a, t0, L.t)) this.event(e.name, `${a.name} at ${fmt(e.t)}s`);
      if (L.prev) {
        L.prev.t += dt * L.prev.s.speed;
        L.fadeT += dt;
        if (L.fadeT >= L.fade) L.prev = null;
      }
      for (const g of this.def.gos) {
        const to = this.def.states.find((s) => s.name === g.to);
        if (!to || to.layer !== L.name) continue;
        if (g.from === 'any' ? g.to === L.cur.name : g.from !== L.cur.name) continue;
        if (!g.when.every((c) => this.check(c))) continue;
        if (g.exit !== null && L.t + 1e-9 < this.stateDur(L.cur) * g.exit) continue;
        this.trace.push({ t: this.time, layer: L.name, from: L.cur.name, to: to.name });
        L.prev = g.fade > 0 ? { s: L.cur, t: L.t } : null;
        L.fade = g.fade;
        L.fadeT = 0;
        L.cur = to;
        L.t = 0;
        this.started(to);
        break; // one transition per layer per step
      }
    }
    this.fired.clear(); // triggers last one step, for every layer
  }
  statePose(s, t) {
    if (s.anim) {
      const a = animOf(this.doc, s.anim);
      return a ? animPose(a, animTime(a, t)) : new Map();
    }
    if (s.blend) {
      const pts = s.blend.points;
      const x = Number(this.inputs[s.blend.input]) || 0;
      const poseAt = (p) => { const a = animOf(this.doc, p.anim); return a ? animPose(a, animTime(a, t)) : new Map(); };
      if (x <= pts[0].at) return poseAt(pts[0]);
      if (x >= pts[pts.length - 1].at) return poseAt(pts[pts.length - 1]);
      for (let i = 0; i < pts.length - 1; i++) {
        if (x <= pts[i + 1].at) return blendPoses(this.doc, poseAt(pts[i]), poseAt(pts[i + 1]), (x - pts[i].at) / (pts[i + 1].at - pts[i].at || 1));
      }
    }
    return new Map();
  }
  /** Map node -> { prop: value } for this moment: layers in order, then binds. */
  pose() {
    const out = new Map();
    const put = (name, o) => { const cur = out.get(name); if (cur) Object.assign(cur, o); else out.set(name, { ...o }); };
    for (const L of this.layers) {
      if (!L.cur) continue;
      let p = this.statePose(L.cur, L.t);
      if (L.prev && L.fade > 0) p = blendPoses(this.doc, this.statePose(L.prev.s, L.prev.t), p, clamp(L.fadeT / L.fade, 0, 1));
      for (const [n, o] of p) put(n, o);
    }
    for (const b of this.def?.binds ?? []) {
      if (!nodeOf(this.doc, b.node)) continue;
      let v = this.inputs[b.input];
      if (b.prop === 'text') { put(b.node, { text: typeof v === 'number' ? fmt(v) : typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v ?? '') }); continue; }
      v = typeof v === 'boolean' ? (v ? 1 : 0) : Number(v) || 0;
      const k = clamp((v - b.from[0]) / (b.from[1] - b.from[0] || 1), 0, 1);
      const mapped = b.to[0] + (b.to[1] - b.to[0]) * k;
      const cur = out.get(b.node)?.[b.prop] ?? baseValue(this.doc, b.node, b.prop);
      put(b.node, { [b.prop]: b.mode === 'add' ? cur + mapped : mapped });
    }
    return out;
  }
  /** A part and its parents, then board: the parts whose listeners hear an event on this part. */
  chain(nodeName) {
    const out = [];
    for (let n = nodeName ? nodeOf(this.doc, nodeName) : null; n && out.length < 64; n = n.parent ? nodeOf(this.doc, n.parent) : null) out.push(n.name);
    out.push('board');
    return out;
  }
  /** Run the listeners for an event on these parts. pos: [x, y] or (part) => [x, y], -1..1. */
  emit(event, names, pos) {
    if (!this.def) return false;
    let ran = false;
    for (const o of this.def.ons) {
      if (o.event !== event || !names.includes(o.node)) continue;
      if (o.fire) ran = this.fire(o.fire) || ran;
      if (o.set) ran = this.set(o.set.input, o.set.value) || ran;
      const p = typeof pos === 'function' ? pos(o.node) : pos;
      if (o.follow && p) {
        if (o.follow[0]) ran = this.set(o.follow[0], clamp(p[0], -1, 1)) || ran;
        if (o.follow[1]) ran = this.set(o.follow[1], clamp(p[1], -1, 1)) || ran;
      }
      if (o.emit) { this.event(o.emit, `${event} on ${o.node}`); ran = true; }
    }
    return ran;
  }
  /** A pointer event on a part (or the board when nodeName is null). Returns true if anything ran. */
  pointer(event, nodeName, pos) { return this.emit(event, this.chain(nodeName), pos); }
  status() {
    return this.layers.map((L) => ({ layer: L.name, state: L.cur?.name ?? null, time: L.t, fading: L.prev ? L.prev.s.name : null }));
  }
}

// Matrices --------------------------------------------------------------------------------------------------------
const DEG = 180 / Math.PI;
export const IDENT = [1, 0, 0, 1, 0, 0];
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export function invert(m) {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-12;
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}
function local(x, y, deg, sx, sy) {
  const a = deg / DEG, c = Math.cos(a), s = Math.sin(a);
  return [c * sx, s * sx, -s * sy, c * sy, x, y];
}
export const applyM = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const rotOf = (m) => Math.atan2(m[1], m[0]) * DEG;
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
const lerpAngle = (a, b, s) => a + wrap180(b - a) * s;

/**
 * World matrices of every part for a pose, after constraints. Returns { W: name -> matrix, value(node, prop) }.
 * Constraints run in order; each one reads the matrices the ones before it produced.
 */
export function solve(doc, pose = null, { constraints = true } = {}) {
  const byName = new Map(doc.nodes.map((n) => [n.name, n]));
  const kids = new Map();
  for (const n of doc.nodes) {
    const k = n.parent ?? '';
    if (!kids.has(k)) kids.set(k, []);
    kids.get(k).push(n);
  }
  const fixed = new Map();
  const value = (n, p) => {
    const f = fixed.get(n.name);
    if (f && f[p] !== undefined) return f[p];
    const o = pose?.get(n.name);
    if (o && o[p] !== undefined) return o[p];
    return n.props[p] !== undefined ? n.props[p] : PROPS[p].def;
  };
  const world = () => {
    const W = new Map();
    const walk = (key, M, depth) => {
      for (const n of kids.get(key) ?? []) {
        const m = mul(M, local(value(n, 'x'), value(n, 'y'), value(n, 'rotation'), value(n, 'scale_x'), value(n, 'scale_y')));
        W.set(n.name, m);
        if (depth < 64) walk(n.name, m, depth + 1);
      }
    };
    walk('', IDENT, 0);
    return W;
  };
  let W = world();
  const fix = (name, o) => fixed.set(name, { ...(fixed.get(name) ?? {}), ...o });
  if (constraints) {
    for (const c of doc.constraints ?? []) {
      const n = byName.get(c.node);
      const t = c.target ? W.get(c.target) : null;
      if (!n || (c.target && !t)) continue;
      const pw = n.parent ? W.get(n.parent) : IDENT;
      const s = c.strength ?? 1;
      if (c.type === 'aim') {
        const w = W.get(n.name);
        const want = Math.atan2(t[5] - w[5], t[4] - w[4]) * DEG + (c.angle ?? 0) - rotOf(pw);
        fix(n.name, { rotation: lerpAngle(value(n, 'rotation'), want, s) });
      } else if (c.type === 'follow') {
        const [lx, ly] = applyM(invert(pw), t[4], t[5]);
        const o = { x: value(n, 'x') + (lx - value(n, 'x')) * s, y: value(n, 'y') + (ly - value(n, 'y')) * s };
        if (c.rotation) o.rotation = lerpAngle(value(n, 'rotation'), rotOf(t) - rotOf(pw), s);
        fix(n.name, o);
      } else if (c.type === 'limit') {
        fix(n.name, { rotation: clamp(value(n, 'rotation'), c.min, c.max) });
      } else if (c.type === 'ik') {
        const up = byName.get(n.parent);
        if (!up) continue;
        const Wu = W.get(up.name), Wl = W.get(n.name);
        const A = [Wu[4], Wu[5]];
        const L1 = Math.hypot(Wl[4] - A[0], Wl[5] - A[1]);
        const L2 = value(n, 'length') * Math.hypot(Wl[0], Wl[1]);
        if (L1 < 1e-6 || L2 < 1e-6) continue;
        const tx = t[4] - A[0], ty = t[5] - A[1];
        const d = clamp(Math.hypot(tx, ty), Math.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4);
        const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
        const phi1 = Math.atan2(ty, tx) - (c.bend ?? 1) * Math.acos(cosA);
        const E = [A[0] + L1 * Math.cos(phi1), A[1] + L1 * Math.sin(phi1)];
        const phi2 = Math.atan2(t[5] - E[1], t[4] - E[0]);
        // The upper bone turns so the direction to the lower bone's pivot (in its own frame) points along phi1.
        const alpha = Math.atan2(value(n, 'y'), value(n, 'x')) * DEG;
        const upperWorld = phi1 * DEG - alpha;
        const upW = up.parent ? W.get(up.parent) : IDENT;
        fix(up.name, { rotation: lerpAngle(value(up, 'rotation'), upperWorld - rotOf(upW), s) });
        fix(n.name, { rotation: lerpAngle(value(n, 'rotation'), phi2 * DEG - upperWorld, s) });
      }
      W = world();
    }
  }
  return { W, value, kids, byName };
}

// Geometry --------------------------------------------------------------------------------------------------------
const K = 0.5522847498;
function shapeSegs(type, v, weightedPoints = null) {
  const ox = v('offset_x'), oy = v('offset_y');
  if (type === 'rect') {
    const w = Math.max(0, v('width')), h = Math.max(0, v('height'));
    const r = Math.min(Math.max(0, v('radius')), w / 2, h / 2);
    const x0 = -w / 2 + ox, y0 = -h / 2 + oy, x1 = x0 + w, y1 = y0 + h;
    if (r <= 0) return [['M', x0, y0], ['L', x1, y0], ['L', x1, y1], ['L', x0, y1], ['Z']];
    const c = r * K;
    return [['M', x0 + r, y0], ['L', x1 - r, y0], ['C', x1 - r + c, y0, x1, y0 + r - c, x1, y0 + r], ['L', x1, y1 - r], ['C', x1, y1 - r + c, x1 - r + c, y1, x1 - r, y1],
      ['L', x0 + r, y1], ['C', x0 + r - c, y1, x0, y1 - r + c, x0, y1 - r], ['L', x0, y0 + r], ['C', x0, y0 + r - c, x0 + r - c, y0, x0 + r, y0], ['Z']];
  }
  if (type === 'ellipse') {
    const rx = Math.max(0, v('width')) / 2, ry = Math.max(0, v('height')) / 2, cx = rx * K, cy = ry * K;
    return [['M', ox, oy - ry], ['C', ox + cx, oy - ry, ox + rx, oy - cy, ox + rx, oy], ['C', ox + rx, oy + cy, ox + cx, oy + ry, ox, oy + ry],
      ['C', ox - cx, oy + ry, ox - rx, oy + cy, ox - rx, oy], ['C', ox - rx, oy - cy, ox - cx, oy - ry, ox, oy - ry], ['Z']];
  }
  if (type === 'polygon' || type === 'star') {
    const n = Math.max(3, Math.round(v('sides'))), rx = v('width') / 2, ry = v('height') / 2;
    const count = type === 'star' ? n * 2 : n;
    const pts = [];
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      const f = type === 'star' && i % 2 ? v('inner') : 1;
      pts.push([ox + Math.cos(a) * rx * f, oy + Math.sin(a) * ry * f]);
    }
    return [['M', ...pts[0]], ...pts.slice(1).map((p) => ['L', ...p]), ['Z']];
  }
  if (type === 'path') {
    const pts = weightedPoints ?? (v('pts') ?? []).map(([x, y]) => [x + ox, y + oy]);
    if (pts.length < 2) return [];
    const closed = v('closed'), s = clamp(v('smooth'), 0, 1);
    const segs = [['M', ...pts[0]]];
    const n = pts.length;
    const at = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      if (s <= 0) segs.push(['L', ...p2]);
      else segs.push(['C', p1[0] + ((p2[0] - p0[0]) * s) / 6, p1[1] + ((p2[1] - p0[1]) * s) / 6, p2[0] - ((p3[0] - p1[0]) * s) / 6, p2[1] - ((p3[1] - p1[1]) * s) / 6, ...p2]);
    }
    if (closed) segs.push(['Z']);
    return segs;
  }
  return [];
}

function segsLength(segs) {
  let len = 0, x = 0, y = 0, sx = 0, sy = 0;
  for (const s of segs) {
    if (s[0] === 'M') { x = sx = s[1]; y = sy = s[2]; continue; }
    if (s[0] === 'L') { len += Math.hypot(s[1] - x, s[2] - y); x = s[1]; y = s[2]; continue; }
    if (s[0] === 'Z') { len += Math.hypot(sx - x, sy - y); x = sx; y = sy; continue; }
    let px = x, py = y;
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, u = 1 - t;
      const qx = u * u * u * x + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5];
      const qy = u * u * u * y + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6];
      len += Math.hypot(qx - px, qy - py);
      px = qx; py = qy;
    }
    x = s[5]; y = s[6];
  }
  return len;
}

const r2 = (n) => Math.round(n * 100) / 100;
export const segsToD = (segs) => segs.map((s) => s[0] + s.slice(1).map(r2).join(' ')).join('');
const mapSegs = (segs, f) => segs.map((s) => {
  if (s.length === 1) return s;
  const out = [s[0]];
  for (let i = 1; i + 1 < s.length; i += 2) out.push(...f(s[i], s[i + 1]));
  return out;
});

function distToSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2, 0, 1) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

// The rest pose (parts as written, no animation or constraint) is what skinned outlines are drawn against.
const REST = new WeakMap();
function rest(doc) {
  let r = REST.get(doc);
  if (!r) { r = solve(doc, null, { constraints: false }); REST.set(doc, r); }
  return r;
}

function skinTransform(doc, n, solved) {
  const R = rest(doc);
  const Rp = R.W.get(n.name);
  const bones = (n.props.skin ?? []).flatMap((b, index) => {
    if (!R.W.has(b) || !solved.W.has(b)) return [];
    const m = R.W.get(b);
    return [{ index, seg: [[m[4], m[5]], applyM(m, R.value(R.byName.get(b), 'length'), 0)], M: mul(solved.W.get(b), invert(m)) }];
  });
  if (!bones.length || !Rp) return null;
  return (x, y, weights) => {
    const q = applyM(Rp, x, y);
    let sum = 0, ox = 0, oy = 0;
    for (const b of bones) {
      const w = weights ? weights[b.index] : 1 / (distToSegment(q, b.seg[0], b.seg[1]) + 5) ** 4;
      if (!w) continue;
      const [px, py] = applyM(b.M, q[0], q[1]);
      ox += px * w; oy += py * w; sum += w;
    }
    return sum ? [ox / sum, oy / sum] : q;
  };
}

/** Authored path vertices in board coordinates, with morphing, skinning and offsets applied. */
export function outlinePoints(doc, node, solved) {
  const bend = node.props.skin?.length && skinTransform(doc, node, solved);
  const weights = node.props.skin_weights?.length ? new Map(node.props.skin_weights) : null;
  const ox = solved.value(node, 'offset_x'), oy = solved.value(node, 'offset_y');
  const matrix = solved.W.get(node.name);
  return solved.value(node, 'pts').map(([x, y], i) =>
    bend ? bend(x + ox, y + oy, weights?.get(i)) : applyM(matrix, x + ox, y + oy));
}

/** Lines of a text part: \n breaks, and wrap breaks long lines at spaces (width estimated from the font size). */
export function textLines(text, size, wrap) {
  const lines = [];
  for (const raw of String(text).split('\n')) {
    if (!(wrap > 0)) { lines.push(raw); continue; }
    const max = Math.max(1, Math.floor(wrap / (size * 0.55)));
    let cur = '';
    for (const word of raw.split(' ')) {
      if (!cur) cur = word;
      else if ((cur + ' ' + word).length <= max) cur += ' ' + word;
      else { lines.push(cur); cur = word; }
    }
    lines.push(cur);
  }
  return lines.slice(0, 40);
}

// Draw layers and bare bones only change with the document, not with the pose: worked out once per document.
const ORDER = new WeakMap();
function orderOf(doc) {
  let o = ORDER.get(doc);
  if (!o) {
    const byName = new Map(doc.nodes.map((n) => [n.name, n]));
    const index = new Map(drawLayers(doc).map((l, i) => [l.name, i]));
    const layer = new Map(doc.nodes.map((n) => [n.name, effectiveLayer(doc, n.name, byName)]));
    const coat = new Map(doc.nodes.map((n) => [n.name, effectiveCoat(doc, n.name, byName)]));
    const outfit = new Map(doc.nodes.map((n) => [n.name, effectiveOutfit(doc, n.name, byName)]));
    const coated = [...coat.values()].some((c) => c !== 'none');
    o = { index, layer, coat, outfit, coated, outfits: outfitsOf(doc), bare: new Set(bareBones(doc)), looks: new Map(drawLayers(doc).map((l) => [l.name, l])) };
    ORDER.set(doc, o);
  }
  return o;
}

/**
 * The drawing list for a document and a pose. Draw layers come first: every part draws on its layer (its own or
 * its nearest parent's), back to front in the layer list; parts on no layer draw under all of them. Inside one
 * layer, parts keep the tree order (depth first, siblings in order, behind before the parent). Each item carries
 * its world matrix, outline, paint, clip and effects. Groups and bones draw nothing but carry their children.
 * bones: true shows every bone, 'bare' only bones with nothing drawn on them yet (a skeleton waiting for parts).
 * Inside a layer, coats stack: base (the bare body) < skin < clothes. Only the worn outfit shows (wear overrides
 * doc.wearing). coats: which coats to show; without skin, the bare body turns mannequin grey.
 */
export function frame(doc, pose = null, { bones = false, origins = null, coats = null, wear = undefined } = {}) {
  const solved = solve(doc, pose);
  const { W, kids, byName } = solved;
  if (origins) for (const [name, m] of W) origins.set(name, [m[4], m[5]]);
  const order = orderOf(doc);
  const items = [];
  const behind = (n) => Boolean(solved.value(n, 'behind'));
  const geometry = (node, value) => {
    const weighted = node.props.skin_weights?.length ? outlinePoints(doc, node, solved) : null;
    const segs = shapeSegs(node.type, value, weighted);
    if (weighted) return { segs, m: IDENT };
    const bend = segs.length && node.props.skin?.length && skinTransform(doc, node, solved);
    return bend ? { segs: mapSegs(segs, bend), m: IDENT } : { segs, m: W.get(node.name) };
  };
  const clipOf = (name) => {
    const c = byName.get(name);
    if (!c) return null;
    const value = p => solved.value(c, p);
    const { segs, m } = c.props.skin_weights?.length ? geometry(c, value)
      : { segs: shapeSegs(c.type, value), m: W.get(name) };
    return segs.length ? { id: name, d: segsToD(segs), m } : null;
  };
  const walk = (key, alpha, clip, depth, only) => {
    for (const n of kids.get(key) ?? []) {
      if (behind(n) !== only) continue;
      const v = (p) => solved.value(n, p);
      if (!v('visible')) continue;
      const op = alpha * clamp(v('opacity'), 0, 1);
      const myClip = v('clip') ? clipOf(v('clip')) ?? clip : clip;
      const M = W.get(n.name);
      if (depth < 64) walk(n.name, op, myClip, depth + 1, true);
      const fx = v('blur') > 0 || (v('shadow_color') !== 'none' && n.type !== 'group' && n.type !== 'bone')
        ? { blur: v('blur'), sx: v('shadow_x'), sy: v('shadow_y'), sb: v('shadow_blur'), sc: v('shadow_color') } : null;
      if (n.type === 'text') {
        items.push({ name: n.name, kind: 'text', m: M, lines: textLines(v('text'), v('font_size'), v('wrap')), lh: v('line_height'), size: v('font_size'), weight: v('font_weight'), align: v('align'), ox: v('offset_x'), oy: v('offset_y'), fill: v('fill'), stroke: v('stroke'), sw: v('stroke_width'), op, clip: myClip, fx });
      } else if (n.type === 'bone') {
        if (bones === true || (bones === 'bare' && order.bare.has(n.name))) items.push({ name: n.name, kind: 'bone', m: M, len: v('length'), op: 1 });
      } else if (n.type !== 'group') {
        const { segs, m } = geometry(n, v);
        if (segs.length) {
          const ts = clamp(v('trim_start'), 0, 1), te = clamp(v('trim_end'), 0, 1);
          const trimmed = ts > 0 || te < 1;
          items.push({ name: n.name, kind: 'path', m, d: segsToD(segs), segs, len: trimmed ? segsLength(segs) : 0, trim: trimmed ? [ts, te] : null, dash: v('dash_on') > 0 ? [v('dash_on'), v('dash_off'), v('dash_offset')] : null, fill: v('fill'), stroke: v('stroke'), sw: v('stroke_width'), cap: v('cap'), join: v('join'), op, clip: myClip, fx });
        }
      }
      if (depth < 64) walk(n.name, op, myClip, depth + 1, false);
    }
  };
  walk('', 1, null, 0, true); // top-level parts marked behind go under everything else
  walk('', 1, null, 0, false);
  if (!order.index.size && !order.coated && !order.outfits.length && !coats) return items;
  // Stable sort by layer, then coat; bones on top so a skeleton stays visible while parts are drawn onto it.
  const worn = wear !== undefined ? wear : wornOutfit(doc);
  const show = coats ? new Set(coats) : null;
  const COAT_RANK = { none: 0, base: 0, skin: 1, clothes: 2 };
  const rank = (it) => (it.kind === 'bone' ? [Infinity, 0] : [order.index.get(order.layer.get(it.name)) ?? -1, COAT_RANK[order.coat.get(it.name)] ?? 0]);
  const out = [];
  for (const [it] of items.map((x, i) => [x, rank(x), i]).sort((a, b) => a[1][0] - b[1][0] || a[1][1] - b[1][1] || a[2] - b[2])) {
    if (it.kind !== 'bone') {
      const look = order.looks.get(order.layer.get(it.name));
      if (look?.visible === false) continue;
      if (look?.opacity !== undefined && look.opacity < 1) it.op *= look.opacity;
      const outfit = order.outfit.get(it.name);
      if (outfit && outfit !== worn) continue;
      if (show) {
        const c = order.coat.get(it.name), coat = c === 'none' ? 'base' : c;
        if (!show.has(coat)) continue;
        if (coat === 'base' && !show.has('skin')) Object.assign(it, { fill: mannequin(it.fill) });
      }
    }
    out.push(it);
  }
  return out;
}

/** A paint as mannequin grey: dark ink stays, lighter colours become greys that keep their lightness order. */
function mannequin(paint) {
  const p = paintObj(paint);
  if (p.type === 'none' || !p.stops.length) return paint;
  const [r, g, b] = p.stops[0];
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum < 70) return paint;
  const v = Math.round(clamp(170 + (lum - 128) * 0.35, 150, 236)).toString(16).padStart(2, '0');
  return v + v + v;
}

/** World bounding box of each drawn part at a pose: name -> [x0, y0, x1, y1]. */
export function boxes(doc, pose = null) {
  const out = new Map();
  for (const it of frame(doc, pose)) {
    let pts = [];
    if (it.kind === 'path') for (const s of it.segs) for (let i = 1; i + 1 < s.length; i += 2) pts.push([s[i], s[i + 1]]);
    else if (it.kind === 'text') {
      const w = Math.max(...it.lines.map((l) => l.length)) * it.size * 0.55, h = it.size * it.lh * it.lines.length;
      const x0 = it.align === 'left' ? 0 : it.align === 'right' ? -w : -w / 2;
      pts = [[x0 + it.ox, -h / 2 + it.oy], [x0 + w + it.ox, h / 2 + it.oy]];
      pts.push([pts[0][0], pts[1][1]], [pts[1][0], pts[0][1]]);
    }
    if (!pts.length) continue;
    const w = pts.map(([x, y]) => applyM(it.m, x, y));
    out.set(it.name, [Math.min(...w.map((p) => p[0])), Math.min(...w.map((p) => p[1])), Math.max(...w.map((p) => p[0])), Math.max(...w.map((p) => p[1]))]);
  }
  return out;
}

/** A pose for one animation at a time t (seconds from its start). */
export function animFrame(doc, name, t) {
  const a = animOf(doc, name);
  return a ? animPose(a, animTime(a, t)) : new Map();
}

/**
 * Run a state machine with a script of inputs and return { trace, events, frames }. script: [{ t, input|event, ... }]
 * frames: poses at the times asked.
 */
export function simulate(doc, machineName, script, times, step = 1 / 60) {
  const m = new Machine(doc, machineName);
  const events = [...script].sort((a, b) => a.t - b.t);
  const want = [...times].sort((a, b) => a - b);
  const end = Math.max(0, ...want, ...events.map((e) => e.t));
  const frames = [];
  const log = [];
  let ei = 0, wi = 0;
  const startStatus = m.status();
  for (let t = 0; t <= end + 1e-9; t += step) {
    while (ei < events.length && events[ei].t <= t + 1e-9) {
      const e = events[ei++];
      const ok = e.event ? m.pointer(e.event, e.node === 'board' ? null : e.node, e.pos) : m.set(e.input, e.value);
      log.push({ t: e.t, what: e.event ? `${e.event} on ${e.node}` : `${e.input}=${typeof e.value === 'string' ? JSON.stringify(e.value) : e.value}`, ok });
    }
    while (wi < want.length && want[wi] <= t + 1e-9) { frames.push({ t: want[wi], pose: m.pose(), status: m.status() }); wi++; }
    m.advance(step);
  }
  while (wi < want.length) frames.push({ t: want[wi++], pose: m.pose(), status: m.status() });
  return { start: startStatus, trace: m.trace, events: m.eventLog, log, frames, inputs: { ...m.inputs } };
}
