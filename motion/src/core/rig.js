// Characters from drawings, in coats: the skeleton first, then the bare body, then its clothes.
// An image model draws a BODY sheet (bodyPrompt: a bald, faceless doll body cut into parts, plus eyes, brows and
// mouths) and any number of CLOTHES sheets (clothesPrompt: hair, top, sleeves, trouser legs and shoes). trace.js turns
// each picture into paths; autoRig() builds skeleton:human, fits the bones to the body sheet, puts every body part on
// its bone (coat=base, face coat=skin), then fits each clothes sheet over the body as an outfit (coat=clothes,
// outfit=Outfit1...). The older single sheet of a dressed character (sheetPrompt) still rigs, without coats.
// Shared by the browser (the import page) and the server (tests, samples), like the rest of core.
import { INK, partOps, traceOps } from './trace.js';
import { skeletonNodes, template } from './skeleton.js';

export const SHEET_ROWS = [
  ['Head', 'HairBack', 'Bangs', 'Torso'],
  ['UpperArmL', 'UpperArmR', 'ForearmL', 'ForearmR', 'LegL', 'LegR'],
  ['EyeL', 'EyeR', 'ShutL', 'ShutR', 'BrowL', 'BrowR'],
  ['MouthRest', 'MouthA', 'MouthE', 'MouthO', 'MouthSmile', 'MouthM'],
  ['Reference'],
];
/** The parts that go on the rig; Reference (the whole character as drawn) is kept hidden for comparing. */
export const RIG_PARTS = SHEET_ROWS.slice(0, 4).flat();
export const SHEET_PARTS = SHEET_ROWS.flat();
export const MOUTHS = SHEET_ROWS[3];
/** The body sheet: the bare body, no hair, no clothes; Reference is the whole body. */
export const BODY_ROWS = [
  ['Head', 'Torso', 'UpperArmL', 'UpperArmR'],
  ['ForearmL', 'ForearmR', 'LegL', 'LegR'],
  SHEET_ROWS[2], MOUTHS,
  ['Reference'],
];
/** A clothes sheet: hair and clothes for the same body; Dressed is the whole character wearing them. */
export const CLOTHES_ROWS = [
  ['HairBack', 'Bangs', 'Top'],
  ['SleeveL', 'SleeveR', 'PantsL', 'PantsR'],
  ['ShoeL', 'ShoeR'],
  ['Dressed'],
];
export const SHEETS = { body: BODY_ROWS, clothes: CLOTHES_ROWS, dressed: SHEET_ROWS };
/** Which sheet a traced picture is, by its part count (with or without the reference in the last row). */
export function sheetKind(t) {
  const n = t.parts.length;
  for (const [kind, rows] of Object.entries(SHEETS)) { const all = rows.flat().length; if (n === all || n === all - 1) return kind; }
  return null;
}
/** Role -> traced part for a sheet of a known kind. */
function rolesOf(t, kind) {
  const all = SHEETS[kind].flat();
  const roles = t.parts.length === all.length ? all : all.slice(0, -1);
  return Object.fromEntries(roles.map((role, i) => [role, t.parts[i]]));
}
const BASE_ROLES = ['Head', 'Torso', 'UpperArmL', 'UpperArmR', 'ForearmL', 'ForearmR', 'LegL', 'LegR'];
export const LOOK_MAX = 300;

/** Character styles that cut into parts well: round shapes, short limbs, clothes that hug the body. */
export const STYLES = {
  mascot: {
    vi: 'Mascot tròn', about: 'Đầu to, thân tròn, tay chân ngắn mập, bàn tay tròn như găng. Ghép mảnh gần như không lộ khớp.',
    look: 'a cheerful kid in a yellow hoodie and blue trousers',
    rules: 'Style: a cute round mascot, like a sticker: big round head, small round body, short stubby arms and legs, round mitten hands, simple round eyes with one highlight and no eyelashes, hair that stays on the head, clothes that hug the body (no wide sleeves, no skirts, no capes).',
  },
  pet: {
    vi: 'Thú cưng', about: 'Mèo, gấu, thỏ, khủng long đứng hai chân. Ít mảnh, khớp nằm gọn trong thân tròn.',
    look: 'an orange cat in a green t-shirt',
    rules: 'Style: a cute standing animal mascot (cat, bear, bunny, dog, dinosaur...): big round head, round body, short stubby limbs, round paws for hands and feet, simple round eyes. The back hair slot holds the ears; the front hair slot is a small tuft of fur on the forehead.',
  },
  chibi: {
    vi: 'Chibi', about: 'Kiểu anime đầu to, tóc gọn trên vai, áo ôm người, tay áo ngắn.',
    look: 'a girl with a short bob, a red sweater and blue jeans',
    rules: 'Style: chibi anime: big head, small body, short limbs, hair that stays above the shoulders, simple eyes, clothes that hug the body with short or tight sleeves (no wide sleeves, no long skirts, no capes).',
  },
  paper: {
    vi: 'Búp bê giấy', about: 'Hình khối đơn giản, quần ống đứng, áo tay ngắn, như cắt từ giấy màu.',
    look: 'a boy in a striped shirt and shorts',
    rules: 'Style: a flat paper-doll cutout: simple bold geometric shapes, straight trousers or shorts, short sleeves, simple oval eyes.',
  },
};
export const STYLE_DEFAULT = 'mascot';
export const styleOf = (style) => (STYLES[style] ? style : STYLE_DEFAULT);

