// Skeletons first, drawings second. A template is a parametric skeleton (bone names, parents, rest positions,
// the draw layer each bone's parts go on, its legs and tails), in the spirit of the agentic rigging in
// 3AGameFactory-Motion (arXiv 2611.30013, Apache-2.0): the agent picks a few semantic parameters and this code
// places the bones. Then the agent draws each part onto its bone (part:BONE,...), and motion tools work from the
// same template: gait() walks with planted feet through two-bone IK, spring() bakes follow-through on a chain.
// Both write ordinary keys, so everything stays editable. Shared by the browser and the server.
import { animOf, nodeOf, propValue } from './doc.js';
import { animPose, animTime, applyM, invert, mul, rotOf, solve, trackValue } from './runtime.js';

const DEG = 180 / Math.PI;
const r2 = (n) => Math.round(n * 100) / 100 + 0; // + 0 turns -0 into 0
const wrap180 = (a) => { let x = ((a + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return x; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Templates --------------------------------------------------------------------------------------------------------
// Template space: origin on the ground under the character, x forward (side views face right), y down, units of
// the character's height H. In front views L is the side on the left of the picture; in side views L is the near
// side (drawn in front) and R the far side. Each bone runs from `from` to `to`; parts drawn on it take its layer.
// part: the simple shape body=1 puts on the bone (thick in units of H, colour from MANNEQUIN).
// The bare body is one colour, the skin (fur, feathers): clothes come later, on their own coat.
const MANNEQUIN = { body: 'ffd8b5', skin: 'ffd8b5', legs: 'ffd8b5', tail: 'ffd8b5', wing: 'ffd8b5', dark: 'e0b48f' };

const BUILDS = {
  mascot: { head: 0.38, leg: 0.22, arm: 0.3, shoulder: 0.26, hip: 0.13, waist: 0.3 },
  kid: { head: 0.25, leg: 0.36, arm: 0.35, shoulder: 0.24, hip: 0.12, waist: 0.24 },
  adult: { head: 0.14, leg: 0.47, arm: 0.42, shoulder: 0.25, hip: 0.12, waist: 0.2 },
};

function human({ build = 'mascot', side = false }) {
  const b = BUILDS[build] ?? BUILDS.mascot;
  const hipY = -b.leg, neckY = -(1 - b.head), spine = neckY - hipY;
  const sx = side ? 0.015 : b.shoulder / 2, hx = side ? 0.015 : b.hip / 2;
  const shY = neckY - 0.12 * spine, up = b.arm / 2, lo = b.arm / 2, out = side ? 0 : 0.14;
  const bones = [
    { name: 'Spine', parent: null, from: [0, hipY], to: [0, neckY], layer: 'Body', part: { shape: 'capsule', thick: side ? 0.17 : b.waist, over: 0.03, color: 'body' } },
    { name: 'Neck', parent: 'Spine', from: [0, neckY], to: [0, -1], layer: 'Head', part: { shape: 'ellipse', thick: b.head * 0.95, over: -0.02, color: 'skin' } },
  ];
  const legs = [], arms = [];
  for (const [s, sign, near] of [['L', -1, true], ['R', 1, false]]) {
    const ex = side ? (near ? 0.01 : -0.01) : sign * (sx + Math.sin(out) * up);
    const shx = side ? (near ? 0.01 : -0.01) : sign * sx;
    bones.push(
      { name: `Shoulder${s}`, parent: 'Spine', from: [shx, shY], to: [ex, shY + Math.cos(out) * up], layer: `Arm${s}`, part: { shape: 'capsule', thick: 0.07, color: 'body' } },
      { name: `Elbow${s}`, parent: `Shoulder${s}`, from: [ex, shY + Math.cos(out) * up], to: [ex + (side ? 0.03 : sign * 0.02), shY + Math.cos(out) * up + lo], layer: `Arm${s}`, part: { shape: 'capsule', thick: 0.065, color: 'skin' } },
    );
    const x = side ? (near ? 0.01 : -0.01) : sign * hx;
    bones.push(
      { name: `Hip${s}`, parent: null, from: [x, hipY], to: [x + (side ? 0.01 : 0), hipY / 2], layer: `Leg${s}`, part: { shape: 'capsule', thick: 0.09, color: 'legs' } },
      { name: `Knee${s}`, parent: `Hip${s}`, from: [x + (side ? 0.01 : 0), hipY / 2], to: [x, 0], layer: `Leg${s}`, part: { shape: 'capsule', thick: 0.085, color: 'legs' } },
    );
    // Knees bend forward in side views; in front views a stepping knee goes out to its own side.
    legs.push({ upper: `Hip${s}`, lower: `Knee${s}`, bend: side ? 1 : sign, phase: near ? 0 : 0.5 });
    arms.push({ upper: `Shoulder${s}`, lower: `Elbow${s}`, phase: near ? 0.5 : 0 });
  }
  const layers = side ? ['Back', 'ArmR', 'LegR', 'Body', 'LegL', 'Head', 'ArmL'] : ['Back', 'LegL', 'LegR', 'Body', 'Head', 'ArmL', 'ArmR'];
  return { bones, layers, legs, arms, head: 'Neck', body: 'Spine', tail: [] };
}

function animal() {
  const bones = [
    { name: 'Spine', parent: null, from: [-0.42, -0.52], to: [0.34, -0.54], layer: 'Body', part: { shape: 'capsule', thick: 0.34, over: 0.12, color: 'body' } },
    { name: 'Neck', parent: 'Spine', from: [0.34, -0.54], to: [0.5, -0.82], layer: 'Head', part: { shape: 'ellipse', thick: 0.36, over: 0.02, color: 'body' } },
    { name: 'Tail1', parent: null, from: [-0.48, -0.56], to: [-0.62, -0.64], layer: 'Tail', part: { shape: 'capsule', thick: 0.07, color: 'tail' } },
    { name: 'Tail2', parent: 'Tail1', from: [-0.62, -0.64], to: [-0.74, -0.78], layer: 'Tail', part: { shape: 'capsule', thick: 0.06, color: 'tail' } },
    { name: 'Tail3', parent: 'Tail2', from: [-0.74, -0.78], to: [-0.8, -0.94], layer: 'Tail', part: { shape: 'capsule', thick: 0.05, color: 'tail' } },
  ];
  const legs = [];
  for (const [s, near] of [['L', true], ['R', false]]) {
    const d = near ? 0 : 0.05;
    bones.push(
      { name: `Shoulder${s}`, parent: 'Spine', from: [0.28 + d, -0.5], to: [0.27 + d, -0.25], layer: `Leg${s}`, part: { shape: 'capsule', thick: 0.1, color: 'body' } },
      { name: `Elbow${s}`, parent: `Shoulder${s}`, from: [0.27 + d, -0.25], to: [0.29 + d, 0], layer: `Leg${s}`, part: { shape: 'capsule', thick: 0.085, color: 'body' } },
      { name: `Hip${s}`, parent: null, from: [-0.36 + d, -0.5], to: [-0.31 + d, -0.24], layer: `Leg${s}`, part: { shape: 'capsule', thick: 0.12, color: 'body' } },
      { name: `Knee${s}`, parent: `Hip${s}`, from: [-0.31 + d, -0.24], to: [-0.35 + d, 0], layer: `Leg${s}`, part: { shape: 'capsule', thick: 0.085, color: 'body' } },
    );
    // A trot: near front with far back, far front with near back. Front knees bend back, back knees forward.
    legs.push({ upper: `Shoulder${s}`, lower: `Elbow${s}`, bend: -1, phase: near ? 0 : 0.5 }, { upper: `Hip${s}`, lower: `Knee${s}`, bend: 1, phase: near ? 0.5 : 0 });
  }
  return { bones, layers: ['Tail', 'LegR', 'Body', 'LegL', 'Head'], legs, arms: [], head: 'Neck', body: 'Spine', tail: ['Tail1', 'Tail2', 'Tail3'] };
}

function bird() {
  const bones = [
    { name: 'Spine', parent: null, from: [-0.24, -0.46], to: [0.16, -0.52], layer: 'Body', part: { shape: 'ellipse', thick: 0.36, over: 0.1, color: 'body' } },
    { name: 'Neck', parent: 'Spine', from: [0.14, -0.56], to: [0.24, -0.84], layer: 'Head', part: { shape: 'ellipse', thick: 0.26, over: 0.02, color: 'body' } },
    { name: 'Tail1', parent: null, from: [-0.24, -0.47], to: [-0.48, -0.42], layer: 'Tail', part: { shape: 'capsule', thick: 0.1, color: 'tail' } },
    { name: 'Tail2', parent: 'Tail1', from: [-0.48, -0.42], to: [-0.62, -0.36], layer: 'Tail', part: { shape: 'capsule', thick: 0.08, color: 'tail' } },
  ];
  const legs = [];
  for (const [s, near] of [['L', true], ['R', false]]) {
    const d = near ? 0 : -0.04;
    bones.push(
      { name: `Wing${s}`, parent: 'Spine', from: [0.06 + d, -0.56], to: [-0.16 + d, -0.5], layer: `Wing${s}`, part: { shape: 'ellipse', thick: 0.14, over: 0.04, color: 'wing' } },
      { name: `WingTip${s}`, parent: `Wing${s}`, from: [-0.16 + d, -0.5], to: [-0.36 + d, -0.44], layer: `Wing${s}`, part: { shape: 'ellipse', thick: 0.1, over: 0.03, color: 'wing' } },
      { name: `Hip${s}`, parent: null, from: [0.02 + d, -0.32], to: [0.06 + d, -0.16], layer: `Leg${s}`, part: { shape: 'capsule', thick: 0.05, color: 'dark' } },
      { name: `Knee${s}`, parent: `Hip${s}`, from: [0.06 + d, -0.16], to: [0.03 + d, 0], layer: `Leg${s}`, part: { shape: 'capsule', thick: 0.035, color: 'dark' } },
    );
    legs.push({ upper: `Hip${s}`, lower: `Knee${s}`, bend: -1, phase: near ? 0 : 0.5 });
  }
  return { bones, layers: ['WingR', 'LegR', 'Tail', 'Body', 'LegL', 'Head', 'WingL'], legs, arms: [], wings: [['WingL', 'WingTipL'], ['WingR', 'WingTipR']], head: 'Neck', body: 'Spine', tail: ['Tail1', 'Tail2'] };
}

function snake({ segments = 8 }) {
  const n = clamp(Math.round(segments) || 8, 3, 24), L = 2.2, seg = L / n, y = -0.12;
  const bones = [];
  for (let i = 0; i < n; i++) {
    const x0 = L / 2 - i * seg;
    bones.push({ name: `Seg${i + 1}`, parent: i ? `Seg${i}` : null, from: [x0, y], to: [x0 - seg, y], layer: i ? 'Body' : 'Head', part: { shape: i ? 'capsule' : 'ellipse', thick: i ? 0.2 * (1 - (0.6 * i) / n) : 0.26, over: i ? 0.04 : 0.06, color: i ? 'body' : 'skin' } });
  }
  return { bones, layers: ['Body', 'Head'], legs: [], arms: [], head: 'Seg1', body: 'Seg1', tail: [], chain: bones.map((b) => b.name) };
}

export const SKELETONS = {
  human: { vi: 'Người', about: 'Spine, Neck, Shoulder/Elbow and Hip/Knee per side; build=mascot|kid|adult, facing=front|right|left', make: human, gaits: ['walk', 'run'] },
  animal: { vi: 'Thú 4 chân', about: 'side view, Spine, Neck, Tail1-3, front legs Shoulder/Elbow, back legs Hip/Knee', make: animal, gaits: ['walk', 'run'] },
  bird: { vi: 'Chim', about: 'side view, Spine, Neck, Tail1-2, Wing/WingTip, Hip/Knee', make: bird, gaits: ['walk', 'fly'] },
  snake: { vi: 'Rắn, sâu, xúc tu', about: 'a chain Seg1 (head) to SegN', make: snake, gaits: ['slither'] },
};
export const SKELETON_NAMES = Object.keys(SKELETONS);
export const GAITS = { walk: 'steps with planted feet', run: 'longer, faster steps, feet on the ground less', fly: 'birds: wings flap, legs tucked', slither: 'a wave runs down the chain' };

/** The template with names prefixed, as the skeleton op and the motion tools see it. */
export function template(kind, { build, facing = 'front', segments, prefix = '' } = {}) {
  const t = SKELETONS[kind].make({ build, side: kind !== 'human' || facing !== 'front', segments });
  const P = (n) => (n ? prefix + n : n);
  return {
    kind, facing,
    bones: t.bones.map((b) => ({ ...b, name: P(b.name), parent: P(b.parent), layer: P(b.layer) })),
    layers: t.layers.map(P),
    legs: t.legs.map((l) => ({ ...l, upper: P(l.upper), lower: P(l.lower) })),
    arms: t.arms.map((a) => ({ ...a, upper: P(a.upper), lower: P(a.lower) })),
    wings: (t.wings ?? []).map((w) => w.map(P)),
    tail: t.tail.map(P), chain: (t.chain ?? []).map(P), head: P(t.head), body: P(t.body),
  };
}

/**
 * Nodes for a skeleton: the root group at the feet, then every bone with its pivot, turn and length worked out from
 * the template's rest positions (each bone in its parent's frame). facing=left mirrors the root group.
 */
export function skeletonNodes(t, { root, at, height }) {
  const nodes = [{ name: root, type: 'group', parent: null, props: { x: r2(at[0]), y: r2(at[1]), ...(t.facing === 'left' ? { scale_x: -1 } : {}) } }];
  const world = new Map(); // bone -> { from, angle } in root space (px)
  for (const b of t.bones) {
    const from = [b.from[0] * height, b.from[1] * height], to = [b.to[0] * height, b.to[1] * height];
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]) * DEG;
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const p = b.parent ? world.get(b.parent) : { from: [0, 0], angle: 0 };
    const a = -p.angle / DEG, dx = from[0] - p.from[0], dy = from[1] - p.from[1];
    const local = [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
    world.set(b.name, { from, angle });
    nodes.push({ name: b.name, type: 'bone', parent: b.parent ?? root, props: { x: r2(local[0]), y: r2(local[1]), rotation: r2(wrap180(angle - p.angle)), length: r2(len), layer: b.layer } });
  }
  return nodes;
}

/**
 * A part drawn on a bone: the shape runs along the bone from joint to tip (the bone's +x), `over` past each joint,
 * `thick` across. Returns props for a rect, ellipse or path inside the bone.
 */
export function partProps(bone, { shape = 'capsule', thick, over }) {
  const L = propValue(bone, 'length');
  const T = thick ?? Math.max(8, Math.round(L * 0.35));
  const o = over ?? T / 2;
  if (shape === 'path') return { type: 'path', props: { x: 0, y: 0 } };
  const props = { x: r2(L / 2), y: 0, width: r2(Math.max(1, L + 2 * o)), height: r2(T) };
  if (shape === 'capsule') props.radius = r2(T / 2);
  return { type: shape === 'ellipse' ? 'ellipse' : 'rect', props };
}
export const PART_SHAPES = ['capsule', 'ellipse', 'rect', 'path'];
export const mannequinColor = (c) => MANNEQUIN[c] ?? MANNEQUIN.body;

// Motion -----------------------------------------------------------------------------------------------------------
/** World matrices at a pose, plus the root frame: everything below works in the root group's own space. */
function frameAt(doc, pose, root) {
  const { W } = solve(doc, pose, { constraints: false });
  const Rinv = invert(W.get(root));
  return { W, Rinv, at: (name) => mul(Rinv, W.get(name)) };
}
const pointOf = (m) => [m[4], m[5]];
const lengthOf = (doc, name) => propValue(nodeOf(doc, name), 'length');

/** Two-bone IK in a plane: hip H, lengths a and b, target T, knee on the side `bend` (+1 forward, -1 back). */
function twoBone(H, a, b, T, bend) {
  const dx = T[0] - H[0], dy = T[1] - H[1];
  const want = Math.hypot(dx, dy);
  const d = clamp(want, Math.abs(a - b) + 1e-3, a + b - 1e-3);
  const base = Math.atan2(dy, dx);
  const k = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const [c0, c1] = [base + k, base - k].map((u) => [H[0] + a * Math.cos(u), H[1] + a * Math.sin(u)]);
  const E = (c0[0] - c1[0]) * bend >= 0 ? c0 : c1; // the knee further toward the bend side
  const reached = [H[0] + (dx / (want || 1)) * d, H[1] + (dy / (want || 1)) * d];
  return { E, T: want > d ? reached : T, residual: Math.max(0, want - (a + b)) };
}

/**
 * Keys for a gait over one cycle. kind: walk | run | fly | slither. Returns { tracks: [{node, prop, keys}], notes }.
 * Feet follow a path in the root's space: on the ground they slide back at an even speed (the ground passing under
 * a character walking on the spot), in the air they swing forward on an arc; the root bobs, the IK keeps the feet
 * where the path says. Unreachable targets are reported, like the IK residuals in 3AGameFactory's motion report.
 */
export function gait(doc, t, { root, kind = 'walk', dur = 0.8, stride, lift, bob, swing = 18 }) {
  const notes = [];
  const rest = frameAt(doc, null, root);
  const rootNode = nodeOf(doc, root);
  const y0 = propValue(rootNode, 'y');
  const legs = t.legs.map((l) => {
    const hip = pointOf(rest.at(l.upper)), knee = pointOf(rest.at(l.lower));
    const foot = applyM(rest.at(l.lower), lengthOf(doc, l.lower), 0);
    return { ...l, hip, a: Math.hypot(knee[0] - hip[0], knee[1] - hip[1]), b: Math.hypot(foot[0] - knee[0], foot[1] - knee[1]), foot };
  });
  const legLen = legs.length ? Math.max(...legs.map((l) => l.a + l.b)) : 100;
  const ground = legs.length ? Math.max(...legs.map((l) => l.foot[1])) : 0;
  const side = t.kind !== 'human' || t.facing !== 'front';
  const S = stride ?? (side ? (kind === 'run' ? 0.8 : 0.5) * legLen : 0);
  const Lf = lift ?? (kind === 'run' ? 0.3 : 0.18) * legLen;
  const B = bob ?? (kind === 'run' ? 0.08 : 0.04) * legLen;
  const duty = kind === 'run' ? 0.4 : 0.62;
  // Enough knee bend that a planted foot S/2 in front of or behind the hip is still within reach.
  const crouch = S > 0 ? Math.min(0.2 * legLen, legLen - Math.sqrt(Math.max(0, legLen * legLen - (S / 2) * (S / 2))) + 0.02 * legLen) : 0.03 * legLen;
  const N = kind === 'slither' || kind === 'fly' ? 24 : 16;
  const tracks = new Map();
  const put = (node, prop, i, v) => {
    const k = `${node}.${prop}`;
    if (!tracks.has(k)) tracks.set(k, { node, prop, keys: [] });
    tracks.get(k).keys.push({ t: r2((i / N) * dur), v: r2(v), e: 'linear' });
  };
  const restRot = (name) => propValue(nodeOf(doc, name), 'rotation');
  let worst = null;
  for (let i = 0; i <= N; i++) {
    const u = (i % N) / N;
    if (kind === 'slither') {
      t.chain.forEach((name, j) => put(name, 'rotation', i, restRot(name) + (j ? 22 : 8) * Math.sin(2 * Math.PI * u - j * 0.9)));
      put(root, 'y', i, y0 + 0.02 * legLen * Math.sin(4 * Math.PI * u));
      continue;
    }
    if (kind === 'fly') {
      const flap = Math.sin(2 * Math.PI * u);
      for (const [w, tip] of t.wings) {
        put(w, 'rotation', i, restRot(w) - 55 * flap);
        put(tip, 'rotation', i, restRot(tip) - 25 * Math.sin(2 * Math.PI * u - 0.7));
      }
      for (const l of legs) { put(l.upper, 'rotation', i, restRot(l.upper) - 45); put(l.lower, 'rotation', i, restRot(l.lower) + 60); }
      put(root, 'y', i, y0 - 0.35 * legLen + 0.12 * legLen * flap);
      continue;
    }
    // walk and run: the feet first, then the body. Legs are straight at rest, so walking crouches a little, and the
    // body dips further while the planted feet are spread (it is highest when a leg stands under it).
    const feet = legs.map((l) => {
      const v = (u + l.phase) % 1;
      if (v < duty) { const s = v / duty; return { fx: S / 2 - S * s, fy: ground, down: true }; }
      const s = (v - duty) / (1 - duty);
      return { fx: -S / 2 + S * (0.5 - 0.5 * Math.cos(Math.PI * s)), fy: ground - Lf * Math.sin(Math.PI * s), down: false };
    });
    const spread = S > 0 ? Math.max(0, ...feet.filter((f) => f.down).map((f) => Math.abs(f.fx) / (S / 2))) : Math.abs(Math.sin(2 * Math.PI * u));
    const dy = crouch + B * spread * spread;
    put(root, 'y', i, y0 + dy);
    for (const [j, l] of legs.entries()) {
      const { fx, fy } = feet[j];
      const target = [l.foot[0] + fx, fy - dy];
      const ik = twoBone(l.hip, l.a, l.b, target, l.bend);
      if (ik.residual > 0.02 * legLen && (!worst || ik.residual > worst.r)) worst = { leg: l.lower, r: ik.residual, t: (i / N) * dur };
      const parent = nodeOf(doc, l.upper).parent;
      const pAng = parent === root ? 0 : rotOf(rest.at(parent));
      const up = Math.atan2(ik.E[1] - l.hip[1], ik.E[0] - l.hip[0]) * DEG;
      const low = Math.atan2(ik.T[1] - ik.E[1], ik.T[0] - ik.E[0]) * DEG;
      // The lower bone's rest turn inside the upper one may not be 0: keep that offset.
      const offset = rotOf(rest.at(l.lower)) - rotOf(rest.at(l.upper)) - restRot(l.lower);
      put(l.upper, 'rotation', i, wrap180(up - pAng));
      put(l.lower, 'rotation', i, wrap180(low - up - offset));
    }
    for (const a of t.arms) put(a.upper, 'rotation', i, restRot(a.upper) + swing * (side ? 1 : 0.5) * Math.sin(2 * Math.PI * (u + a.phase)));
    if (t.head && t.kind === 'bird') put(t.head, 'rotation', i, restRot(t.head) + 6 * Math.sin(4 * Math.PI * u));
  }
  if (worst) notes.push(`${worst.leg} cannot reach the ground at ${r2(worst.t)}s (short by ${r2(worst.r)} px): lower stride, lift or bob.`);
  // Loops: the last key repeats the first exactly.
  // The last key has no segment after it: the default ease keeps a rebuilt project identical.
  for (const tr of tracks.values()) Object.assign(tr.keys[tr.keys.length - 1], { v: tr.keys[0].v, e: 'inout' });
  return { tracks: [...tracks.values()], notes };
}

/** The chain from a bone down its first child bone each time (a tail, a strand of hair, an ear). */
export function chainFrom(doc, name, max = 12) {
  const out = [];
  for (let n = nodeOf(doc, name); n && n.type === 'bone' && out.length < max;) {
    out.push(n.name);
    n = doc.nodes.find((c) => c.parent === n.name && c.type === 'bone');
  }
  return out;
}

/**
 * Follow-through baked into an animation: each bone of the chain is a damped spring that lags behind its parent's
 * motion (tails, ears, hair, antennae). Simulated over a few loops so a looping animation starts settled; the last
 * loop becomes rotation keys at 15 per second, added to what the animation already does.
 */
export function spring(doc, animName, chain, { stiff = 0.5, damp = 0.35, amount = 1 }) {
  const a = animOf(doc, animName);
  const notes = [];
  const fps = 30, sub = 4, d = a.dur;
  const cycles = a.loop === 'once' ? 1 : 3;
  const steps = Math.max(2, Math.round(d * fps));
  const w = 3 + 17 * clamp(stiff, 0, 1), k = w * w, c = 2 * clamp(damp, 0, 1) * w;
  const offsets = new Map(); // bone -> per-sample degrees over all cycles
  const poseAt = (j) => {
    const time = (j / fps);
    const pose = new Map([...animPose(a, animTime(a, time))].map(([n, o]) => [n, { ...o }]));
    for (const [bone, off] of offsets) {
      const o = pose.get(bone) ?? {};
      o.rotation = (o.rotation ?? propValue(nodeOf(doc, bone), 'rotation')) + off[j];
      pose.set(bone, o);
    }
    return pose;
  };
  let clipped = false;
  for (const bone of chain) {
    const L = propValue(nodeOf(doc, bone), 'length');
    const total = steps * cycles;
    const J = [], T = [], flip = [];
    for (let j = 0; j <= total; j++) {
      const { W } = solve(doc, poseAt(j), { constraints: false });
      const m = W.get(bone);
      J.push([m[4], m[5]]);
      T.push(applyM(m, L, 0));
      flip.push(m[0] * m[3] - m[1] * m[2] < 0 ? -1 : 1);
    }
    let P = [...T[0]], V = [0, 0];
    const out = new Array(total + 1).fill(0);
    for (let j = 0; j <= total; j++) {
      for (let s = 0; s < sub; s++) {
        const f = (s + 1) / sub, h = 1 / (fps * sub);
        const jj = Math.max(0, j - 1);
        const Jx = J[jj][0] + (J[j][0] - J[jj][0]) * f, Jy = J[jj][1] + (J[j][1] - J[jj][1]) * f;
        const Tx = T[jj][0] + (T[j][0] - T[jj][0]) * f, Ty = T[jj][1] + (T[j][1] - T[jj][1]) * f;
        V = [V[0] + (k * (Tx - P[0]) - c * V[0]) * h, V[1] + (k * (Ty - P[1]) - c * V[1]) * h];
        P = [P[0] + V[0] * h, P[1] + V[1] * h];
        const dx = P[0] - Jx, dy = P[1] - Jy, len = Math.hypot(dx, dy) || 1;
        P = [Jx + (dx / len) * L, Jy + (dy / len) * L];
      }
      const want = Math.atan2(T[j][1] - J[j][1], T[j][0] - J[j][0]), got = Math.atan2(P[1] - J[j][1], P[0] - J[j][0]);
      let off = wrap180((got - want) * DEG) * amount * flip[j];
      if (Math.abs(off) > 70) { off = Math.sign(off) * 70; clipped = true; }
      out[j] = off;
    }
    offsets.set(bone, out);
  }
  if (clipped) notes.push('the spring swung past 70 degrees and was held there: lower amount or raise stiff.');
  // The last loop becomes keys, on top of the animation's own value for each bone.
  const start = steps * (cycles - 1), every = Math.max(2, Math.ceil(steps / 300));
  const tracks = chain.map((bone) => {
    const own = a.tracks.find((tr) => tr.node === bone && tr.prop === 'rotation');
    const base = (time) => (own && own.keys.length ? trackValue(own, time) : propValue(nodeOf(doc, bone), 'rotation'));
    const keys = [];
    for (let j = 0; j <= steps; j += every) keys.push({ t: r2(j / fps), v: r2(base(j / fps) + offsets.get(bone)[start + j]), e: 'linear' });
    if (keys[keys.length - 1].t < r2(d)) keys.push({ t: r2(d), v: r2(base(d) + offsets.get(bone)[start + steps]), e: 'linear' });
    if (a.loop === 'loop') keys[keys.length - 1].v = keys[0].v;
    keys[keys.length - 1].e = 'inout';
    return { node: bone, prop: 'rotation', keys };
  });
  return { tracks, notes };
}
