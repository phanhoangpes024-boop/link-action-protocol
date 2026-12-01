// The link language: ops text -> steps -> a new document, with issues that carry corrected steps (INV-5).
// apply() never touches its input; it is used for previews (GET, INV-1) and again at commit (INV-3).
import {
  ADD_DEFAULTS, CONSTRAINTS, DEFAULT_EASE, DELETE_KINDS, EVENTS, INPUT_TYPES, LIMITS, LOOPS, NAME_RE, OPS, OP_NAMES, PRESETS,
  PROPS, SHORT, TYPES, TYPE_NAMES, TYPE_PROPS,
} from './vocab.js';
import { fmt, formatValue, nearest, parseEase, parsePaint, parseValue, round4 } from './values.js';

import { animOf, bareBones, effectiveLayer, emptyDoc, layerOf, layersOf, machineOf, nodeOf, normalize, outfitsOf, propValue } from './doc.js';
import { GAITS, PART_SHAPES, SKELETONS, SKELETON_NAMES, chainFrom, gait as gaitKeys, mannequinColor, partProps, skeletonNodes, spring as springKeys, template } from './skeleton.js';
// Lookups live in doc.js so the runtime does not import the ops; they are re-exported here for older importers.
export { animOf, emptyDoc, layersOf, machineOf, nodeOf, normalize, propValue };
const SHAPES = ['rect', 'ellipse', 'polygon', 'star', 'path'];
const clone = (v) => structuredClone(v);