const who = (look, st) => String(look ?? '').replace(/\s+/g, ' ').trim().slice(0, LOOK_MAX) || st.look;
const HARD_RULES = `Hard rules:
- Landscape canvas. Pure white background.
- Clean black outlines of the same thickness around every shape. Every shape is fully closed: no gaps in any line.
- Flat colours inside the outlines: one solid mid-tone colour per area, no gradients, no shading, no texture, no glow. Do not fill areas with black or near-black; for dark hair or clothes use a clearly coloured dark tone (dark brown, dark blue).
- Front view. Every part at the same scale, as if cut from one character, with the same colours everywhere.
- Draw each part COMPLETE and SEPARATE, including areas that are hidden when assembled.
- Wide empty space between parts. No part touches another part or the edge. No labels, no text, no numbers.`;

/** Sheet 1 of 2: the bare body (no hair, no clothes), with the face parts. */
export function bodyPrompt(look, style) {
  const st = STYLES[styleOf(style)];
  return `Create a BODY sheet for a 2D cutout puppet that will be rigged with bones. Its hair and clothes come later on a second sheet, so draw the body only.
Character: ${who(look, st)}. Draw this character's bare body: NO clothes, NO hair, NO shoes, NO accessories.
${st.rules}

${HARD_RULES}
- The body is a plain smooth doll body in one skin colour (for an animal: its fur colour), like a vinyl toy or a shop mannequin: no clothes, no hair, no anatomical details.
- Arms and legs are drawn straight and upright, the joint end at the top, both ends rounded so they overlap cleanly at the joints.
- Draw exactly these 21 parts in 5 rows, left to right:
  Row 1 (4 parts): the head with ears and a short neck, bald, with NO face (no eyes, no mouth, no eyebrows); the torso from the neck to the hips, with NO arms and NO legs; left upper arm (shoulder to elbow); right upper arm.
  Row 2 (4 parts): left forearm with its open hand at the bottom; right forearm with its hand; left leg with its bare foot (hip down to the sole); right leg with its foot.
  Row 3 (6 parts): left eye open; right eye open; left eye closed (a curved line); right eye closed; left eyebrow; right eyebrow.
  Row 4 (6 parts): mouths: closed smile; open "A"; "E" showing the teeth; round "O"; big laughing smile; small pressed "M".
  Row 5 (1 part): the whole bare body assembled from these parts, standing, front view, arms relaxed at the sides, smiling (a reference for the proportions).`;
}

/** Sheet 2 of 2 (one per outfit): the hair and the clothes that go over the body sheet. */
export function clothesPrompt(look, style) {
  const st = STYLES[styleOf(style)];
  return `Create a CLOTHES sheet for a 2D cutout puppet: the hair and the clothes that will be put over its body, which was drawn on another sheet.
Character: ${who(look, st)}. Draw only this character's hair and clothes, as if the body under them were invisible: no skin, no hands, no feet, no face.
${st.rules}

${HARD_RULES}
- The same front view and scale as a character standing straight with its arms down. Sleeves and trouser legs are drawn straight and upright, the shoulder or hip end at the top.
- Draw exactly these 10 parts in 4 rows, left to right:
  Row 1 (3 parts): the back hair (for an animal: a hat, hood or a small tuft of fur); the front hair (bangs; for an animal: a small tuft of fur); the top: the shirt, sweater or hoodie body from the neck to the hips, with NO sleeves.
  Row 2 (4 parts): left sleeve (ONE piece from the shoulder down; a long sleeve ends at the wrist, a short one above the elbow; no hand); right sleeve; left trouser leg (ONE leg of the trousers, shorts or skirt, from the hip down; no foot, no shoe); right trouser leg.
  Row 3 (2 parts): left shoe; right shoe (front view, each on its own).
  Row 4 (1 part): the whole character wearing these clothes and this hair, standing, front view, arms relaxed at the sides (a reference).`;
}

/** The older single sheet: a dressed character in 23 parts (still accepted by the import page). */
export function sheetPrompt(look, style) {
  const st = STYLES[styleOf(style)];
  return `Create a parts sheet for a 2D cutout puppet that will be rigged with bones.
Character: ${who(look, st)}.
${st.rules}

${HARD_RULES}
- Arms and legs are drawn straight and upright, the joint end at the top, both ends rounded so they overlap cleanly at the joints.
- Draw exactly these 23 parts in 5 rows, left to right:
  Row 1 (4 parts): the head with ears and a short neck but NO face (no eyes, no mouth, no eyebrows); the back hair (for an animal: its ears); the front hair (bangs; for an animal: a small tuft of fur); the torso (the clothed body from neck to hips, with NO arms, NO sleeves and NO legs).
  Row 2 (6 parts): left upper arm (the sleeve from shoulder to elbow, no cuff); right upper arm; left forearm with its hand (wrist cuff, open hand at the bottom); right forearm with its hand; left leg (ONE trouser leg with its shoe, not a pair of trousers); right leg.
  Row 3 (6 parts): left eye open; right eye open; left eye closed (a curved line); right eye closed; left eyebrow; right eyebrow.
  Row 4 (6 parts): mouths: closed smile; open "A"; "E" showing the teeth; round "O"; big laughing smile; small pressed "M".
  Row 5 (1 part): the whole character assembled from these parts, standing, front view, arms relaxed at the sides, smiling (a reference for the proportions).`;
}

export const PALETTE = { skin: 'ffd8b5', hair: '5b3a29', top: 'ffcf3f', topShade: 'f2b300', pants: '4a78c2', shoes: 'e64b4b', mouth: '9e2f3a', blush: 'ff9aa8', bg: 'e3f1ff' };

const f = (n) => String(Math.round(n * 100) / 100);
const P = (x, y) => `${f(x)}/${f(y)}`;
const deg = (r) => (r * 180) / Math.PI;
const wrap180 = (a) => { let x = ((a + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return x; };

const geo = (p) => { const [x0, y0, x1, y1] = p.box; return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; };
/** Centre and width of a part's outline between two fractions of its height (where the joints are). */
function band(p, from, to) {
  const g = geo(p), ya = g.y0 + from * g.h, yb = g.y0 + to * g.h;
  let lo = Infinity, hi = -Infinity;
  for (const s of p.shapes) if (s.ink) for (const [x, y] of s.pts) if (y >= ya && y <= yb) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  return lo > hi ? { x: g.cx, w: g.w } : { x: (lo + hi) / 2, w: hi - lo };
}
const centroid = (s) => { let x = 0, y = 0; for (const p of s.pts) { x += p[0]; y += p[1]; } return [x / s.pts.length, y / s.pts.length]; };

/**
 * Paint for each region of a part: the sheet's own colour when it was drawn in colour, otherwise a default from the
 * part's role and the region's size and place.
 */
function fillsFor(role, p, colored, bare = false) {
  if (colored) return (s) => (s.ink ? INK : s.color ?? 'ffffff');
  if (bare && BASE_ROLES.includes(role)) return (s) => (s.ink ? INK : PALETTE.skin);
  if (role === 'Top') role = 'Torso';
  if (role.startsWith('Sleeve')) role = 'UpperArm';
  if (role.startsWith('Shoe')) return (s) => (s.ink ? INK : PALETTE.shoes);
  if (role.startsWith('Pants')) return (s) => (s.ink ? INK : PALETTE.pants);
  if (role === 'Dressed') role = 'Reference';
  const g = geo(p);
  const paper = p.shapes.filter((s) => !s.ink);
  const big = paper.reduce((m, s) => (s.area > (m?.area ?? 0) ? s : m), null);
  const pick = new Map();
  const C = PALETTE;
  if (role === 'Head' || role === 'Reference') paper.forEach((s) => pick.set(s, C.skin));
  else if (role === 'HairBack' || role === 'Bangs') paper.forEach((s) => pick.set(s, C.hair));
  else if (role === 'Torso' || role.startsWith('UpperArm')) paper.forEach((s) => pick.set(s, s === big ? C.top : s.area < 0.03 * big.area ? 'ffffff' : C.topShade));
  else if (role.startsWith('Forearm')) {
    const low = paper.filter((s) => s.area >= 0.15 * big.area).sort((a, b) => centroid(b)[1] - centroid(a)[1])[0];
    const rest = paper.filter((s) => s !== low);
    const sleeve = rest.reduce((m, s) => (s.area > (m?.area ?? 0) ? s : m), null);
    paper.forEach((s) => pick.set(s, s === low && paper.length > 1 ? C.skin : s === sleeve || paper.length === 1 ? C.top : C.topShade));
  } else if (role.startsWith('Leg')) {
    const bottom = paper.filter((s) => s !== big && centroid(s)[1] > g.y0 + 0.65 * g.h).sort((a, b) => b.area - a.area);
    paper.forEach((s) => pick.set(s, s === big ? C.pants : s === bottom[0] ? C.shoes : bottom.includes(s) ? 'ffffff' : C.pants));
  } else if (role.startsWith('Mouth')) paper.forEach((s) => pick.set(s, s === big ? C.mouth : 'ffffff'));
  return (s) => pick.get(s) ?? (s.ink ? INK : 'ffffff');
}

/**
 * Two-bone reach: shoulder S, bone lengths a and b, target T, all in board units.
 * Returns world angles for the upper bone and the lower bone relative to it, elbow kept low.
 */
export function reach(S, a, b, T) {
  const dx = T[0] - S[0], dy = T[1] - S[1];
  const D = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, Math.hypot(dx, dy)));
  const base = Math.atan2(dy, dx);
  const k = Math.acos(Math.max(-1, Math.min(1, (a * a + D * D - b * b) / (2 * a * D))));
  const best = [base + k, base - k].map((up) => {
    const E = [S[0] + a * Math.cos(up), S[1] + a * Math.sin(up)];
    return { up, E, low: Math.atan2(T[1] - E[1], T[0] - E[0]) - up };
  }).sort((u, v) => v.E[1] - u.E[1])[0];
  return { upper: deg(best.up), lower: wrap180(deg(best.low)) };
}

/**
 * Build a rigged character from a traced body sheet (or the older dressed sheet) and any clothes sheets.
 * Returns { ok, kind, ops, notes, size }. Each clothes sheet becomes an outfit (outfits[i] or Outfit1, Outfit2...).
 * When the first sheet is neither, ok is false and ops build it as drawn (parts p01, p02, ...).
 */