// Parsing --------------------------------------------------------------------------------------------------------
/** Split on a separator outside double quotes. */
function splitTop(s, seps) {
  const out = [];
  let cur = '', q = false;
  for (const ch of s) {
    if (ch === '"') { q = !q; cur += ch; continue; }
    if (!q && seps.includes(ch)) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}
const unquote = (v) => (v.length >= 2 && v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v);
const needsQuote = (v) => /[,;"\n]/.test(v);
const quote = (v) => (needsQuote(v) ? `"${v.replaceAll('"', "'")}"` : v);

/** ops text -> [{ op, target, args, params: [[k, v]], text }]. Never throws. */
export function parseOps(text) {
  const steps = [];
  for (const raw of splitTop(String(text ?? ''), [';', '\n'])) {
    const s = raw.trim();
    if (!s) continue;
    const colon = s.indexOf(':');
    const op = (colon < 0 ? s : s.slice(0, colon)).trim().toLowerCase();
    const rest = colon < 0 ? '' : s.slice(colon + 1);
    const args = [], params = [];
    for (const part of splitTop(rest, [','])) {
      const p = part.trim();
      if (!p) continue;
      const eq = splitTop(p, ['=']);
      if (eq.length > 1 && /^[A-Za-z0-9_.%]+$/.test(eq[0].trim())) params.push([eq[0].trim().toLowerCase(), unquote(eq.slice(1).join('=').trim())]);
      else args.push(unquote(p));
    }
    const target = OPS[op]?.target === 'none' ? undefined : args.shift();
    steps.push({ op, target, args, params, text: s });
  }
  return steps;
}

export function serializeStep(st) {
  const parts = [];
  if (st.target !== undefined) parts.push(quote(String(st.target)));
  for (const a of st.args) parts.push(quote(String(a)));
  for (const [k, v] of st.params) parts.push(`${k}=${quote(String(v))}`);
  return `${st.op}:${parts.join(',')}`;
}
export const serializeOps = (steps) => steps.map(serializeStep).join(';');

// Helpers on a document -------------------------------------------------------------------------------------------
export function descendants(doc, name) {
  const out = [];
  const walk = (p) => { for (const n of doc.nodes) if (n.parent === p) { out.push(n.name); walk(n.name); } };
  walk(name);
  return out;
}
const allNames = (doc) => [...doc.nodes.map((n) => n.name), ...doc.anims.map((a) => a.name), ...doc.machines.map((m) => m.name)];
function uniqueName(doc, base) {
  const taken = new Set(allNames(doc));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** prop paths: Node.prop, with shorthands (Node.at -> x and y). */
function expandProp(prop) { return SHORT[prop] ?? [prop]; }

// Apply ----------------------------------------------------------------------------------------------------------
class Ctx {
  constructor(doc, steps) {
    this.doc = doc;
    this.steps = steps;
    this.issues = [];
    this.notes = [];
    this.changes = [];
    this.fixes = new Map(); // step index -> fixed step
    this.i = 0;
  }
  step() { return this.steps[this.i]; }
  issue(code, message, { param = 'ops', value, fix } = {}) {
    const st = this.step();
    this.issues.push({ code, param, value, message: `Step ${this.i + 1} (${st.text.slice(0, 80)}): ${message}`, step: this.i, short: message, fixable: Boolean(fix) });
    if (fix) {
      const f = clone(this.fixes.get(this.i) ?? { ...st, args: [...st.args], params: st.params.map((p) => [...p]) });
      fix(f);
      this.fixes.set(this.i, f);
    }
    return null;
  }
  note(message) { this.notes.push(`Step ${this.i + 1}: ${message}`); }
  change(vi) { this.changes.push(vi); }

  /** Find a name in a list; a typo becomes an issue with the corrected step. */
  pick(kind, name, names, where) {
    if (name === undefined || name === '') return this.issue('missing_param', `${kind} name is missing`);
    if (names.includes(name)) return name;
    const near = nearest(name, names);
    if (near && near.toLowerCase() === String(name).toLowerCase()) return near; // case only: accept quietly
    return this.issue('unknown_code', `unknown ${kind} "${name}"${near ? `; did you mean ${near}?` : names.length ? `. Known: ${names.slice(0, 30).join(', ')}` : ''}`, {
      value: name, fix: near ? where(near) : undefined,
    });
  }
  node(name, where = (n) => (f) => { f.target = n; }) { return this.pick('node', name, this.doc.nodes.map((n) => n.name), where); }
  anim(name, where = (n) => (f) => { f.target = n; }) { return this.pick('animation', name, this.doc.anims.map((a) => a.name), where); }
  machine(name, where = (n) => (f) => { f.target = n; }) {
    if ((name === undefined || name === '') && this.doc.machines.length === 1) return this.doc.machines[0].name;
    if (!this.doc.machines.length) return this.issue('missing_param', 'there is no state machine yet: add one first with machine:Main');
    return this.pick('state machine', name, this.doc.machines.map((m) => m.name), where);
  }
  newName(name, label = 'name') {
    if (!NAME_RE.test(name ?? '')) return this.issue('invalid_param', `${label} "${name ?? ''}" must start with a letter and use only A-Z, a-z, 0-9, _ (max ${LIMITS.name})`, { value: name });
    if (allNames(this.doc).includes(name)) return this.issue('conflict', `the name ${name} is already used`, { value: name, fix: (f) => { const p = f.params.find((x) => x[0] === 'name' || x[0] === 'to'); const nn = uniqueName(this.doc, name); if (p) p[1] = nn; else if (f.args[0] === name) f.args[0] = nn; } });
    return name;
  }
}

const paramMap = (st) => {
  const m = new Map();
  for (const [k, v] of st.params) m.set(k, v);
  return m;
};

/** Apply property params to a node of a given type. Returns the list of props written, or null on error. */
function writeProps(ctx, node, params, skip = []) {
  const allowed = TYPE_PROPS[node.type];
  const written = [];
  const staged = {};
  for (const [k, raw] of params) {
    if (skip.includes(k)) continue;
    const props = SHORT[k] ?? [k];
    if (!SHORT[k] && !PROPS[k]) {
      const near = nearest(k, [...allowed, ...Object.keys(SHORT)]);
      ctx.issue('invalid_param', `unknown property "${k}" for ${node.type}${near ? `; did you mean ${near}?` : `. It takes: ${allowed.join(', ')}`}`, { value: k, fix: near ? (f) => { const p = f.params.find((x) => x[0] === k); if (p) p[0] = near; } : undefined });
      return null;
    }
    const bad = props.find((p) => !allowed.includes(p));
    if (bad) {
      ctx.issue('invalid_param', `a ${node.type} has no ${bad}. It takes: ${allowed.join(', ')}`, { value: k });
      return null;
    }
    let parts = props.length > 1 ? String(raw).split('/') : [raw];
    if (props.length === 2 && parts.length === 1 && k === 'scale') parts = [raw, raw];
    if (parts.length !== props.length) {
      ctx.issue('invalid_param', `${k} takes ${props.length} values joined by / (like ${k}=${props.map(() => '10').join('/')})`, { value: raw });
      return null;
    }
    try {
      props.forEach((p, i) => { staged[p] = parseValue(p, parts[i]); });
    } catch (e) {
      ctx.issue(e instanceof RangeError ? 'out_of_range' : 'invalid_param', `${k}: ${e.message}`, { value: raw });
      return null;
    }
    written.push(...props);
  }
  if (staged.pts && staged.pts.length > LIMITS.pts) { ctx.issue('out_of_range', `at most ${LIMITS.pts} points`); return null; }
  if (staged.clip) {
    const c = ctx.pick('shape', staged.clip, ctx.doc.nodes.filter((n) => SHAPES.includes(n.type)).map((n) => n.name), (n) => (f) => { const x = f.params.find((y) => y[0] === 'clip'); if (x) x[1] = n; });
    if (!c) return null;
    staged.clip = c;
  }
  if (staged.skin) {
    const bones = ctx.doc.nodes.filter((n) => n.type === 'bone').map((n) => n.name);
    // A skinned shape inside one of its bones would move twice (with the bone and with the skin), and a bone inside
    // the shape would move with what it bends.
    const inside = new Set(descendants(ctx.doc, node.name));
    for (let n = node.parent ? nodeOf(ctx.doc, node.parent) : null; n; n = n.parent ? nodeOf(ctx.doc, n.parent) : null) inside.add(n.name);
    for (let i = 0; i < staged.skin.length; i++) {
      const b = ctx.pick('bone', staged.skin[i], bones, (n) => (f) => { const x = f.params.find((y) => y[0] === 'skin'); if (x) x[1] = x[1].replace(staged.skin[i], n); });
      if (!b) return null;
      if (inside.has(b)) { ctx.issue('invalid_param', `${node.name} is inside ${b} (or ${b} inside it); a skinned shape sits next to its bones, for example in the same parent as the first bone`); return null; }
      staged.skin[i] = b;
    }
    if (staged.skin.length > 8) { ctx.issue('out_of_range', 'at most 8 bones per shape'); return null; }
  }
  const weights = staged.skin_weights ?? node.props.skin_weights ?? [];
  if (weights.length) {
    const skin = staged.skin ?? node.props.skin ?? [];
    const points = staged.pts ?? node.props.pts ?? [];
    if (staged.skin && !staged.skin_weights && staged.skin.join('/') !== node.props.skin?.join('/')) {
      return ctx.issue('invalid_param', 'when changing skin bones, send new skin_weights or skin_weights=none in the same step');
    }
    if (staged.pts && !staged.skin_weights && node.props.pts?.length !== points.length) {
      return ctx.issue('invalid_param', 'when changing point count, send new skin_weights or skin_weights=none in the same step');
    }
    if (!skin.length || new Set(skin).size !== skin.length || weights.some(([i, row]) => i >= points.length || row.length !== skin.length)) {
      return ctx.issue('invalid_param', 'skin_weights needs a valid point index and one entry per bone in skin order');
    }
    if (ctx.doc.anims.some(a => a.tracks.some(t => t.node === node.name && t.prop === 'pts' && t.keys.some(k => k.v.length !== points.length)))) {
      return ctx.issue('invalid_param', 'every pts key of a weighted path must have the same point count as the rest path');
    }
  }
  if (staged.layer) {
    // A draw layer must exist; a new name is added on top, a near miss is a typo.
    const names = ctx.doc.layers.map((l) => l.name);
    if (!names.includes(staged.layer)) {
      const near = nearest(staged.layer, names);
      if (near && near.toLowerCase() === staged.layer.toLowerCase()) staged.layer = near;
      else if (near) return ctx.issue('unknown_code', `no layer "${staged.layer}"; did you mean ${near}? (layer:${staged.layer} first makes a new one)`, { value: staged.layer, fix: (f) => { const x = f.params.find((y) => y[0] === 'layer'); if (x) x[1] = near; } });
      else if (!NAME_RE.test(staged.layer)) return ctx.issue('invalid_param', `layer "${staged.layer}" must start with a letter and use only A-Z, a-z, 0-9, _`, { value: staged.layer });
      else {
        if (ctx.doc.layers.length >= LIMITS.drawLayers) return ctx.issue('out_of_range', `at most ${LIMITS.drawLayers} draw layers`);
        ctx.doc.layers.push({ name: staged.layer });
        ctx.change(`Thêm lớp ${staged.layer} ở trên cùng`);
      }
    }
  }
  if (staged.outfit) {
    if (!NAME_RE.test(staged.outfit)) return ctx.issue('invalid_param', `outfit "${staged.outfit}" must start with a letter and use only A-Z, a-z, 0-9, _`, { value: staged.outfit });
    const all = outfitsOf(ctx.doc);
    const near = nearest(staged.outfit, all);
    if (!all.includes(staged.outfit) && near && near.toLowerCase() === staged.outfit.toLowerCase()) staged.outfit = near;
    else if (!all.includes(staged.outfit)) ctx.change(`Bộ đồ mới ${staged.outfit}${ctx.doc.wearing === undefined && !all.length ? ' (đang mặc)' : ''}`);
  }
  for (const [k, v] of Object.entries(staged)) {
    if (((k === 'clip' || k === 'layer' || k === 'outfit') && !v) || (['skin', 'skin_weights'].includes(k) && !v.length) || (k === 'coat' && v === 'none')) { delete node.props[k]; delete staged[k]; }
  }
  Object.assign(node.props, staged);
  return written;
}

/**
 * Add a node. Inside a bone, a drawing goes before the bone's child bones, so it draws under them: a skeleton is
 * built first, and a limb still overlaps the way it hangs (forearm over upper arm, shin over thigh).
 */
function insertNode(doc, node) {
  const parent = node.parent ? nodeOf(doc, node.parent) : null;
  if (parent?.type === 'bone' && node.type !== 'bone') {
    const i = doc.nodes.findIndex((n) => n.parent === parent.name && n.type === 'bone');
    if (i >= 0) { doc.nodes.splice(i, 0, node); return; }
  }
  doc.nodes.push(node);
}

const HANDLERS = {
  board(ctx, st) {
    const p = paramMap(st), b = { ...ctx.doc.board };
    for (const [k, v] of p) {
      if (k === 'name') b.name = String(v).slice(0, 60) || 'Untitled';
      else if (k === 'size') {
        const [w, h] = String(v).split('/').map(Number);
        if (![w, h].every((n) => Number.isFinite(n) && n >= LIMITS.board.min && n <= LIMITS.board.max)) return ctx.issue('out_of_range', `size is W/H in pixels, ${LIMITS.board.min} to ${LIMITS.board.max}`, { value: v });
        b.w = w; b.h = h;
      } else if (k === 'bg') {
        try { b.bg = parsePaint(v); } catch (e) { return ctx.issue('invalid_param', `bg: ${e.message}`, { value: v }); }
      } else return ctx.issue('invalid_param', `board takes name, size, bg`, { value: k });
    }
    ctx.doc.board = b;
    ctx.change(`Khung hình ${b.name}: ${b.w}×${b.h}`);
  },

  // Skeleton first: a template's bones in their rest pose, their draw layers, and (body=1) a simple shape on each.
  skeleton(ctx, st) {
    const kind = String(st.target ?? '').toLowerCase();
    if (!SKELETONS[kind]) {
      const near = nearest(kind, SKELETON_NAMES);
      return ctx.issue('unknown_code', `unknown skeleton "${st.target ?? ''}"${near ? `; did you mean ${near}?` : '.'} Skeletons: ${SKELETON_NAMES.join(', ')}`, { value: st.target, fix: near ? (f) => { f.target = near; } : undefined });
    }
    const p = paramMap(st), doc = ctx.doc;
    const known = ['name', 'at', 'height', 'build', 'facing', 'segments', 'prefix', 'body'];
    for (const k of p.keys()) if (!known.includes(k)) {
      const near = nearest(k, known);
      return ctx.issue('invalid_param', `skeleton takes ${known.join(', ')}${near ? `; did you mean ${near}?` : ''}`, { value: k, fix: near ? (f) => { const x = f.params.find((y) => y[0] === k); if (x) x[0] = near; } : undefined });
    }
    const prefix = p.get('prefix') ?? '';
    if (prefix && !/^[A-Za-z][A-Za-z0-9_]{0,11}$/.test(prefix)) return ctx.issue('invalid_param', 'prefix: a letter, then letters, digits or _ (12 at most)', { value: prefix });
    const build = (p.get('build') ?? 'mascot').toLowerCase();
    if (!['mascot', 'kid', 'adult'].includes(build)) return ctx.issue('invalid_param', 'build is mascot, kid or adult', { value: build });
    let facing = (p.get('facing') ?? (kind === 'human' ? 'front' : 'right')).toLowerCase();
    if (!['front', 'right', 'left'].includes(facing)) return ctx.issue('invalid_param', 'facing is front, right or left', { value: facing });
    if (kind !== 'human' && facing === 'front') facing = 'right';
    const segments = p.has('segments') ? Number(p.get('segments')) : 8;
    if (!(segments >= 3 && segments <= 24)) return ctx.issue('out_of_range', 'segments is 3 to 24', { value: p.get('segments') });
    const b = doc.board;
    const height = p.has('height') ? Number(p.get('height')) : Math.round(kind === 'snake' ? b.w * 0.4 : b.h * 0.8);
    if (!(height >= 20 && height <= 4000)) return ctx.issue('out_of_range', 'height is 20 to 4000 px', { value: p.get('height') });
    let at = [b.w / 2, b.h - Math.max(10, b.h * 0.05)];
    if (p.has('at')) {
      at = String(p.get('at')).split('/').map(Number);
      if (at.length !== 2 || !at.every(Number.isFinite)) return ctx.issue('invalid_param', 'at is X/Y in board pixels (where the feet stand)', { value: p.get('at') });
    }
    const root = p.get('name') ?? prefix + 'Char';
    const t = template(kind, { build, facing, segments, prefix });
    const nodes = skeletonNodes(t, { root, at, height });
    if (doc.nodes.length + nodes.length * 2 > LIMITS.nodes) return ctx.issue('out_of_range', `at most ${LIMITS.nodes} parts`);
    const used = allNames(doc);
    const taken = nodes.map((n) => n.name).filter((n) => used.includes(n));
    if (taken.length) {
      const free = ['B', 'C', 'D', 'E', 'F'].find((x) => !nodes.some((n) => used.includes(x + n.name.slice(prefix.length))));
      return ctx.issue('conflict', `the project already has ${taken.slice(0, 6).join(', ')}; give this skeleton a prefix`, { value: taken[0], fix: free ? (f) => { const x = f.params.find((y) => y[0] === 'prefix'); if (x) x[1] = free; else f.params.push(['prefix', free]); const nm = f.params.find((y) => y[0] === 'name'); if (nm) nm[1] = free + nm[1]; } : undefined });
    }
    if (!ctx.newName(root)) return null;
    const added = [];
    for (const name of t.layers) if (!layerOf(doc, name)) {
      if (doc.layers.length >= LIMITS.drawLayers) return ctx.issue('out_of_range', `at most ${LIMITS.drawLayers} draw layers`);
      doc.layers.push({ name });
      added.push(name);
    }
    doc.nodes.push(...nodes);
    let parts = 0;
    if (p.get('body') === '1' || p.get('body') === 'true') {
      for (const tb of t.bones) {
        if (!tb.part) continue;
        const bone = nodeOf(doc, tb.name);
        const { type, props } = partProps(bone, { shape: tb.part.shape, thick: tb.part.thick * height, over: tb.part.over !== undefined ? tb.part.over * height : undefined });
        doc.nodes.push({ name: uniqueName(doc, tb.name + 'Part'), type, parent: tb.name, props: { ...props, fill: mannequinColor(tb.part.color), stroke: '1f2430', stroke_width: Math.max(2, Math.round(height / 140)), coat: 'base' } });
        parts++;
      }
    }
    ctx.change(`Bộ xương ${SKELETONS[kind].vi}: ${nodes.length - 1} xương${added.length ? `, ${added.length} lớp vẽ (${added.join(', ')})` : ''}${parts ? `, thân trần ${parts} hình (coat=base)` : ''}`);
  },

  // Draw a part onto a bone: the shape runs along the bone, so it moves and turns with it.
  part(ctx, st) {
    const boneName = ctx.node(st.target);
    if (!boneName) return null;
    const bone = nodeOf(ctx.doc, boneName);
    if (bone.type !== 'bone') return ctx.issue('invalid_param', `part goes on a bone; ${boneName} is a ${bone.type} (use add:...,parent=${boneName} for other parents)`);
    if (ctx.doc.nodes.length >= LIMITS.nodes) return ctx.issue('out_of_range', `at most ${LIMITS.nodes} parts`);
    const p = paramMap(st);
    const shape = (p.get('shape') ?? 'capsule').toLowerCase();
    if (!PART_SHAPES.includes(shape)) {
      const near = nearest(shape, PART_SHAPES);
      return ctx.issue('invalid_param', `shape is ${PART_SHAPES.join(', ')}`, { value: shape, fix: near ? (f) => { const x = f.params.find((y) => y[0] === 'shape'); if (x) x[1] = near; } : undefined });
    }
    const num = (k) => (p.has(k) ? Number(p.get(k)) : undefined);
    const thick = num('thick'), over = num('over');
    if (thick !== undefined && !(thick > 0 && thick <= 5000)) return ctx.issue('out_of_range', 'thick is px across the bone, more than 0', { value: p.get('thick') });
    if (over !== undefined && !(Math.abs(over) <= 5000)) return ctx.issue('out_of_range', 'over is px past each joint', { value: p.get('over') });
    if (shape === 'path' && !p.has('pts')) return ctx.issue('missing_param', 'a path part needs pts=x/y|x/y|... measured from the joint, x along the bone');
    let name = p.get('name');
    if (name === undefined) name = uniqueName(ctx.doc, boneName + 'Part');
    else if (!ctx.newName(name)) return null;
    const { type, props } = partProps(bone, { shape, thick, over });
    const node = { name, type, parent: boneName, props: { ...(ADD_DEFAULTS[type] ?? {}), ...props } };
    if (!writeProps(ctx, node, st.params, ['name', 'shape', 'thick', 'over'])) return null;
    insertNode(ctx.doc, node);
    ctx.change(`Vẽ ${name} lên xương ${boneName}${node.props.layer ? `, lớp ${node.props.layer}` : ''}`);
  },

  // Which outfit is on: the parts of the other outfits are hidden. none takes every outfit off.
  wear(ctx, st) {
    const all = outfitsOf(ctx.doc);
    const name = st.target;
    if (name === 'none' || name === '') { ctx.doc.wearing = ''; return ctx.change('Cởi hết đồ: chỉ còn thân và da'); }
    if (!all.length) return ctx.issue('missing_param', 'there is no outfit yet: give parts outfit=NAME (with coat=clothes) first');
    const picked = ctx.pick('outfit', name, all, (n) => (f) => { f.target = n; });
    if (!picked) return null;
    ctx.doc.wearing = picked;
    ctx.change(`Mặc bộ ${picked}`);
  },

  // Draw layers: back to front, apart from the bones. Parts take their own layer or their nearest parent's.
  layer(ctx, st) {
    const name = st.target;
    if (!name) return ctx.issue('missing_param', 'layer needs a name: layer:Body');
    if (!NAME_RE.test(name)) return ctx.issue('invalid_param', `layer "${name}" must start with a letter and use only A-Z, a-z, 0-9, _`, { value: name });
    const p = paramMap(st), doc = ctx.doc;
    const known = ['above', 'below', 'to', 'visible', 'opacity', 'rename'];
    for (const k of p.keys()) if (!known.includes(k)) return ctx.issue('invalid_param', `layer takes ${known.join(', ')}`, { value: k });
    let L = layerOf(doc, name);
    const created = !L;
    if (created) {
      if (doc.layers.length >= LIMITS.drawLayers) return ctx.issue('out_of_range', `at most ${LIMITS.drawLayers} draw layers`);
      L = { name };
      doc.layers.push(L);
    }
    const others = () => doc.layers.filter((x) => x !== L).map((x) => x.name);
    for (const k of ['above', 'below']) if (p.has(k)) {
      const ref = ctx.pick('layer', p.get(k), others(), (n) => (f) => { const x = f.params.find((y) => y[0] === k); if (x) x[1] = n; });
      if (!ref) return null;
      doc.layers.splice(doc.layers.indexOf(L), 1);
      const i = doc.layers.findIndex((x) => x.name === ref);
      doc.layers.splice(k === 'above' ? i + 1 : i, 0, L);
    }
    if (p.has('to')) {
      const to = p.get('to');
      if (!['front', 'back'].includes(to)) return ctx.issue('invalid_param', 'to is front or back', { value: to });
      doc.layers.splice(doc.layers.indexOf(L), 1);
      if (to === 'front') doc.layers.push(L); else doc.layers.unshift(L);
    }
    if (p.has('visible')) {
      const v = p.get('visible');
      if (!['0', '1', 'true', 'false'].includes(v)) return ctx.issue('invalid_param', 'visible is 0 or 1', { value: v });
      if (v === '0' || v === 'false') L.visible = false; else delete L.visible;
    }
    if (p.has('opacity')) {
      const o = Number(p.get('opacity'));
      if (!(o >= 0 && o <= 1)) return ctx.issue('out_of_range', 'opacity is 0 to 1', { value: p.get('opacity') });
      if (o < 1) L.opacity = o; else delete L.opacity;
    }
    if (p.has('rename')) {
      const to = p.get('rename');
      if (!NAME_RE.test(to)) return ctx.issue('invalid_param', `layer "${to}" must start with a letter and use only A-Z, a-z, 0-9, _`, { value: to });
      if (layerOf(doc, to)) return ctx.issue('conflict', `there is already a layer ${to}`, { value: to });
      for (const n of doc.nodes) if (n.props.layer === name) n.props.layer = to;
      L.name = to;
    }
    const order = doc.layers.map((x) => x.name).join(' < ');
    ctx.change(`${created ? 'Thêm' : 'Sửa'} lớp ${L.name} (từ sau ra trước: ${order})`);
  },

  add(ctx, st) {
    let type = String(st.target ?? '').toLowerCase();
    if (!TYPES[type]) {
      const near = nearest(type, TYPE_NAMES);
      return ctx.issue('unknown_code', `unknown type "${st.target ?? ''}"${near ? `; did you mean ${near}?` : '.'} Types: ${TYPE_NAMES.join(', ')}`, { value: st.target, fix: near ? (f) => { f.target = near; } : undefined });
    }
    if (ctx.doc.nodes.length >= LIMITS.nodes) return ctx.issue('out_of_range', `at most ${LIMITS.nodes} parts`);
    const p = paramMap(st);
    let name = p.get('name');
    if (name === undefined) name = uniqueName(ctx.doc, cap(type));
    else if (!ctx.newName(name)) return null;
    let parent = null;
    if (p.has('parent') && p.get('parent') !== 'board') {
      parent = ctx.node(p.get('parent'), (n) => (f) => { f.params.find((x) => x[0] === 'parent')[1] = n; });
      if (!parent) return null;
    }
    const node = { name, type, parent, props: { ...(ADD_DEFAULTS[type] ?? {}) } };
    if (type === 'path' && (p.get('closed') === '0' || p.get('closed') === 'false')) { node.props.fill = 'none'; node.props.stroke = '1f2430'; }
    if (type === 'path' && !p.has('pts')) return ctx.issue('missing_param', 'a path needs pts=x/y|x/y|...');
    if (!writeProps(ctx, node, st.params, ['name', 'parent'])) return null;
    insertNode(ctx.doc, node);
    ctx.change(`Thêm ${TYPES[type].vi} ${name}${parent ? ` trong ${parent}` : ''}`);
  },

  set(ctx, st) {
    const name = ctx.node(st.target);
    if (!name) return null;
    const node = nodeOf(ctx.doc, name);
    if (!st.params.length) return ctx.issue('missing_param', 'nothing to set: add prop=value');
    const w = writeProps(ctx, node, st.params);
    if (!w) return null;
    ctx.change(`Sửa ${name}: ${w.join(', ')}`);
  },

  delete(ctx, st) {
    const p = paramMap(st);
    const kind = (p.get('kind') ?? 'node').toLowerCase();
    if (!DELETE_KINDS.includes(kind)) return ctx.issue('invalid_param', `kind is one of ${DELETE_KINDS.join(', ')}`, { value: kind });
    const doc = ctx.doc;
    if (kind === 'node') {
      const name = ctx.node(st.target);
      if (!name) return null;
      const gone = new Set([name, ...descendants(doc, name)]);
      doc.nodes = doc.nodes.filter((n) => !gone.has(n.name));
      for (const a of doc.anims) a.tracks = a.tracks.filter((t) => !gone.has(t.node));
      for (const m of doc.machines) {
        m.ons = m.ons.filter((o) => !gone.has(o.node));
        m.binds = m.binds.filter((b) => !gone.has(b.node));
      }
      doc.constraints = doc.constraints.filter((c) => !gone.has(c.node) && !gone.has(c.target));
      for (const n of doc.nodes) {
        if (gone.has(n.props.clip)) delete n.props.clip;
        if (n.props.skin?.some(b => gone.has(b))) {
          const kept = n.props.skin.flatMap((b, i) => gone.has(b) ? [] : [i]);
          const weights = n.props.skin_weights?.map(([i, row]) => [i, kept.map(j => row[j])]).filter(([, row]) => row.some(w => w > 0));
          if (weights?.length) n.props.skin_weights = weights;
          else delete n.props.skin_weights;
          if (kept.length) n.props.skin = kept.map(i => n.props.skin[i]);
          else delete n.props.skin;
        }
      }
      return ctx.change(`Xóa ${name}${gone.size > 1 ? ` và ${gone.size - 1} phần bên trong` : ''}`);
    }
    if (kind === 'anim') {
      const name = ctx.anim(st.target);
      if (!name) return null;
      doc.anims = doc.anims.filter((a) => a.name !== name);
      for (const m of doc.machines) for (const s of m.states) {
        if (s.anim === name) s.anim = null;
        if (s.blend) s.blend.points = s.blend.points.filter((x) => x.anim !== name);
      }
      return ctx.change(`Xóa hoạt ảnh ${name}`);
    }
    if (kind === 'layer') {
      const name = ctx.pick('layer', st.target, doc.layers.map((l) => l.name), (n) => (f) => { f.target = n; });
      if (!name) return null;
      doc.layers = doc.layers.filter((l) => l.name !== name);
      let moved = 0;
      for (const n of doc.nodes) if (n.props.layer === name) { delete n.props.layer; moved++; }
      return ctx.change(`Xóa lớp ${name}${moved ? `; ${moved} phần không còn lớp riêng` : ''}`);
    }
    if (kind === 'constraint') {
      const name = ctx.node(st.target);
      if (!name) return null;
      const type = p.get('type');
      const before = doc.constraints.length;
      doc.constraints = doc.constraints.filter((c) => !(c.node === name && (!type || c.type === type)));
      if (doc.constraints.length === before) return ctx.issue('unknown_code', `${name} has no ${type ?? ''} constraint`.replace('  ', ' '), { value: st.target });
      return ctx.change(`Bỏ ràng buộc ${type ?? ''} của ${name}`);
    }
    if (kind === 'event') {
      const name = ctx.anim(st.target);
      if (!name) return null;
      const a = animOf(doc, name);
      const before = a.events.length;
      a.events = a.events.filter((ev) => p.has('name') && ev.name !== p.get('name'));
      if (a.events.length === before) return ctx.issue('unknown_code', `${name} has no event${p.has('name') ? ` ${p.get('name')}` : 's'}`, { value: st.target });
      return ctx.change(`Bỏ sự kiện của ${name}`);
    }
    if (kind === 'machine') {
      const name = ctx.machine(st.target);
      if (!name) return null;
      doc.machines = doc.machines.filter((m) => m.name !== name);
      return ctx.change(`Xóa state machine ${name}`);
    }
    const mName = ctx.machine(p.get('machine'), (n) => (f) => { const x = f.params.find((y) => y[0] === 'machine'); if (x) x[1] = n; });
    if (!mName) return null;
    const m = machineOf(doc, mName);
    const t = String(st.target ?? '');
    const before = { state: m.states.length, input: m.inputs.length, go: m.gos.length, on: m.ons.length, bind: m.binds.length };
    if (kind === 'state') { m.states = m.states.filter((s) => s.name !== t); m.gos = m.gos.filter((g) => g.from !== t && g.to !== t); }
    if (kind === 'input') m.inputs = m.inputs.filter((x) => x.name !== t);
    if (kind === 'go') { const [a, b] = t.split('>'); m.gos = m.gos.filter((g) => !(g.from === a && g.to === b)); }
    if (kind === 'on') { const [n, ev] = t.split('.'); m.ons = m.ons.filter((o) => !(o.node === n && o.event === ev)); }
    if (kind === 'bind') { const [n, pr] = t.split('.'); m.binds = m.binds.filter((b) => !(b.node === n && b.prop === pr)); }
    const key = kind === 'state' ? 'states' : kind === 'input' ? 'inputs' : kind + 's';
    if (m[key].length === before[kind]) return ctx.issue('unknown_code', `no ${kind} "${t}" in ${mName}`, { value: t });
    ctx.change(`Xóa ${kind} ${t} của ${mName}`);
  },

  rename(ctx, st) {
    const p = paramMap(st);
    const to = p.get('to');
    const doc = ctx.doc;
    const isNode = doc.nodes.some((n) => n.name === st.target);
    const isAnim = doc.anims.some((a) => a.name === st.target);
    if (!isNode && !isAnim) {
      const name = ctx.pick('node or animation', st.target, [...doc.nodes.map((n) => n.name), ...doc.anims.map((a) => a.name)], (n) => (f) => { f.target = n; });
      if (!name) return null;
      return HANDLERS.rename(ctx, { ...st, target: name });
    }
    if (!ctx.newName(to, 'to')) return null;
    if (isNode) {
      for (const n of doc.nodes) { if (n.name === st.target) n.name = to; if (n.parent === st.target) n.parent = to; }
      for (const a of doc.anims) for (const t of a.tracks) if (t.node === st.target) t.node = to;
      for (const m of doc.machines) { for (const o of m.ons) if (o.node === st.target) o.node = to; for (const b of m.binds) if (b.node === st.target) b.node = to; }
      for (const c of doc.constraints) { if (c.node === st.target) c.node = to; if (c.target === st.target) c.target = to; }
      for (const n of doc.nodes) { if (n.props.clip === st.target) n.props.clip = to; if (n.props.skin) n.props.skin = n.props.skin.map((b) => (b === st.target ? to : b)); }
    } else {
      for (const a of doc.anims) if (a.name === st.target) a.name = to;
      for (const m of doc.machines) for (const s of m.states) { if (s.anim === st.target) s.anim = to; if (s.blend) for (const x of s.blend.points) if (x.anim === st.target) x.anim = to; }
    }
    ctx.change(`Đổi tên ${st.target} thành ${to}`);
  },

  copy(ctx, st) {
    const src = ctx.node(st.target);
    if (!src) return null;
    const p = paramMap(st);
    const doc = ctx.doc;
    const rootName = p.get('name') ?? uniqueName(doc, src);
    if (p.has('name') && !ctx.newName(rootName)) return null;
    const mirror = (p.get('mirror') ?? '').toLowerCase();
    if (mirror && mirror !== 'x' && mirror !== 'y') return ctx.issue('invalid_param', 'mirror is x (left-right) or y (up-down)', { value: mirror });
    const names = [src, ...descendants(doc, src)];
    if (doc.nodes.length + names.length > LIMITS.nodes) return ctx.issue('out_of_range', `at most ${LIMITS.nodes} parts`);
    const map = new Map();
    for (const n of names) {
      if (n === src) { map.set(n, rootName); continue; }
      let nn = n.includes(src) ? n.replaceAll(src, rootName) : `${n}_${rootName}`;
      if (!NAME_RE.test(nn)) nn = `Part_${rootName}`.slice(0, 40);
      map.set(n, uniqueName({ ...doc, nodes: [...doc.nodes, ...[...map.values()].map((v) => ({ name: v }))] }, nn));
    }
    const srcNode = nodeOf(doc, src);
    const axis = mirror === 'x' ? (srcNode.parent ? 0 : doc.board.w / 2) : mirror === 'y' ? (srcNode.parent ? 0 : doc.board.h / 2) : 0;
    const flip = (nodeName, prop, v) => {
      if (!mirror) return v;
      const ax = mirror === 'x';
      const isRoot = nodeName === src;
      if (prop === (ax ? 'x' : 'y')) return round4((isRoot ? 2 * axis : 0) - v);
      if (prop === (ax ? 'offset_x' : 'offset_y')) return round4(-v);
      if (prop === 'rotation') return round4(-v);
      if (prop === 'pts') return v.map(([x, y]) => (ax ? [round4(-x), y] : [x, round4(-y)]));
      return v;
    };
    const added = [];
    for (const n of names) {
      const o = nodeOf(doc, n);
      const c = clone(o);
      c.name = map.get(n);
      c.parent = n === src ? o.parent : map.get(o.parent);
      for (const k of Object.keys(c.props)) c.props[k] = flip(n, k, c.props[k]);
      if (c.props.clip && map.has(c.props.clip)) c.props.clip = map.get(c.props.clip);
      if (c.props.skin) c.props.skin = c.props.skin.map((b) => map.get(b) ?? b);
      if (mirror && n === src && c.props.x === undefined && mirror === 'x') c.props.x = flip(n, 'x', 0);
      if (mirror && n === src && c.props.y === undefined && mirror === 'y') c.props.y = flip(n, 'y', 0);
      added.push(c);
    }
    for (const c of doc.constraints.filter((x) => map.has(x.node))) {
      doc.constraints.push({ ...clone(c), node: map.get(c.node), target: map.get(c.target) ?? c.target, ...(mirror && c.type === 'ik' ? { bend: -c.bend } : {}) });
    }
    // The copy goes right after the last part of the original, so it draws at the same depth.
    const lastIdx = Math.max(...names.map((n) => doc.nodes.findIndex((x) => x.name === n)));
    doc.nodes.splice(lastIdx + 1, 0, ...added);
    if (p.get('tracks') !== '0') {
      for (const a of doc.anims) {
        const extra = a.tracks.filter((t) => map.has(t.node)).map((t) => ({ ...clone(t), node: map.get(t.node), keys: t.keys.map((k) => ({ ...k, v: flip(t.node, t.prop, clone(k.v)) })) }));
        a.tracks.push(...extra);
      }
    }
    ctx.change(`Nhân bản ${src} thành ${rootName}${mirror ? ` (lật ${mirror === 'x' ? 'trái phải' : 'trên dưới'})` : ''}`);
  },

  order(ctx, st) {
    const name = ctx.node(st.target);
    if (!name) return null;
    const p = paramMap(st);
    const doc = ctx.doc;
    const node = nodeOf(doc, name);
    const sib = doc.nodes.filter((n) => n.parent === node.parent);
    const idx = sib.indexOf(node);
    let target;
    const to = (p.get('to') ?? '').toLowerCase();
    if (p.has('above') || p.has('below')) {
      const key = p.has('above') ? 'above' : 'below';
      const other = ctx.node(p.get(key), (n) => (f) => { f.params.find((x) => x[0] === key)[1] = n; });
      if (!other) return null;
      const o = nodeOf(doc, other);
      if (o.parent !== node.parent) return ctx.issue('invalid_param', `${other} is not in the same parent as ${name}`);
      doc.nodes.splice(doc.nodes.indexOf(node), 1);
      const oi = doc.nodes.indexOf(o);
      doc.nodes.splice(key === 'above' ? oi + 1 : oi, 0, node);
      return ctx.change(`Đặt ${name} ${key === 'above' ? 'trên' : 'dưới'} ${other}`);
    }
    if (to === 'front') target = sib.length - 1;
    else if (to === 'back') target = 0;
    else if (to === 'up') target = Math.min(sib.length - 1, idx + 1);
    else if (to === 'down') target = Math.max(0, idx - 1);
    else return ctx.issue('invalid_param', 'order takes to=front|back|up|down, above=NAME or below=NAME', { value: to });
    if (target === idx) return ctx.change(`${name} đã ở đúng lớp`);
    const ref = sib[target];
    doc.nodes.splice(doc.nodes.indexOf(node), 1);
    const ri = doc.nodes.indexOf(ref);
    doc.nodes.splice(target > idx ? ri + 1 : ri, 0, node);
    ctx.change(`Đưa ${name} ${{ front: 'lên trên cùng', back: 'xuống dưới cùng', up: 'lên một lớp', down: 'xuống một lớp' }[to]}`);
  },

  parent(ctx, st) {
    const name = ctx.node(st.target);
    if (!name) return null;
    const to = paramMap(st).get('to');
    if (to === undefined) return ctx.issue('missing_param', 'parent takes to=NAME or to=board');
    let parent = null;
    if (to !== 'board') {
      parent = ctx.node(to, (n) => (f) => { f.params.find((x) => x[0] === 'to')[1] = n; });
      if (!parent) return null;
      if (parent === name || descendants(ctx.doc, name).includes(parent)) return ctx.issue('invalid_param', `${parent} is inside ${name}`);
    }
    nodeOf(ctx.doc, name).parent = parent;
    const weighted = ctx.doc.nodes.filter(n => n.props.skin_weights?.length);
    if (weighted.length) {
      const nodes = new Map(ctx.doc.nodes.map(n => [n.name, n]));
      const inside = (part, root) => {
        for (let p = nodes.get(part)?.parent; p; p = nodes.get(p)?.parent) if (p === root) return true;
        return false;
      };
      for (const shape of weighted) {
        if (shape.props.skin.some(b => inside(shape.name, b) || inside(b, shape.name))) {
          return ctx.issue('invalid_param', `weighted shape ${shape.name} must sit beside its bones, outside their hierarchy`);
        }
      }
    }
    ctx.change(`Đưa ${name} vào ${parent ?? 'khung hình'}`);
  },

  anim(ctx, st) {
    const p = paramMap(st);
    let a = animOf(ctx.doc, st.target);
    if (!a) {
      if (!ctx.newName(st.target)) return null;
      if (ctx.doc.anims.length >= LIMITS.anims) return ctx.issue('out_of_range', `at most ${LIMITS.anims} animations`);
      a = { name: st.target, dur: 1, loop: 'loop', tracks: [], events: [] };
      ctx.doc.anims.push(a);
    }
    if (p.has('dur')) {
      const d = Number(p.get('dur'));
      if (!(d >= 0.05 && d <= LIMITS.dur)) return ctx.issue('out_of_range', `dur is seconds, 0.05 to ${LIMITS.dur}`, { value: p.get('dur') });
      a.dur = d;
    }
    if (p.has('loop')) {
      const l = p.get('loop').toLowerCase();
      if (!LOOPS[l]) return ctx.issue('invalid_param', `loop is ${Object.keys(LOOPS).join(', ')}`, { value: l, fix: (f) => { f.params.find((x) => x[0] === 'loop')[1] = 'loop'; } });
      a.loop = l;
    }
    for (const k of p.keys()) if (!['dur', 'loop'].includes(k)) return ctx.issue('invalid_param', `anim takes dur and loop; keys go in key:${a.name},Node.prop,0=value`, { value: k });
    ctx.change(`Hoạt ảnh ${a.name}: ${fmt(a.dur)} giây, ${{ loop: 'lặp lại', once: 'chạy một lần', pingpong: 'tới rồi lui' }[a.loop]}`);
  },

  key(ctx, st) {
    const doc = ctx.doc;
    let a = animOf(doc, st.target);
    if (!a) {
      const near = nearest(st.target ?? '', doc.anims.map((x) => x.name));
      if (near) return ctx.issue('unknown_code', `unknown animation "${st.target}"; did you mean ${near}?`, { value: st.target, fix: (f) => { f.target = near; } });
      if (!ctx.newName(st.target)) return null;
      a = { name: st.target, dur: 0, loop: 'loop', tracks: [], events: [] };
      doc.anims.push(a);
      ctx.note(`made animation ${st.target} (loop); set its length with anim:${st.target},dur=SECONDS`);
    }
    const path = st.args[0] ?? '';
    const dot = path.lastIndexOf('.');
    if (dot < 1) return ctx.issue('missing_param', 'which property? write key:ANIM,Node.prop,0=value,1=value');
    const nodeName = ctx.node(path.slice(0, dot), (n) => (f) => { f.args[0] = `${n}${path.slice(dot)}`; });
    if (!nodeName) return null;
    const node = nodeOf(doc, nodeName);
    const prop = path.slice(dot + 1).toLowerCase();
    const props = expandProp(prop);
    const allowed = TYPE_PROPS[node.type];
    if (props.some((x) => !PROPS[x] || !allowed.includes(x))) {
      const near = nearest(prop, [...allowed, ...Object.keys(SHORT)]);
      return ctx.issue('invalid_param', `${node.type} ${nodeName} has no property "${prop}"${near ? `; did you mean ${near}?` : ''}`, { value: prop, fix: near ? (f) => { f.args[0] = `${nodeName}.${near}`; } : undefined });
    }
    if (prop === 'skin_weights') return ctx.issue('invalid_param', 'skin_weights is rig data; change it with set');
    let ease = DEFAULT_EASE;
    const keys = [];
    for (const [k, raw] of st.params) {
      if (k === 'ease') { try { ease = parseEase(raw); } catch (e) { return ctx.issue('invalid_param', e.message, { value: raw, fix: (f) => { f.params.find((x) => x[0] === 'ease')[1] = DEFAULT_EASE; } }); } continue; }
      const t = Number(k.replace('%', ''));
      if (!Number.isFinite(t) || t < 0 || t > LIMITS.dur) return ctx.issue('invalid_param', `"${k}" is not a time: keys are SECONDS=value, like 0=1,0.5=0.2`, { value: k });
      const [vRaw, eRaw] = splitTop(raw, ['~']);
      let e = null;
      if (eRaw !== undefined) { try { e = parseEase(eRaw); } catch (err) { return ctx.issue('invalid_param', err.message, { value: eRaw }); } }
      let vals;
      try {
        let parts = props.length > 1 ? vRaw.split('/') : [vRaw];
        if (prop === 'scale' && parts.length === 1) parts = [vRaw, vRaw];
        if (parts.length !== props.length) throw new Error(`${prop} takes ${props.length} values joined by /`);
        vals = props.map((pp, i) => parseValue(pp, parts[i]));
        if (prop === 'pts' && node.props.skin_weights?.length && vals[0].length !== node.props.pts.length) {
          throw new Error('a weighted path must keep the same point count in every pts key');
        }
      } catch (err) { return ctx.issue(err instanceof RangeError ? 'out_of_range' : 'invalid_param', `${prop} at ${k}s: ${err.message}`, { value: raw }); }
      keys.push({ t, vals, e });
    }
    if (!keys.length) return ctx.issue('missing_param', 'no keys: write TIME=VALUE, like 0=1,0.5=0.2,1=1');
    if (keys.length > LIMITS.keys) return ctx.issue('out_of_range', `at most ${LIMITS.keys} keys per property`);
    props.forEach((pp, i) => {
      let track = a.tracks.find((t) => t.node === nodeName && t.prop === pp);
      if (!track) {
        if (a.tracks.length >= LIMITS.tracks) return;
        track = { node: nodeName, prop: pp, keys: [] };
        a.tracks.push(track);
      }
      for (const k of keys) {
        track.keys = track.keys.filter((x) => Math.abs(x.t - k.t) > 1e-6);
        track.keys.push({ t: k.t, v: k.vals[i], e: k.e ?? ease });
      }
      track.keys.sort((x, y) => x.t - y.t);
    });
    const maxT = Math.max(...keys.map((k) => k.t));
    if (maxT > a.dur) { if (a.dur > 0) ctx.note(`${a.name} now lasts ${fmt(maxT)}s to reach the last key`); a.dur = Math.max(0.05, maxT); }
    ctx.change(`Khóa hình ${a.name} · ${nodeName}.${prop}: ${keys.length} khóa`);
  },

  unkey(ctx, st) {
    const name = ctx.anim(st.target);
    if (!name) return null;
    const a = animOf(ctx.doc, name);
    const path = st.args[0] ?? '';
    const dot = path.lastIndexOf('.');
    const nodeName = path.slice(0, dot), props = expandProp(path.slice(dot + 1).toLowerCase());
    const at = paramMap(st).get('at');
    const before = JSON.stringify(a.tracks);
    if (at === undefined) a.tracks = a.tracks.filter((t) => !(t.node === nodeName && props.includes(t.prop)));
    else {
      for (const t of a.tracks) if (t.node === nodeName && props.includes(t.prop)) t.keys = t.keys.filter((k) => Math.abs(k.t - Number(at)) > 1e-6);
      a.tracks = a.tracks.filter((t) => t.keys.length);
    }
    if (JSON.stringify(a.tracks) === before) return ctx.issue('unknown_code', `${name} has no keys on ${path}${at !== undefined ? ` at ${at}s` : ''}`, { value: path });
    ctx.change(`Bỏ khóa ${name} · ${path}${at !== undefined ? ` tại ${at}s` : ''}`);
  },

  preset(ctx, st) {
    const kind = String(st.target ?? '').toLowerCase();
    if (!PRESETS[kind]) {
      const near = nearest(kind, Object.keys(PRESETS));
      return ctx.issue('unknown_code', `unknown preset "${st.target ?? ''}"${near ? `; did you mean ${near}?` : '.'} Presets: ${Object.keys(PRESETS).join(', ')}`, { value: st.target, fix: near ? (f) => { f.target = near; } : undefined });
    }
    const p = paramMap(st);
    const nodeName = ctx.node(p.get('node'), (n) => (f) => { const x = f.params.find((y) => y[0] === 'node'); if (x) x[1] = n; });
    if (!nodeName) return null;
    const node = nodeOf(ctx.doc, nodeName);
    const animName = p.get('anim') ?? cap(kind);
    let a = animOf(ctx.doc, animName);
    const loops = { wave: 'once', shake: 'once', jump: 'once', pop: 'once', fade: 'once', draw: 'once' };
    const num = (k) => {
      const v = p.has(k) ? Number(p.get(k)) : PRESETS[kind].params[k];
      return Number.isFinite(v) ? v : PRESETS[kind].params[k];
    };
    if (!a) {
      if (!ctx.newName(animName, 'anim')) return null;
      a = { name: animName, dur: kind === 'blink' ? num('every') : num('dur') ?? 1, loop: loops[kind] ?? 'loop', tracks: [], events: [] };
      ctx.doc.anims.push(a);
    }
    const d = p.has('dur') ? num('dur') : kind === 'blink' ? (p.has('every') ? num('every') : a.dur) : a.dur;
    if (!(d >= 0.05 && d <= LIMITS.dur)) return ctx.issue('out_of_range', `dur is seconds, 0.05 to ${LIMITS.dur}`);
    a.dur = Math.max(a.dur, d);
    const has = (prop) => TYPE_PROPS[node.type].includes(prop);
    const v0 = (prop) => propValue(node, prop);
    const A = num('amount');
    const tracks = {};
    const K = (prop, pairs, ease = DEFAULT_EASE) => { tracks[prop] = pairs.map(([t, v, e]) => ({ t: round4(t), v: round4(v), e: e ?? ease })); };
    const sy = v0('scale_y'), sx = v0('scale_x'), y0 = v0('y'), x0 = v0('x'), r0 = v0('rotation');
    switch (kind) {
      case 'blink': K('scale_y', [[0, sy], [Math.max(0, d - 0.18), sy], [Math.max(0, d - 0.09), sy * 0.1, 'linear'], [d, sy]]); break;
      case 'breathe': K('scale_y', [[0, sy], [d / 2, sy * (1 + A)], [d, sy]]); K('scale_x', [[0, sx], [d / 2, sx * (1 - A / 2)], [d, sx]]); break;
      case 'bob': K('y', [[0, y0], [d / 2, y0 - A], [d, y0]]); break;
      case 'sway': K('rotation', [[0, r0], [d / 4, r0 + A], [(3 * d) / 4, r0 - A], [d, r0]]); break;
      case 'talk': K('scale_y', [[0, sy * (1 - A)], [d / 2, sy], [d, sy * (1 - A)]]); break;
      case 'wave': {
        const raise = p.has('raise') ? Number(p.get('raise')) : -130;
        K('rotation', [[0, r0], [d * 0.22, r0 + raise], [d * 0.4, r0 + raise + A * 0.6], [d * 0.58, r0 + raise - A * 0.4], [d * 0.76, r0 + raise + A * 0.5], [d, r0]]);
        break;
      }
      case 'spin': K('rotation', [[0, r0, 'linear'], [d, r0 + 360]]); break;
      case 'pulse': K('scale_x', [[0, sx], [d / 2, sx * (1 + A)], [d, sx]]); K('scale_y', [[0, sy], [d / 2, sy * (1 + A)], [d, sy]]); break;
      case 'shake': K('x', [[0, x0], [d / 8, x0 - A], [(3 * d) / 8, x0 + A], [(5 * d) / 8, x0 - A * 0.6], [(7 * d) / 8, x0 + A * 0.3], [d, x0]]); break;
      case 'jump':
        K('y', [[0, y0], [d * 0.18, y0, 'out'], [d * 0.5, y0 - A, 'in'], [d * 0.8, y0], [d, y0]]);
        K('scale_y', [[0, sy], [d * 0.18, sy * 0.84], [d * 0.32, sy * 1.1], [d * 0.5, sy], [d * 0.8, sy * 0.88], [d, sy]]);
        K('scale_x', [[0, sx], [d * 0.18, sx * 1.12], [d * 0.32, sx * 0.94], [d * 0.5, sx], [d * 0.8, sx * 1.1], [d, sx]]);
        break;
      case 'pop': K('scale_x', [[0, 0, 'back'], [d, sx]]); K('scale_y', [[0, 0, 'back'], [d, sy]]); break;
      case 'fade': K('opacity', [[0, 0], [d, v0('opacity')]]); break;
      case 'draw':
        if (!has('trim_end')) return ctx.issue('invalid_param', `draw needs a shape with an outline; ${nodeName} is a ${node.type}`);
        K('trim_end', [[0, 0], [d, 1]]);
        break;
      default: break;
    }
    for (const [prop, keys] of Object.entries(tracks)) {
      if (!has(prop)) return ctx.issue('invalid_param', `${kind} moves ${prop}, which a ${node.type} does not have`);
      a.tracks = a.tracks.filter((t) => !(t.node === nodeName && t.prop === prop));
      a.tracks.push({ node: nodeName, prop, keys });
    }
    if (kind === 'blink' && p.has('every')) {
      // Replacing a blink can shorten its loop, while independent tracks and events still need their time.
      a.dur = Math.max(d, ...a.tracks.map(t => t.keys.at(-1)?.t ?? 0), ...(a.events ?? []).map(event => event.t));
    }
    ctx.change(kind === 'blink'
      ? `Chớp mắt · ${nodeName} · chu kỳ ${fmt(a.dur)} giây`
      : `Chuyển động ${kind} cho ${nodeName} trong ${a.name}`);
  },

  // Motion from the skeleton: a gait cycle with planted feet (two-bone IK), keys you can edit afterwards.
  gait(ctx, st) {
    const animName = st.target;
    if (!animName) return ctx.issue('missing_param', 'gait needs an animation name: gait:Walk');
    const p = paramMap(st), doc = ctx.doc;
    const known = ['type', 'skeleton', 'prefix', 'dur', 'stride', 'lift', 'bob', 'root'];
    for (const k of p.keys()) if (!known.includes(k)) return ctx.issue('invalid_param', `gait takes ${known.join(', ')}`, { value: k });
    const prefix = p.get('prefix') ?? '';
    const has = (n) => doc.nodes.some((x) => x.name === prefix + n && x.type === 'bone');
    let kind = p.get('skeleton')?.toLowerCase();
    if (kind && !SKELETONS[kind]) return ctx.issue('unknown_code', `skeleton is ${SKELETON_NAMES.join(', ')}`, { value: kind });
    kind ??= has('Seg1') ? 'snake' : has('WingL') ? 'bird' : has('Tail1') && has('ShoulderL') ? 'animal' : has('HipL') ? 'human' : null;
    if (!kind) return ctx.issue('missing_param', `no skeleton found${prefix ? ` with prefix ${prefix}` : ''}: build one first with skeleton:human (or animal, bird, snake)`);
    const type = (p.get('type') ?? SKELETONS[kind].gaits[0]).toLowerCase();
    if (!SKELETONS[kind].gaits.includes(type)) return ctx.issue('invalid_param', `a ${kind} gait is ${SKELETONS[kind].gaits.join(' or ')}`, { value: type, fix: (f) => { const x = f.params.find((y) => y[0] === 'type'); if (x) x[1] = SKELETONS[kind].gaits[0]; } });
    const root = p.get('root') ?? prefix + 'Char';
    if (!nodeOf(doc, root)) return ctx.issue('unknown_code', `no root group ${root}; give root=NAME (the group the skeleton stands in)`, { value: root });
    let segments = 0;
    while (has(`Seg${segments + 1}`)) segments++;
    // Front or side: in a front view the shoulders sit far apart, in a side view they almost overlap.
    let facing = 'right';
    if (kind === 'human') {
      const L = nodeOf(doc, prefix + 'ShoulderL'), R = nodeOf(doc, prefix + 'ShoulderR'), S = nodeOf(doc, prefix + 'Spine');
      const apart = L && R ? Math.hypot(propValue(L, 'x') - propValue(R, 'x'), propValue(L, 'y') - propValue(R, 'y')) : 0;
      facing = apart > 0.25 * (S ? propValue(S, 'length') : 100) ? 'front' : 'right';
    }
    const t = template(kind, { facing, segments: segments || 8, prefix });
    const need = [...t.legs.flatMap((l) => [l.upper, l.lower]), ...t.arms.map((a) => a.upper), ...t.wings.flat(), ...(type === 'slither' ? t.chain : [])];
    const missing = need.filter((n) => !doc.nodes.some((x) => x.name === n && x.type === 'bone'));
    if (missing.length) return ctx.issue('unknown_code', `this ${kind} gait moves ${missing.slice(0, 6).join(', ')}, which the project does not have as bones`, { value: missing[0] });
    const opt = {};
    for (const [k, lo, hi] of [['dur', 0.1, 20], ['stride', 0, 5000], ['lift', 0, 5000], ['bob', 0, 5000]]) if (p.has(k)) {
      const v = Number(p.get(k));
      if (!(v >= lo && v <= hi)) return ctx.issue('out_of_range', `${k} is ${lo} to ${hi}`, { value: p.get(k) });
      opt[k] = v;
    }
    const dur = opt.dur ?? { walk: 0.8, run: 0.5, fly: 0.6, slither: 1.2 }[type];
    let a = animOf(doc, animName);
    if (!a) {
      if (!ctx.newName(animName, 'anim')) return null;
      a = { name: animName, dur, loop: 'loop', tracks: [], events: [] };
      doc.anims.push(a);
    } else if (opt.dur) a.dur = opt.dur;
    const r = gaitKeys(doc, t, { root, kind: type, dur: a.dur, stride: opt.stride, lift: opt.lift, bob: opt.bob });
    for (const tr of r.tracks) {
      a.tracks = a.tracks.filter((x) => !(x.node === tr.node && x.prop === tr.prop));
      a.tracks.push(tr);
    }
    for (const n of r.notes) ctx.note(n);
    ctx.change(`Dáng ${type} (${GAITS[type]}) cho ${kind} trong ${a.name}: ${r.tracks.length} đường khóa`);
  },

  // Follow-through: a chain of bones lags and settles like a spring behind what the animation already moves.
  spring(ctx, st) {
    const animName = ctx.anim(st.target);
    if (!animName) return null;
    const p = paramMap(st), doc = ctx.doc;
    const known = ['node', 'stiff', 'damp', 'amount'];
    for (const k of p.keys()) if (!known.includes(k)) return ctx.issue('invalid_param', `spring takes ${known.join(', ')}`, { value: k });
    const nodeName = ctx.node(p.get('node'), (n) => (f) => { const x = f.params.find((y) => y[0] === 'node'); if (x) x[1] = n; });
    if (!nodeName) return null;
    if (nodeOf(doc, nodeName).type !== 'bone') return ctx.issue('invalid_param', `spring swings a chain of bones; ${nodeName} is a ${nodeOf(doc, nodeName).type}`);
    const opt = {};
    for (const [k, lo, hi] of [['stiff', 0, 1], ['damp', 0, 1], ['amount', 0, 3]]) if (p.has(k)) {
      const v = Number(p.get(k));
      if (!(v >= lo && v <= hi)) return ctx.issue('out_of_range', `${k} is ${lo} to ${hi}`, { value: p.get(k) });
      opt[k] = v;
    }
    const a = animOf(doc, animName);
    const chain = chainFrom(doc, nodeName);
    const r = springKeys(doc, animName, chain, opt);
    for (const tr of r.tracks) {
      a.tracks = a.tracks.filter((x) => !(x.node === tr.node && x.prop === tr.prop));
      a.tracks.push(tr);
    }
    for (const n of r.notes) ctx.note(n);
    ctx.change(`Lắc theo quán tính cho ${chain.join(' > ')} trong ${animName}`);
  },

  machine(ctx, st) {
    if (machineOf(ctx.doc, st.target)) return ctx.change(`State machine ${st.target} đã có`);
    if (!ctx.newName(st.target)) return null;
    if (ctx.doc.machines.length >= LIMITS.machines) return ctx.issue('out_of_range', `at most ${LIMITS.machines} state machines`);
    ctx.doc.machines.push({ name: st.target, inputs: [], states: [], gos: [], ons: [], binds: [] });
    ctx.change(`Thêm state machine ${st.target}`);
  },

  input(ctx, st) {
    const mName = ctx.machine(st.target);
    if (!mName) return null;
    const m = machineOf(ctx.doc, mName);
    const name = st.args[0];
    if (!NAME_RE.test(name ?? '')) return ctx.issue('invalid_param', `input name "${name ?? ''}" must start with a letter (A-Z, 0-9, _)`, { value: name });
    const p = paramMap(st);
    const type = (p.get('type') ?? 'bool').toLowerCase();
    if (!INPUT_TYPES[type]) return ctx.issue('invalid_param', `type is ${Object.keys(INPUT_TYPES).join(', ')}`, { value: type, fix: (f) => { f.params.find((x) => x[0] === 'type')[1] = nearest(type, Object.keys(INPUT_TYPES)) ?? 'bool'; } });
    let value = type === 'number' ? 0 : type === 'text' ? '' : false;
    if (p.has('value') && type !== 'trigger') {
      const raw = p.get('value');
      value = type === 'number' ? Number(raw) : type === 'text' ? raw.replace(/\\n/g, '\n').slice(0, LIMITS.text) : /^(1|true|yes|on)$/i.test(raw);
      if (type === 'number' && !Number.isFinite(value)) return ctx.issue('invalid_param', 'value must be a number', { value: raw });
    }
    const old = m.inputs.find((x) => x.name === name);
    const label = p.get('label')?.trim();
    if (label && label.length > 80) return ctx.issue('out_of_range', 'label is at most 80 characters');
    if (old) Object.assign(old, { type, value });
    else {
      if (m.inputs.length >= LIMITS.inputs) return ctx.issue('out_of_range', `at most ${LIMITS.inputs} inputs`);
      m.inputs.push({ name, type, value });
    }
    if (p.has('label')) {
      const input = old ?? m.inputs.at(-1);
      if (label) input.label = label;
      else delete input.label;
    }
    ctx.change(`Đầu vào ${name} (${type}) cho ${mName}`);
  },

  state(ctx, st) {
    const mName = ctx.machine(st.target);
    if (!mName) return null;
    const m = machineOf(ctx.doc, mName);
    const name = st.args[0];
    if (!NAME_RE.test(name ?? '')) return ctx.issue('invalid_param', `state name "${name ?? ''}" must start with a letter (A-Z, 0-9, _)`, { value: name });
    const p = paramMap(st);
    let s = m.states.find((x) => x.name === name);
    const fresh = !s;
    if (!s) {
      if (m.states.length >= LIMITS.states) return ctx.issue('out_of_range', `at most ${LIMITS.states} states`);
      s = { name, layer: 'base', anim: null, speed: 1, blend: null, entry: false };
    }
    for (const [k, v] of p) {
      if (k === 'anim') {
        const an = ctx.anim(v, (n) => (f) => { f.params.find((x) => x[0] === 'anim')[1] = n; });
        if (!an) return null;
        s.anim = an; s.blend = null;
      } else if (k === 'layer') {
        if (!NAME_RE.test(v)) return ctx.issue('invalid_param', 'layer is a name (A-Z, 0-9, _)', { value: v });
        if (!fresh && s.layer !== v && m.gos.some((g) => g.from === name || g.to === name)) return ctx.issue('conflict', `${name} has transitions; delete them before moving it to another layer`);
        if (!layersOf(m).includes(v) && layersOf(m).length >= LIMITS.layers) return ctx.issue('out_of_range', `at most ${LIMITS.layers} layers`);
        s.layer = v;
      } else if (k === 'speed') {
        const n = Number(v);
        if (!(n >= -10 && n <= 10)) return ctx.issue('out_of_range', 'speed is -10 to 10', { value: v });
        s.speed = n;
      } else if (k === 'entry') s.entry = /^(1|true|yes)$/i.test(v);
      else if (k === 'enter') {
        if (v && !NAME_RE.test(v)) return ctx.issue('invalid_param', 'enter is an event name (A-Z, 0-9, _)', { value: v });
        if (v) s.enter = v; else delete s.enter;
      }
      else if (k === 'blend') {
        const [inName, list] = splitTop(v, [':']);
        const input = m.inputs.find((x) => x.name === inName);
        if (!input || input.type !== 'number') return ctx.issue('invalid_param', `blend needs a number input first: input:${mName},${inName || 'amount'},type=number; then blend=${inName || 'amount'}:AnimA@0|AnimB@1`, { value: v });
        const points = [];
        for (const part of String(list ?? '').split('|')) {
          const [an, at] = part.split('@');
          const found = ctx.anim(an, (n) => (f) => { const x = f.params.find((y) => y[0] === 'blend'); x[1] = x[1].replace(an, n); });
          if (!found) return null;
          const at2 = Number(at);
          if (!Number.isFinite(at2)) return ctx.issue('invalid_param', 'blend points are Anim@value', { value: part });
          points.push({ anim: found, at: at2 });
        }
        if (points.length < 2) return ctx.issue('invalid_param', 'blend needs 2 or more Anim@value joined by |', { value: v });
        s.blend = { input: inName, points: points.sort((a, b) => a.at - b.at) };
        s.anim = null;
      } else return ctx.issue('invalid_param', `state takes anim, layer, speed, blend, entry, enter`, { value: k, fix: nearest(k, ['anim', 'layer', 'speed', 'blend', 'entry', 'enter']) ? (f) => { const x = f.params.find((y) => y[0] === k); x[0] = nearest(k, ['anim', 'layer', 'speed', 'blend', 'entry', 'enter']); } : undefined });
    }
    if (fresh) m.states.push(s);
    if (s.entry) for (const o of m.states) if (o !== s && o.layer === s.layer) o.entry = false;
    ctx.change(`Trạng thái ${name} (lớp ${s.layer})${s.anim ? ` chạy ${s.anim}` : s.blend ? ` trộn theo ${s.blend.input}` : ''} trong ${mName}`);
  },

  go(ctx, st) {
    const mName = ctx.machine(st.target);
    if (!mName) return null;
    const m = machineOf(ctx.doc, mName);
    const [fromRaw, toRaw] = String(st.args[0] ?? '').split('>');
    if (!toRaw) return ctx.issue('missing_param', 'write the transition as FROM>TO (FROM may be any)');
    const names = m.states.map((s) => s.name);
    const from = fromRaw === 'any' ? 'any' : ctx.pick('state', fromRaw, names, (n) => (f) => { f.args[0] = `${n}>${toRaw}`; });
    if (!from) return null;
    const to = ctx.pick('state', toRaw, names, (n) => (f) => { f.args[0] = `${fromRaw}>${n}`; });
    if (!to) return null;
    const toState = m.states.find((s) => s.name === to);
    if (from !== 'any' && m.states.find((s) => s.name === from).layer !== toState.layer) return ctx.issue('invalid_param', `${from} and ${to} are on different layers`);
    const go = { from, to, when: [], fade: 0, exit: null };
    for (const [k, v] of st.params) {
      if (k === 'when') {
        const c = parseCondition(v, m);
        if (typeof c === 'string') return ctx.issue('invalid_param', c, { value: v });
        go.when.push(c);
      } else if (k === 'fade') {
        const n = Number(v);
        if (!(n >= 0 && n <= 10)) return ctx.issue('out_of_range', 'fade is 0 to 10 seconds', { value: v });
        go.fade = n;
      } else if (k === 'exit') {
        const n = Number(v);
        if (!(n >= 0 && n <= 20)) return ctx.issue('out_of_range', 'exit is a share of the animation, 0 to 20 (1 = after one play)', { value: v });
        go.exit = n;
      } else return ctx.issue('invalid_param', 'go takes when, fade, exit', { value: k });
    }
    if (!go.when.length && go.exit === null) go.exit = 1; // no condition: leave when the animation has played once
    m.gos = m.gos.filter((g) => !(g.from === from && g.to === to));
    if (m.gos.length >= LIMITS.transitions) return ctx.issue('out_of_range', `at most ${LIMITS.transitions} transitions`);
    m.gos.push(go);
    ctx.change(`Chuyển ${from === 'any' ? 'mọi trạng thái' : from} → ${to}${go.when.length ? ` khi ${go.when.map(conditionText).join(' và ')}` : ' khi chạy xong'}`);
  },

  on(ctx, st) {
    const p = paramMap(st);
    const mName = ctx.machine(p.get('machine'), (n) => (f) => { const x = f.params.find((y) => y[0] === 'machine'); if (x) x[1] = n; });
    if (!mName) return null;
    const m = machineOf(ctx.doc, mName);
    const target = st.target === 'board' ? 'board' : ctx.node(st.target);
    if (!target) return null;
    const event = String(st.args[0] ?? '').toLowerCase();
    if (!EVENTS[event]) return ctx.issue('invalid_param', `event is ${Object.keys(EVENTS).join(', ')}`, { value: event, fix: nearest(event, Object.keys(EVENTS)) ? (f) => { f.args[0] = nearest(event, Object.keys(EVENTS)); } : undefined });
    const on = { node: target, event, fire: null, set: null, follow: null, emit: null };
    if (p.has('emit')) {
      if (!NAME_RE.test(p.get('emit'))) return ctx.issue('invalid_param', 'emit is an event name (A-Z, 0-9, _)', { value: p.get('emit') });
      on.emit = p.get('emit');
    }
    const inputOf = (n, types) => m.inputs.find((x) => x.name === n && types.includes(x.type));
    if (p.has('fire')) {
      if (!inputOf(p.get('fire'), ['trigger'])) return ctx.issue('unknown_code', `no trigger input "${p.get('fire')}" in ${mName}: add input:${mName},${p.get('fire')},type=trigger`, { value: p.get('fire') });
      on.fire = p.get('fire');
    } else if (p.has('set')) {
      const [n, v] = p.get('set').split(':');
      const inp = inputOf(n, ['bool', 'number', 'text']);
      if (!inp) return ctx.issue('unknown_code', `no bool, number or text input "${n}" in ${mName}`, { value: n });
      on.set = { input: n, value: inp.type === 'number' ? Number(v) : inp.type === 'text' ? String(v ?? '') : /^(1|true|yes|on)$/i.test(v ?? '1') };
    } else if (p.has('follow')) {
      if (event !== 'move') return ctx.issue('invalid_param', 'follow works with the move event');
      const [ix, iy] = p.get('follow').split('/');
      for (const n of [ix, iy].filter(Boolean)) if (!inputOf(n, ['number'])) return ctx.issue('unknown_code', `no number input "${n}" in ${mName}: add input:${mName},${n},type=number`, { value: n });
      on.follow = [ix || null, iy || null];
    } else if (!on.emit) return ctx.issue('missing_param', 'on needs fire=TRIGGER, set=INPUT:VALUE, follow=INX/INY or emit=EVENT');
    m.ons = m.ons.filter((o) => !(o.node === on.node && o.event === on.event));
    if (m.ons.length >= LIMITS.listeners) return ctx.issue('out_of_range', `at most ${LIMITS.listeners} listeners`);
    m.ons.push(on);
    ctx.change(`Bắt ${event} trên ${target}: ${on.fire ? `bắn ${on.fire}` : on.set ? `đặt ${on.set.input}=${on.set.value}` : on.follow ? `theo chuột vào ${on.follow.filter(Boolean).join('/')}` : `phát sự kiện ${on.emit}`}`);
  },

  bind(ctx, st) {
    const p = paramMap(st);
    const mName = ctx.machine(p.get('machine'), (n) => (f) => { const x = f.params.find((y) => y[0] === 'machine'); if (x) x[1] = n; });
    if (!mName) return null;
    const m = machineOf(ctx.doc, mName);
    const path = String(st.target ?? '');
    const dot = path.lastIndexOf('.');
    if (dot < 1) return ctx.issue('missing_param', 'bind:Node.prop,input=NAME');
    const nodeName = ctx.node(path.slice(0, dot), (n) => (f) => { f.target = `${n}${path.slice(dot)}`; });
    if (!nodeName) return null;
    const node = nodeOf(ctx.doc, nodeName);
    const prop = path.slice(dot + 1).toLowerCase();
    const isText = prop === 'text' && node.type === 'text';
    if (!isText && (!TYPE_PROPS[node.type].includes(prop) || !['num', 'int'].includes(PROPS[prop]?.kind))) return ctx.issue('invalid_param', `bind needs a number property of ${nodeName} (${TYPE_PROPS[node.type].filter((x) => ['num', 'int'].includes(PROPS[x].kind)).join(', ')}) or the text of a text part`, { value: prop });
    const inName = p.get('input');
    const input = m.inputs.find((x) => x.name === inName);
    if (!input || input.type === 'trigger' || (input.type === 'text' && !isText)) return ctx.issue('unknown_code', `bind needs a ${isText ? 'text, number or bool' : 'number or bool'} input of ${mName}${inName ? `; "${inName}" is not one` : ''}`, { value: inName });
    const pair = (k, d) => {
      if (!p.has(k)) return d;
      const v = p.get(k).split('/').map(Number);
      return v.length === 2 && v.every(Number.isFinite) ? v : null;
    };
    const from = pair('from', [0, 1]), to = pair('to', [0, 1]);
    if (!from || !to) return ctx.issue('invalid_param', 'from and to are MIN/MAX numbers', { value: p.get('from') ?? p.get('to') });
    const mode = (p.get('mode') ?? 'set').toLowerCase();
    if (!['set', 'add'].includes(mode)) return ctx.issue('invalid_param', 'mode is set or add', { value: mode });
    m.binds = m.binds.filter((b) => !(b.node === nodeName && b.prop === prop));
    if (m.binds.length >= LIMITS.binds) return ctx.issue('out_of_range', `at most ${LIMITS.binds} binds`);
    m.binds.push({ node: nodeName, prop, input: inName, from, to, mode });
    ctx.change(`Gắn ${nodeName}.${prop} theo ${inName}`);
  },
};

HANDLERS.constrain = (ctx, st) => {
  const name = ctx.node(st.target);
  if (!name) return null;
  const p = paramMap(st);
  const doc = ctx.doc;
  const type = (p.get('type') ?? '').toLowerCase();
  if (!CONSTRAINTS[type]) return ctx.issue('invalid_param', `type is ${Object.keys(CONSTRAINTS).join(', ')}`, { value: type, fix: nearest(type, Object.keys(CONSTRAINTS)) ? (f) => { f.params.find((x) => x[0] === 'type')[1] = nearest(type, Object.keys(CONSTRAINTS)); } : undefined });
  const node = nodeOf(doc, name);
  const c = { node: name, type, target: null, strength: 1 };
  if (type !== 'limit') {
    const t = ctx.node(p.get('target'), (n) => (f) => { const x = f.params.find((y) => y[0] === 'target'); if (x) x[1] = n; });
    if (!t) return null;
    if (t === name || descendants(doc, name).includes(t)) return ctx.issue('invalid_param', `the target ${t} is ${name} itself or inside it; use a part outside it`);
    c.target = t;
  }
  if (type === 'ik') {
    if (node.type !== 'bone' || !node.parent) return ctx.issue('invalid_param', `ik goes on a bone whose parent is the upper bone (${name} is a ${node.type}${node.parent ? '' : ' without a parent'})`);
    c.bend = Number(p.get('bend') ?? 1) < 0 ? -1 : 1;
  }
  if (type === 'aim') c.angle = Number(p.get('angle') ?? 0) || 0;
  if (type === 'follow') c.rotation = /^(1|true|yes)$/i.test(p.get('rotation') ?? '0');
  if (type === 'limit') {
    const lo = Number(p.get('min')), hi = Number(p.get('max'));
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo > hi) return ctx.issue('invalid_param', 'limit needs min and max degrees, min <= max');
    c.min = lo; c.max = hi;
  }
  if (p.has('strength')) {
    const s2 = Number(p.get('strength'));
    if (!(s2 >= 0 && s2 <= 1)) return ctx.issue('out_of_range', 'strength is 0 to 1', { value: p.get('strength') });
    c.strength = s2;
  }
  const others = [...p.keys()].filter((k) => !['type', 'target', 'strength', 'bend', 'angle', 'rotation', 'min', 'max'].includes(k));
  if (others.length) return ctx.issue('invalid_param', `constrain takes type, target, strength, bend, angle, rotation, min, max`, { value: others[0] });
  doc.constraints = doc.constraints.filter((x) => !(x.node === name && x.type === type));
  if (doc.constraints.length >= LIMITS.constraints) return ctx.issue('out_of_range', `at most ${LIMITS.constraints} constraints`);
  doc.constraints.push(c);
  ctx.change(`Ràng buộc ${type} cho ${name}${c.target ? ` theo ${c.target}` : ''}`);
};

HANDLERS.event = (ctx, st) => {
  const name = ctx.anim(st.target);
  if (!name) return null;
  const a = animOf(ctx.doc, name);
  const p = paramMap(st);
  const t = Number(p.get('at'));
  const ev = p.get('name');
  if (!(t >= 0 && t <= a.dur)) return ctx.issue('out_of_range', `at is seconds inside ${name} (0 to ${fmt(a.dur)})`, { value: p.get('at') });
  if (!NAME_RE.test(ev ?? '')) return ctx.issue('invalid_param', 'name is an event name (A-Z, 0-9, _)', { value: ev });
  a.events = a.events.filter((x) => !(Math.abs(x.t - t) < 1e-6 && x.name === ev));
  if (a.events.length >= LIMITS.events) return ctx.issue('out_of_range', `at most ${LIMITS.events} events per animation`);
  a.events.push({ t: round4(t), name: ev });
  a.events.sort((x, y) => x.t - y.t);
  ctx.change(`Sự kiện ${ev} lúc ${fmt(t)} giây trong ${name}`);
};

function parseCondition(raw, m) {
  const s = String(raw).trim();
  const r = /^(!)?([A-Za-z][A-Za-z0-9_]*)\s*(==|=|!=|>=|<=|>|<)?\s*(.*)$/.exec(s);
  if (!r) return `condition "${s}" is input, !input, or input>number`;
  const [, not, name, opRaw, val] = r;
  const input = m.inputs.find((x) => x.name === name);
  if (!input) {
    const near = nearest(name, m.inputs.map((x) => x.name));
    return `no input "${name}" in ${m.name}${near ? `; did you mean ${near}?` : `: add input:${m.name},${name},type=bool`}`;
  }
  if (input.type === 'trigger') return opRaw || not ? `${name} is a trigger: write when=${name}` : { input: name, op: 'fire', value: true };
  if (input.type === 'text') {
    if (opRaw) return opRaw === '=' || opRaw === '==' || opRaw === '!=' ? { input: name, op: opRaw === '!=' ? '!=' : '==', value: String(val) } : `${name} is text: compare with = or !=`;
    return { input: name, op: not ? '==' : '!=', value: '' };
  }
  if (input.type === 'bool') {
    if (opRaw) return { input: name, op: opRaw === '!=' ? '!=' : '==', value: /^(1|true|yes|on)$/i.test(val) };
    return { input: name, op: '==', value: !not };
  }
  if (!opRaw) return not ? { input: name, op: '==', value: 0 } : { input: name, op: '!=', value: 0 };
  const n = Number(val);
  if (!Number.isFinite(n)) return `${name} is a number: compare it with a number, like ${name}>0.5`;
  return { input: name, op: opRaw === '=' ? '==' : opRaw, value: n };
}
export function conditionText(c) {
  if (c.op === 'fire') return c.input;
  if (typeof c.value === 'string') return c.value === '' ? (c.op === '!=' ? c.input : `!${c.input}`) : `${c.input}${c.op}${c.value}`;
  if (typeof c.value === 'boolean') return (c.op === '==') === c.value ? c.input : `!${c.input}`;
  return `${c.input}${c.op}${fmt(c.value)}`;
}

/**
 * Apply ops text to a document. Returns { doc, steps, issues, notes, changes, fixed } where fixed is the ops text
 * with every correction the page could make (null when there is nothing to correct).
 */
export function apply(doc, opsText, { post = false } = {}) {
  const text = String(opsText ?? '');
  const steps = parseOps(text);
  const ctx = new Ctx(normalize(clone(doc)), steps);
  const maxChars = post ? LIMITS.post.chars : LIMITS.link, maxOps = post ? LIMITS.post.ops : LIMITS.ops;
  if (text.length > maxChars) {
    ctx.issues.push({ code: 'out_of_range', param: 'ops', message: `ops is ${text.length} characters; the limit is ${maxChars}${post ? '' : ' in a link (an agent with a key may post up to ' + LIMITS.post.chars + ')'}. Split it.`, step: -1, short: 'too long' });
    return { doc: ctx.doc, steps, issues: ctx.issues, notes: [], changes: [], fixed: null };
  }
  if (steps.length > maxOps) {
    ctx.issues.push({ code: 'out_of_range', param: 'ops', message: `${steps.length} steps; the limit is ${maxOps}${post ? '' : ' per link'}. Split it.`, step: -1, short: 'too many steps' });
    return { doc: ctx.doc, steps, issues: ctx.issues, notes: [], changes: [], fixed: null };
  }
  for (ctx.i = 0; ctx.i < steps.length; ctx.i++) {
    const st = steps[ctx.i];
    const h = HANDLERS[st.op];
    if (!h) {
      const near = nearest(st.op, OP_NAMES);
      ctx.issue('unknown_code', `unknown op "${st.op}"${near ? `; did you mean ${near}?` : '.'} Ops: ${OP_NAMES.join(', ')}`, { value: st.op, fix: near ? (f) => { f.op = near; } : undefined });
      continue;
    }
    const snapshot = clone(ctx.doc);
    const before = ctx.issues.length;
    try { h(ctx, st); } catch (e) { ctx.issue('invalid_param', `could not apply: ${e.message}`); }
    if (ctx.issues.length > before) {
      ctx.doc = snapshot; // a failed step leaves no half change
      // Try the corrected step quietly, so later steps are checked against what the corrected link would build
      // and the corrected link fixes them too. The issue stays: nothing can be applied until the link is fixed.
      const f = ctx.fixes.get(ctx.i);
      const h2 = f && HANDLERS[f.op];
      if (h2) {
        const keep = { issues: ctx.issues.length, changes: ctx.changes.length, notes: ctx.notes.length, fixes: new Map(ctx.fixes) };
        steps[ctx.i] = { ...f, text: serializeStep(f) };
        try { h2(ctx, steps[ctx.i]); } catch { ctx.issues.push({}); }
        const ok = ctx.issues.length === keep.issues;
        if (!ok) ctx.doc = snapshot;
        ctx.issues.length = keep.issues;
        ctx.changes.length = keep.changes;
        ctx.notes.length = keep.notes;
        ctx.fixes = keep.fixes;
        steps[ctx.i] = st;
      }
    }
  }
  // A short report after skeleton work, like the rigging report of an agentic rigger.
  if (steps.some((x) => x.op === 'skeleton' || x.op === 'part')) {
    const bare = bareBones(ctx.doc);
    if (bare.length) ctx.notes.push(`Bones with nothing drawn on them yet (pink in pictures): ${bare.slice(0, 24).join(', ')}${bare.length > 24 ? '...' : ''}. Draw each with part:BONE,name=...,shape=...,thick=... or add:...,parent=BONE.`);
  }
  if (ctx.doc.layers.length && steps.some((x) => ['skeleton', 'part', 'add', 'copy', 'parent'].includes(x.op))) {
    const byName = new Map(ctx.doc.nodes.map((n) => [n.name, n]));
    const loose = ctx.doc.nodes.filter((n) => !['group', 'bone'].includes(n.type) && !effectiveLayer(ctx.doc, n.name, byName)).map((n) => n.name);
    if (loose.length) ctx.notes.push(`On no draw layer, so drawn under every layer: ${loose.slice(0, 12).join(', ')}${loose.length > 12 ? '...' : ''}. Give them layer=NAME (layers: ${ctx.doc.layers.map((l) => l.name).join(' < ')}).`);
  }
  if (JSON.stringify(ctx.doc).length > LIMITS.docBytes) ctx.issues.push({ code: 'out_of_range', param: 'ops', message: 'the project would be too large; remove parts or keys', step: -1, short: 'too large' });
  const fixed = ctx.fixes.size ? serializeOps(steps.map((s, i) => ctx.fixes.get(i) ?? s)) : null;
  return { doc: ctx.doc, steps, issues: ctx.issues, notes: ctx.notes, changes: ctx.changes, fixed };
}

// The document as ops -------------------------------------------------------------------------------------------
function propParams(node) {
  const out = [];
  const order = TYPE_PROPS[node.type];
  const has = (k) => node.props[k] !== undefined;
  const done = new Set();
  for (const [short, pair] of Object.entries(SHORT)) {
    if (pair.length === 2 && pair.every(has) && pair.every((k) => order.includes(k))) {
      out.push([short, pair.map((k) => formatValue(k, node.props[k])).join('/')]);
      pair.forEach((k) => done.add(k));
    }
  }
  // Resolve references and their point weights after all parts exist.
  for (const k of order) if (has(k) && !done.has(k) && !['clip', 'skin', 'skin_weights'].includes(k)) out.push([k, formatValue(k, node.props[k])]);
  return out;
}

/** Ops that rebuild the whole document from an empty one. One step per line. */
export function docToOps(doc) {
  const lines = [];
  const b = doc.board;
  lines.push(`board:name=${quote(b.name)},size=${fmt(b.w)}/${fmt(b.h)},bg=${b.bg}`);
  for (const l of doc.layers ?? []) lines.push(`layer:${l.name}${l.visible === false ? ',visible=0' : ''}${l.opacity !== undefined ? `,opacity=${fmt(l.opacity)}` : ''}`);
  const walk = (parent) => {
    for (const n of doc.nodes.filter((x) => x.parent === parent)) {
      const params = [['name', n.name], ...(n.parent ? [['parent', n.parent]] : []), ...propParams(n)];
      lines.push(serializeStep({ op: 'add', target: n.type, args: [], params }));
      walk(n.name);
    }
  };
  walk(null);
  for (const n of doc.nodes) {
    const refs = ['clip', 'skin', 'skin_weights'].filter((k) => n.props[k] !== undefined).map((k) => `${k}=${formatValue(k, n.props[k])}`);
    if (refs.length) lines.push(`set:${n.name},${refs.join(',')}`);
  }
  if (doc.wearing !== undefined && outfitsOf(doc).length) lines.push(`wear:${doc.wearing || 'none'}`);
  for (const a of doc.anims) {
    lines.push(`anim:${a.name},dur=${fmt(a.dur)},loop=${a.loop}`);
    for (const t of a.tracks) {
      const keys = t.keys.map((k, i) => `${fmt(k.t)}=${quote(formatValue(t.prop, k.v))}${k.e !== DEFAULT_EASE && i < t.keys.length - 1 ? `~${k.e}` : ''}`);
      lines.push(`key:${a.name},${t.node}.${t.prop},${keys.join(',')}`);
    }
    for (const ev of a.events ?? []) lines.push(`event:${a.name},at=${fmt(ev.t)},name=${ev.name}`);
  }
  for (const c of doc.constraints ?? []) {
    const ps = [`type=${c.type}`];
    if (c.target) ps.push(`target=${c.target}`);
    if (c.type === 'ik' && c.bend !== 1) ps.push(`bend=${c.bend}`);
    if (c.type === 'aim' && c.angle) ps.push(`angle=${fmt(c.angle)}`);
    if (c.type === 'follow' && c.rotation) ps.push('rotation=1');
    if (c.type === 'limit') ps.push(`min=${fmt(c.min)}`, `max=${fmt(c.max)}`);
    if (c.strength !== 1) ps.push(`strength=${fmt(c.strength)}`);
    lines.push(`constrain:${c.node},${ps.join(',')}`);
  }
  for (const m of doc.machines) {
    lines.push(`machine:${m.name}`);
    for (const i of m.inputs) lines.push(`input:${m.name},${i.name},type=${i.type}${i.type !== 'trigger' && i.value ? `,value=${i.type === 'bool' ? 1 : i.type === 'text' ? formatValue('text', i.value) : fmt(i.value)}` : ''}${i.label ? `,label=${quote(i.label)}` : ''}`);
    for (const s of m.states) {
      const ps = [];
      if (s.layer !== 'base') ps.push(`layer=${s.layer}`);
      if (s.anim) ps.push(`anim=${s.anim}`);
      if (s.blend) ps.push(`blend=${s.blend.input}:${s.blend.points.map((x) => `${x.anim}@${fmt(x.at)}`).join('|')}`);
      if (s.speed !== 1) ps.push(`speed=${fmt(s.speed)}`);
      if (s.entry) ps.push('entry=1');
      if (s.enter) ps.push(`enter=${s.enter}`);
      lines.push(`state:${m.name},${s.name}${ps.length ? ',' + ps.join(',') : ''}`);
    }
    for (const g of m.gos) {
      const ps = g.when.map((c) => `when=${conditionText(c)}`);
      if (g.fade) ps.push(`fade=${fmt(g.fade)}`);
      if (g.exit !== null && !(g.exit === 1 && !g.when.length)) ps.push(`exit=${fmt(g.exit)}`);
      lines.push(`go:${m.name},${g.from}>${g.to}${ps.length ? ',' + ps.join(',') : ''}`);
    }
    for (const o of m.ons) {
      const ps = [];
      if (o.fire) ps.push(`fire=${o.fire}`);
      else if (o.set) ps.push(`set=${o.set.input}:${typeof o.set.value === 'boolean' ? (o.set.value ? 1 : 0) : typeof o.set.value === 'number' ? fmt(o.set.value) : quote(o.set.value)}`);
      else if (o.follow) ps.push(`follow=${o.follow.map((x) => x ?? '').join('/')}`);
      if (o.emit) ps.push(`emit=${o.emit}`);
      if (doc.machines.length > 1) ps.push(`machine=${m.name}`);
      lines.push(`on:${o.node},${o.event},${ps.join(',')}`);
    }
    for (const bd of m.binds) lines.push(`bind:${bd.node}.${bd.prop},input=${bd.input}${bd.prop === 'text' ? '' : `,from=${bd.from.map(fmt).join('/')},to=${bd.to.map(fmt).join('/')}`}${bd.mode !== 'set' ? `,mode=${bd.mode}` : ''}${doc.machines.length > 1 ? `,machine=${m.name}` : ''}`);
  }
  return lines;
}