export function autoRig(t, { name = 'Character', clothes = [], outfits = [] } = {}) {
  const notes = [];
  const title = String(name).replace(/[,;"\n]/g, ' ').trim().slice(0, 40) || 'Character';
  const rowsText = t.rows.join(', ');
  const kind = sheetKind(t);
  const asDrawn = () => {
    const scale = Math.min(1, 900 / t.width);
    return { ok: false, kind, ops: traceOps(t, { scale, name: title }), notes, size: [Math.round(t.width * scale), Math.round(t.height * scale)] };
  };
  if (kind === 'clothes') {
    notes.push('This is a clothes sheet (hair and clothes). Drop the body sheet first, then this one: the clothes go over the body.');
    return asDrawn();
  }
  if (!kind) {
    notes.push(`Found ${t.parts.length} parts (rows of ${rowsText}). A body sheet has 21 parts in rows of 4, 4, 6, 6 and 1; a clothes sheet 10 in rows of 3, 4, 2 and 1. The parts are kept as drawn, numbered in reading order; an agent can still assemble them with ops.`);
    return asDrawn();
  }
  const rows = SHEETS[kind].map((r) => r.length);
  const want = (t.parts.length === rows.reduce((a, b) => a + b) ? rows : rows.slice(0, -1)).join();
  if (t.rows.join() !== want) notes.push(`The rows held ${rowsText} parts instead of ${want.replaceAll(',', ', ')}; the parts were taken in reading order. Check that each part landed in the right place.`);
  const R = rolesOf(t, kind);
  // A body sheet is the bare body: its parts are coat=base, the face coat=skin; clothes come on their own sheets.
  const bare = kind === 'body';
  const coatOf = (role) => (!bare || role === 'Reference' ? '' : BASE_ROLES.includes(role) ? 'coat=base' : 'coat=skin');
  const G = Object.fromEntries(Object.entries(R).map(([k, p]) => [k, geo(p)]));
  for (const k of ['UpperArmL', 'UpperArmR', 'ForearmL', 'ForearmR', 'LegL', 'LegR']) if (G[k].h < G[k].w * 1.15) notes.push(`${k} is not drawn upright; it may sit at an angle.`);

  // Scale: the whole character about 430 units tall on a 500 high board.
  const legH = (G.LegL.h + G.LegR.h) / 2, hH = G.Head.h, wH = G.Head.w, hT = G.Torso.h, wT = G.Torso.w;
  const s = 430 / (0.78 * legH + 0.95 * hT + 1.05 * hH);
  // Arm joints from the drawing: top of the upper arm (shoulder), its bottom (elbow), the forearm's top and its hand.
  const armGeo = {};
  for (const side of ['L', 'R']) {
    const up = R[`UpperArm${side}`], gu = G[`UpperArm${side}`], fo = R[`Forearm${side}`], gf = G[`Forearm${side}`];
    const ut = band(up, 0, 0.12), ub = band(up, 0.88, 1), ft = band(fo, 0, 0.12), fh = band(fo, 0.7, 0.9);
    const J0 = [ut.x, gu.y0 + Math.min(0.5 * ut.w, 0.3 * gu.h)], J1 = [ub.x, gu.y1 - Math.min(0.5 * ub.w, 0.3 * gu.h)];
    const F0 = [ft.x, gf.y0 + Math.min(0.5 * ft.w, 0.3 * gf.h)], F1 = [fh.x, gf.y0 + 0.8 * gf.h];
    armGeo[side] = { gu, gf, ut, J0, F0, Lu: Math.hypot(J1[0] - J0[0], J1[1] - J0[1]) * s, Lf: Math.hypot(F1[0] - F0[0], F1[1] - F0[1]) * s, hand: 0.25 * gf.h * s };
  }
  // Wide enough for the arms held out (Happy, Point) and the head, at most 1200.
  const armReach = Math.max(...Object.values(armGeo).map((g) => g.Lu + g.Lf + g.hand));
  const W = Math.round(Math.min(1200, Math.max(400, wH * s * 2.1, wT * s * 2.8, wT * s + 2 * armReach + 40))), H = 500;
  const bx = W / 2, by = H - 24;
  const rel = (x, y) => [x - bx, y - by];
  const A = [`board:name=${title},size=${W}/${H},bg=${PALETTE.bg}`];
  const piece = (role, opts) => A.push(...partOps(R[role], { name: role, fills: fillsFor(role, R[role], t.colored, bare), ...opts, extra: [opts.extra, coatOf(role)].filter(Boolean).join(',') }));

  // 1. The skeleton first: the human template, then every bone moved onto the joints measured on the drawing.
  const J = {}; // bone -> [from, to] in board pixels
  const legTop = [], legs = {};
  for (const [side, sign] of [['L', -1], ['R', 1]]) {
    const p = R[`Leg${side}`], g = G[`Leg${side}`], top = band(p, 0, 0.12);
    const LJ = [top.x, g.y0 + Math.min(0.25 * top.w, 0.15 * g.h)];
    const hip = [bx + sign * 0.42 * top.w * s, by - (g.y1 - LJ[1]) * s];
    legTop.push(hip[1] - (LJ[1] - g.y0) * s);
    const foot = [hip[0], by - 0.06 * (by - hip[1])], knee = [hip[0], (hip[1] + foot[1]) / 2];
    J[`Hip${side}`] = [hip, knee];
    J[`Knee${side}`] = [knee, foot];
    legs[side] = { p, g, LJ, hip };
  }
  const torsoBottom = Math.min(...legTop) + 0.22 * legH * s;
  const torsoTop = torsoBottom - hT * s;
  const neck = band(R.Head, 0.9, 1);
  const neckPt = [bx, torsoTop + 0.06 * hT * s];
  const fx = (G.Head.cx - neck.x) * s, headTop = -0.95 * hH * s;
  J.Spine = [[bx, (legs.L.hip[1] + legs.R.hip[1]) / 2], neckPt];
  J.Neck = [neckPt, [bx, neckPt[1] + headTop]];
  const arm = {};
  for (const [side, sign] of [['L', -1], ['R', 1]]) {
    const { ut, Lu, Lf } = armGeo[side];
    const shoulder = [bx + sign * (wT / 2 - 0.4 * ut.w) * s, torsoTop + Math.max(0.5 * ut.w * s, 0.1 * hT * s)];
    const rot = 90 - sign * 8, bend = sign * 6;
    const elbow = [shoulder[0] + Lu * Math.cos(rot / 57.29578), shoulder[1] + Lu * Math.sin(rot / 57.29578)];
    const hand = [elbow[0] + Lf * Math.cos((rot + bend) / 57.29578), elbow[1] + Lf * Math.sin((rot + bend) / 57.29578)];
    J[`Shoulder${side}`] = [shoulder, elbow];
    J[`Elbow${side}`] = [elbow, hand];
    arm[side] = { shoulder, Lu, Lf, rot, bend };
  }
  const HT = by - J.Neck[1][1];
  const tpl = template('human');
  const fitted = { ...tpl, bones: tpl.bones.map((b) => ({ ...b, from: J[b.name][0].map((v, i) => (v - [bx, by][i]) / HT), to: J[b.name][1].map((v, i) => (v - [bx, by][i]) / HT) })) };
  const bones = Object.fromEntries(skeletonNodes(fitted, { root: 'Char', at: [bx, by], height: HT }).map((n) => [n.name, n.props]));
  A.push(`skeleton:human,at=${P(bx, by)},height=${f(HT)}`);
  for (const b of tpl.bones) A.push(`set:${b.name},at=${P(bones[b.name].x, bones[b.name].y)},rot=${f(bones[b.name].rotation)},length=${f(bones[b.name].length)}`);
  // The reference picture goes on a layer of its own, above everything, to compare when it is shown.
  if (R.Reference) A.push('layer:Reference,to=front');
  const angle = (name) => Math.atan2(J[name][1][1] - J[name][0][1], J[name][1][0] - J[name][0][0]) * 57.29578;
  const onBone = (name, world, worldRot = 0) => {
    const a = angle(name) / 57.29578, dx = world[0] - J[name][0][0], dy = world[1] - J[name][0][1];
    return { at: [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)], extra: `rot=${f(worldRot - angle(name))}` };
  };
  const rest = { 'Char.y': by };
  for (const b of tpl.bones) { rest[`${b.name}.rotation`] = bones[b.name].rotation; rest[`${b.name}.x`] = bones[b.name].x; rest[`${b.name}.y`] = bones[b.name].y; }

  // 2. Then each drawn part onto its bone. Legs are one drawing each, skinned to the hip and knee bones so they
  //    bend; they sit in the root group next to their bones, on their own layer.
  for (const side of ['L', 'R']) {
    const { p, g, LJ, hip } = legs[side];
    const c = [hip[0] + (g.cx - LJ[0]) * s - bx, hip[1] + (g.cy - LJ[1]) * s - by];
    A.push(...partOps(p, { name: `Leg${side}`, parent: 'Char', at: c, scale: s, extra: [`layer=Leg${side}`, coatOf('LegL')].filter(Boolean).join(','), each: `skin=Hip${side}/Knee${side}`, fills: fillsFor(`Leg${side}`, p, t.colored, bare) }));
  }
  const torso = onBone('Spine', [bx, torsoTop + (hT * s) / 2]);
  piece('Torso', { parent: 'Spine', at: torso.at, scale: s, extra: torso.extra });

  // Head: an upright group on the neck bone; hair and face parts placed by the proportions of the head.
  A.push(`add:group,name=HeadRig,parent=Neck,${onBone('Neck', neckPt).extra}`);
  rest['HeadRig.rotation'] = -angle('Neck');
  rest['HeadRig.x'] = 0;
  const face = (role, x, y, k, extra = '') => piece(role, { parent: 'HeadRig', at: [fx + x, y], scale: s * k, extra });
  if (R.HairBack) face('HairBack', 0, headTop - 0.04 * hH * s + (G.HairBack.h * s) / 2, 1, 'layer=Back');
  face('Head', 0, -0.45 * hH * s, 1);
  for (const [nm, sign] of [['BlushL', -1], ['BlushR', 1]]) A.push(`add:ellipse,name=${nm},parent=HeadRig,at=${P(fx + sign * 0.275 * wH * s, headTop + 0.83 * hH * s)},size=${P(0.13 * wH * s, 0.07 * wH * s)},fill=${PALETTE.blush},opacity=0.55${bare ? ',coat=skin' : ''}`);
  const eyeK = (0.26 * hH) / Math.max(G.EyeL.h, G.EyeR.h);
  const eyeW = ((G.EyeL.w + G.EyeR.w) / 2) * eyeK;
  const eyeY = headTop + 0.69 * hH * s, eyeX = 0.19 * wH * s;
  face('EyeL', -eyeX, eyeY, eyeK);
  face('EyeR', eyeX, eyeY, eyeK);
  face('ShutL', -eyeX, eyeY, eyeW / G.ShutL.w, 'opacity=0');
  face('ShutR', eyeX, eyeY, eyeW / G.ShutR.w, 'opacity=0');
  const mouthK = (0.165 * wH) / G.MouthA.w;
  for (const m of MOUTHS) face(m, 0, headTop + 0.86 * hH * s, mouthK, m === 'MouthRest' ? '' : 'opacity=0');
  if (R.Bangs) face('Bangs', 0, headTop - 0.05 * hH * s + (G.Bangs.h * s) / 2, 1);
  face('BrowL', -eyeX, headTop + 0.45 * hH * s, eyeW / G.BrowL.w);
  face('BrowR', eyeX, headTop + 0.45 * hH * s, eyeW / G.BrowR.w);
  Object.assign(rest, { 'EyeL.x': fx - eyeX, 'EyeR.x': fx + eyeX, 'EyeL.y': eyeY, 'EyeR.y': eyeY, 'BrowL.y': headTop + 0.45 * hH * s, 'BrowR.y': headTop + 0.45 * hH * s });

  // Arms: each piece hangs from its top joint along its bone; the forearm draws over the upper arm.
  for (const side of ['L', 'R']) {
    const { gu, gf, J0, F0 } = armGeo[side];
    piece(`UpperArm${side}`, { parent: `Shoulder${side}`, at: [(gu.cy - J0[1]) * s, -(gu.cx - J0[0]) * s], scale: s, extra: 'rot=-90' });
    piece(`Forearm${side}`, { parent: `Elbow${side}`, at: [(gf.cy - F0[1]) * s, -(gf.cx - F0[0]) * s], scale: s, extra: 'rot=-90' });
  }

  // 3. Clothes over the body, one outfit per clothes sheet. Each piece is scaled to the body part it covers and goes
  //    on the same bones and layer, as coat=clothes: sleeves and trouser legs are skinned like the body's legs.
  const added = [];
  clothes.forEach((c, i) => {
    const outfit = outfits[i] ?? `Outfit${i + 1}`;
    if (sheetKind(c) !== 'clothes') {
      notes.push(`Picture ${i + 2} is not a clothes sheet (${c.parts.length} parts in rows of ${c.rows.join(', ')}; a clothes sheet has 10 parts in rows of 3, 4, 2 and 1). It was left out.`);
      return;
    }
    const crows = CLOTHES_ROWS.map((r) => r.length), cwant = (c.parts.length === 10 ? crows : crows.slice(0, -1)).join();
    if (c.rows.join() !== cwant) notes.push(`Clothes sheet ${outfit}: the rows held ${c.rows.join(', ')} parts instead of ${cwant.replaceAll(',', ', ')}; check each piece.`);
    const C = rolesOf(c, 'clothes');
    const wear = `coat=clothes,outfit=${outfit}`;
    const put = (role, opts) => A.push(...partOps(C[role], { name: `${outfit}${role}`, fills: fillsFor(role, C[role], c.colored), ...opts }));
    const gc = (role) => geo(C[role]);
    let g = gc('HairBack'), k = (wH * s * 0.9) / g.w; // back hair a little narrower than the head with its ears
    put('HairBack', { parent: 'HeadRig', at: [fx, headTop - 0.05 * hH * s + (g.h * k) / 2], scale: k, extra: `layer=Back,${wear}` });
    g = gc('Bangs'); k = (wH * s * 0.95) / g.w;
    put('Bangs', { parent: 'HeadRig', at: [fx, headTop - 0.06 * hH * s + (g.h * k) / 2], scale: k, extra: wear });
    g = gc('Top');
    const tb = band(C.Top, 0, 0.12);
    k = (wT * s * 1.07) / g.w;
    const top = onBone('Spine', [bx + (g.cx - tb.x) * k, torsoTop - 0.03 * hT * s + (g.h * k) / 2]);
    put('Top', { parent: 'Spine', at: top.at, scale: k, extra: `${top.extra},${wear}` });
    for (const side of ['L', 'R']) {
      // A sleeve hangs from the shoulder along the arm, a trouser leg from the hip; both bend with their bones.
      g = gc(`Sleeve${side}`);
      const st = band(C[`Sleeve${side}`], 0, 0.12), SJ = [st.x, g.y0 + Math.min(0.5 * st.w, 0.3 * g.h)];
      k = (armGeo[side].ut.w * s * 1.15) / st.w;
      const a = (arm[side].rot - 90) / 57.29578, d = [(g.cx - SJ[0]) * k, (g.cy - SJ[1]) * k], sh = arm[side].shoulder;
      put(`Sleeve${side}`, { parent: 'Char', at: [sh[0] + d[0] * Math.cos(a) - d[1] * Math.sin(a) - bx, sh[1] + d[0] * Math.sin(a) + d[1] * Math.cos(a) - by], scale: k, extra: `rot=${f(arm[side].rot - 90)},layer=Arm${side},${wear}`, each: `skin=Shoulder${side}/Elbow${side}` });
      const leg = legs[side];
      g = gc(`Pants${side}`);
      const pt = band(C[`Pants${side}`], 0, 0.12), PJ = [pt.x, g.y0 + Math.min(0.25 * pt.w, 0.15 * g.h)];
      k = (band(leg.p, 0, 0.12).w * s * 1.12) / pt.w;
      put(`Pants${side}`, { parent: 'Char', at: [leg.hip[0] + (g.cx - PJ[0]) * k - bx, leg.hip[1] + (g.cy - PJ[1]) * k - by], scale: k, extra: `layer=Leg${side},${wear}`, each: `skin=Hip${side}/Knee${side}` });
      g = gc(`Shoe${side}`);
      const foot = band(leg.p, 0.8, 1);
      k = (foot.w * s * 1.2) / g.w;
      const shoe = onBone(`Knee${side}`, [leg.hip[0] + (foot.x - leg.LJ[0]) * s, by - (g.h * k) / 2]);
      put(`Shoe${side}`, { parent: `Knee${side}`, at: shoe.at, scale: k, extra: `${shoe.extra},${wear}` });
    }
    if (C.Dressed) {
      g = gc('Dressed');
      k = (by - (neckPt[1] + headTop - 0.05 * hH * s)) / g.h;
      put('Dressed', { at: [bx, by - (g.h * k) / 2], scale: k, extra: `visible=0,opacity=0.45,layer=Reference,outfit=${outfit}` });
    }
    added.push(outfit);
  });
  if (added.length) A.push(`wear:${added[0]}`);

  // The left hand to the chin, for Think: world angles from the reach, turned into the bones' own frames.
  const chin = [bx + fx + 0.06 * wH * s, neckPt[1] + headTop + 0.97 * hH * s];
  const reachL = reach(arm.L.shoulder, arm.L.Lu, arm.L.Lf, chin);
  const think = { upper: reachL.upper - angle('ShoulderL'), lower: reachL.lower - arm.L.bend };

  // The whole character as drawn, at the same height and in front, hidden: set:Reference,visible=1 to compare.
  if (R.Reference) {
    const top = neckPt[1] + headTop - 0.05 * hH * s;
    const k = (by - top) / G.Reference.h;
    A.push(...partOps(R.Reference, { name: 'Reference', at: [bx, by - (G.Reference.h * k) / 2], scale: k, extra: 'visible=0,opacity=0.45,layer=Reference', fills: fillsFor('Reference', R.Reference, t.colored, bare) }));
  }
  const motion = motionOps(rest, { think });
  return { ok: true, kind, outfits: added, ops: [...A, ...motion].join('\n'), notes, size: [W, H] };
}

/** The animations and the state machine, as changes from the rest pose. */
function motionOps(rest, { think }) {
  const M = [];
  const anim = (n, dur, loop) => M.push(`anim:${n},dur=${dur},loop=${loop}`);
  const kd = (a, prop, ks) => M.push(`key:${a},${prop},${ks.map(([t, d, e]) => `${t}=${f((rest[prop] ?? 0) + d)}${e ? '~' + e : ''}`).join(',')}`);
  const k = (a, prop, s) => M.push(`key:${a},${prop},${s}`);
  const mouth = (a, which, end) => {
    for (const m of MOUTHS) {
      const on = +(m === which), back = +(m === 'MouthRest');
      k(a, `${m}.opacity`, end ? `0=${on},${f(end - 0.1)}=${on},${end}=${back}` : `0=${on}`);
    }
  };
  const eyesShut = (a, end) => {
    for (const e of ['EyeL', 'EyeR']) k(a, `${e}.opacity`, `0=0,${f(end - 0.1)}=0,${end}=1`);
    for (const e of ['ShutL', 'ShutR']) k(a, `${e}.opacity`, `0=1,${f(end - 0.1)}=1,${end}=0`);
  };
  const thinkUp = wrap180(think.upper), thinkLow = think.lower;

  anim('Idle', 3, 'loop');
  kd('Idle', 'HeadRig.rotation', [[0, -2], [1.5, 2], [3, -2]]);
  kd('Idle', 'HeadRig.x', [[0, 0], [0.75, -2.5], [1.5, 0], [2.25, -2.5], [3, 0]]); // the neck bone points up: x is up
  k('Idle', 'Torso.scale_y', '0=1,1.5=1.02,3=1');
  kd('Idle', 'ShoulderL.rotation', [[0, 0], [1.5, -3], [3, 0]]);
  kd('Idle', 'ShoulderR.rotation', [[0, 0], [1.5, 3], [3, 0]]);

  anim('Blink', 4, 'loop');
  for (const e of ['EyeL', 'EyeR']) k('Blink', `${e}.opacity`, '0=1,3.7=1,3.72=0,3.86=0,3.88=1');
  for (const e of ['ShutL', 'ShutR']) k('Blink', `${e}.opacity`, '0=0,3.7=0,3.72=1,3.86=1,3.88=0');

  anim('Talk', 0.64, 'loop');
  k('Talk', 'MouthA.opacity', '0=1,0.15=1,0.16=0,0.63=0,0.64=1');
  k('Talk', 'MouthO.opacity', '0=0,0.15=0,0.16=1,0.31=1,0.32=0');
  k('Talk', 'MouthE.opacity', '0=0,0.31=0,0.32=1,0.47=1,0.48=0');
  k('Talk', 'MouthRest.opacity', '0=0,0.47=0,0.48=1,0.63=1,0.64=0');
  for (const m of ['MouthSmile', 'MouthM']) k('Talk', `${m}.opacity`, '0=0');

  anim('Wave', 1.8, 'once');
  kd('Wave', 'ShoulderR.rotation', [[0, 0], [0.25, -102, 'out'], [1.5, -102], [1.8, 0, 'inout']]);
  kd('Wave', 'ElbowR.rotation', [[0, 0], [0.25, -36], [0.45, 4], [0.65, -36], [0.85, 4], [1.05, -36], [1.25, 4], [1.5, -16], [1.8, 0]]);
  kd('Wave', 'HeadRig.rotation', [[0, 0], [0.3, 5], [1.5, 5], [1.8, 0]]);
  M.push('event:Wave,at=0.25,name=hello');

  anim('Happy', 1.2, 'once');
  kd('Happy', 'Char.y', [[0, 0], [0.25, -36, 'out'], [0.5, 0, 'in'], [0.65, -10, 'out'], [0.8, 0, 'in']]);
  k('Happy', 'Char.scale_y', '0=1,0.08=0.9,0.2=1.05,0.5=1,0.55=0.94,0.7=1');
  kd('Happy', 'ShoulderL.rotation', [[0, 0], [0.2, 91, 'out'], [1, 91], [1.2, 0]]);
  kd('Happy', 'ShoulderR.rotation', [[0, 0], [0.2, -91, 'out'], [1, -91], [1.2, 0]]);
  kd('Happy', 'ElbowL.rotation', [[0, 0], [0.2, 24], [0.45, 39], [0.7, 24], [1, 39], [1.2, 0]]);
  kd('Happy', 'ElbowR.rotation', [[0, 0], [0.2, -24], [0.45, -39], [0.7, -24], [1, -39], [1.2, 0]]);
  mouth('Happy', 'MouthSmile', 1.2);
  eyesShut('Happy', 1.2);
  M.push('event:Happy,at=0,name=yay');

  anim('Walk', 0.8, 'loop');
  kd('Walk', 'HipL.y', [[0, 0], [0.2, -8, 'out'], [0.4, 0, 'in'], [0.8, 0]]);
  kd('Walk', 'HipR.y', [[0, 0], [0.4, 0], [0.6, -8, 'out'], [0.8, 0, 'in']]);
  // The lifted leg bends at the knee: the leg drawing is skinned to the hip and knee bones.
  kd('Walk', 'HipL.rotation', [[0, 0], [0.2, 14], [0.4, 0], [0.8, 0]]);
  kd('Walk', 'HipR.rotation', [[0, 0], [0.4, 0], [0.6, -14], [0.8, 0]]);
  kd('Walk', 'KneeL.rotation', [[0, 0], [0.2, -28], [0.4, 0], [0.8, 0]]);
  kd('Walk', 'KneeR.rotation', [[0, 0], [0.4, 0], [0.6, 28], [0.8, 0]]);
  kd('Walk', 'Char.y', [[0, 0], [0.2, -4, 'out'], [0.4, 0, 'in'], [0.6, -4, 'out'], [0.8, 0, 'in']]);
  kd('Walk', 'ShoulderL.rotation', [[0, -10], [0.4, 10], [0.8, -10]]);
  kd('Walk', 'ShoulderR.rotation', [[0, -10], [0.4, 10], [0.8, -10]]);
  kd('Walk', 'HeadRig.rotation', [[0, -2], [0.4, 2], [0.8, -2]]);

  anim('Dance', 1, 'loop');
  k('Dance', 'Char.rotation', '0=-5,0.5=5,1=-5');
  kd('Dance', 'Char.y', [[0, 0], [0.25, -10, 'out'], [0.5, 0, 'in'], [0.75, -10, 'out'], [1, 0, 'in']]);
  kd('Dance', 'ShoulderL.rotation', [[0, 120], [0.5, 15], [1, 120]]);
  kd('Dance', 'ShoulderR.rotation', [[0, -15], [0.5, -120], [1, -15]]);
  kd('Dance', 'ElbowL.rotation', [[0, 30], [0.5, 0], [1, 30]]);
  kd('Dance', 'ElbowR.rotation', [[0, 0], [0.5, -30], [1, 0]]);
  kd('Dance', 'HeadRig.rotation', [[0, 6], [0.5, -6], [1, 6]]);
  kd('Dance', 'HipL.y', [[0, 0], [0.25, -6], [0.5, 0], [1, 0]]);
  kd('Dance', 'HipR.y', [[0, 0], [0.5, 0], [0.75, -6], [1, 0]]);
  mouth('Dance', 'MouthSmile');

  anim('Think', 3, 'loop');
  kd('Think', 'ShoulderL.rotation', [[0, thinkUp], [1.5, thinkUp + 3], [3, thinkUp]]);
  kd('Think', 'ElbowL.rotation', [[0, thinkLow], [1.5, thinkLow - 3], [3, thinkLow]]);
  kd('Think', 'HeadRig.rotation', [[0, 5], [1.5, 7], [3, 5]]);
  for (const e of ['EyeL', 'EyeR']) { kd('Think', `${e}.y`, [[0, -4]]); kd('Think', `${e}.x`, [[0, 4]]); }
  mouth('Think', 'MouthM');

  anim('Point', 2, 'loop');
  kd('Point', 'ShoulderR.rotation', [[0, -94], [1, -97], [2, -94]]);
  kd('Point', 'ElbowR.rotation', [[0, -6]]);
  kd('Point', 'HeadRig.rotation', [[0, -4]]);
  for (const e of ['EyeL', 'EyeR']) kd('Point', `${e}.x`, [[0, 5]]);
  mouth('Point', 'MouthSmile');

  anim('Surprise', 1, 'once');
  kd('Surprise', 'Char.y', [[0, 0], [0.15, -14, 'out'], [0.35, 0, 'in']]);
  for (const e of ['EyeL', 'EyeR']) for (const ax of ['scale_x', 'scale_y']) k('Surprise', `${e}.${ax}`, '0=1,0.15=1.2,0.85=1.2,1=1');
  kd('Surprise', 'BrowL.y', [[0, 0], [0.15, -8], [0.85, -8], [1, 0]]);
  kd('Surprise', 'BrowR.y', [[0, 0], [0.15, -8], [0.85, -8], [1, 0]]);
  kd('Surprise', 'ShoulderL.rotation', [[0, 0], [0.15, 45, 'out'], [0.85, 45], [1, 0]]);
  kd('Surprise', 'ShoulderR.rotation', [[0, 0], [0.15, -45, 'out'], [0.85, -45], [1, 0]]);
  mouth('Surprise', 'MouthO', 1);
  M.push('event:Surprise,at=0,name=oh');

  M.push('machine:Main');
  for (const [n, t] of [['talk', 'bool'], ['walk', 'bool'], ['dance', 'bool'], ['think', 'bool'], ['point', 'bool'], ['wave', 'trigger'], ['happy', 'trigger'], ['surprise', 'trigger'], ['lookX', 'number'], ['lookY', 'number']]) M.push(`input:Main,${n},type=${t}`);
  M.push('state:Main,Idle,anim=Idle,layer=body');
  for (const [st, a, inp] of [['Walking', 'Walk', 'walk'], ['Dancing', 'Dance', 'dance'], ['Thinking', 'Think', 'think'], ['Pointing', 'Point', 'point']]) {
    M.push(`state:Main,${st},anim=${a},layer=body`);
    M.push(`go:Main,Idle>${st},when=${inp},fade=0.25`);
    M.push(`go:Main,${st}>Idle,when=!${inp},fade=0.3`);
  }
  M.push('state:Main,Blinking,anim=Blink,layer=eyes');
  M.push('state:Main,Quiet,layer=mouth', 'state:Main,Talking,anim=Talk,layer=mouth', 'go:Main,Quiet>Talking,when=talk', 'go:Main,Talking>Quiet,when=!talk');
  M.push('state:Main,Rest,layer=arm', 'state:Main,Waving,anim=Wave,layer=arm', 'go:Main,Rest>Waving,when=wave', 'go:Main,Waving>Rest,fade=0.2');
  M.push('state:Main,Calm,layer=fun', 'state:Main,Joy,anim=Happy,layer=fun', 'state:Main,Shocked,anim=Surprise,layer=fun');
  M.push('go:Main,Calm>Joy,when=happy', 'go:Main,Joy>Calm,fade=0.1', 'go:Main,Calm>Shocked,when=surprise', 'go:Main,Shocked>Calm,fade=0.1');
  M.push('on:Char,enter,fire=wave', 'on:Char,click,fire=happy', 'on:board,move,follow=lookX/lookY');
  for (const e of ['EyeL', 'EyeR']) M.push(`bind:${e}.x,input=lookX,from=-1/1,to=-5/5,mode=add`, `bind:${e}.y,input=lookY,from=-1/1,to=-3/3,mode=add`);
  M.push('bind:HeadRig.rotation,input=lookX,from=-1/1,to=-5/5,mode=add');
  return M;
}
