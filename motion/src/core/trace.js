// Line art to vector parts. An image model draws a "coloring book" parts sheet (dark closed lines on a light
// background, every part apart from the others); this turns it into paths an agent can name, colour and rig with
// ordinary ops.
//
// Every ink blob and every paper region is traced by its outer edge only. Drawn in nesting order (an outline, the
// paper inside it, the ink inside that, ...) the outer edges rebuild the picture, so no path needs holes.
// Ink is 8-connected and paper 4-connected: the pair for which inside and outside are always well defined.
// Pure functions over pixels, so the same code runs on canvas pixels in the browser and on decoded pixels in Node.

export const TRACE = {
  threshold: 150, // line art: darker than this is ink (0..255)
  inkDark: 72, // coloured sheets: ink is darker than this
  inkChroma: 40, // ... and greyer than this (dark brown hair stays a fill); anything darker than 35 is ink
  colouredShare: 0.04, // more clearly coloured pixels than this share: a coloured sheet
  minInk: 12, // ink specks smaller than this (px) are noise
  minPaper: 30, // paper pockets smaller than this become ink
  gap: 6, // ink blobs closer than this (px) belong to one part (an eye and its lid line)
  speck: 0.02, // a part with less ink than this share of the median part is a speck
  epsilon: 0.8, // how far (px) a simplified outline may stray from the traced one
  maxPts: 400,
};

/** RGBA, RGB, grey or grey+alpha pixels -> RGB on white (transparent counts as paper), brightness and colourfulness. */
function pixels({ width: W, height: H, data, channels }) {
  const n = W * H, ch = channels ?? Math.round(data.length / n);
  const rgb = new Uint8Array(n * 3), lum = new Uint8Array(n), chroma = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += ch) {
    let r = data[j], g = ch >= 3 ? data[j + 1] : r, b = ch >= 3 ? data[j + 2] : r;
    if (ch === 2 || ch === 4) { const a = data[j + ch - 1] / 255; r = r * a + 255 * (1 - a); g = g * a + 255 * (1 - a); b = b * a + 255 * (1 - a); }
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b;
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    chroma[i] = Math.max(r, g, b) - Math.min(r, g, b);
  }
  return { rgb, lum, chroma };
}
const hex = (r, g, b) => (Math.min(r, g, b) >= 235 ? 'ffffff' : [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''));

/** Connected components of a 0/1 mask. A component's parent is the one around it (the pixel above its first). */
function label(mask, W, H) {
  const n = W * H, lab = new Int32Array(n).fill(-1), stack = new Int32Array(n), comps = [];
  for (let s = 0; s < n; s++) {
    if (lab[s] !== -1) continue;
    const ink = mask[s], id = comps.length;
    let top = 0, area = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
    lab[s] = id;
    stack[top++] = s;
    while (top) {
      const p = stack[--top], x = p % W, y = (p - x) / W;
      area++;
      if (x < x0) x0 = x;
      if (x >= x1) x1 = x + 1;
      if (y < y0) y0 = y;
      if (y >= y1) y1 = y + 1;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || (!ink && dx && dy)) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= W) continue;
          const q = yy * W + xx;
          if (lab[q] === -1 && mask[q] === ink) { lab[q] = id; stack[top++] = q; }
        }
      }
    }
    comps.push({ id, ink: ink === 1, area, start: s, box: [x0, y0, x1, y1], parent: s >= W ? lab[s - W] : -1 });
  }
  return { lab, comps };
}

function dilate(mask, W, H, r) {
  const a = new Uint8Array(W * H), b = new Uint8Array(W * H);
  const pre = new Int32Array(Math.max(W, H) + 1);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) pre[x + 1] = pre[x] + mask[y * W + x];
    for (let x = 0; x < W; x++) a[y * W + x] = pre[Math.min(W, x + r + 1)] - pre[Math.max(0, x - r)] > 0 ? 1 : 0;
  }
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) pre[y + 1] = pre[y] + a[y * W + x];
    for (let y = 0; y < H; y++) b[y * W + x] = pre[Math.min(H, y + r + 1)] - pre[Math.max(0, y - r)] > 0 ? 1 : 0;
  }
  return b;
}

/** Chamfer distance from each pixel to the edge of its own component: where to write a label, how thick a line is. */
function depthMap(lab, W, H) {
  const n = W * H, d = new Float32Array(n), D = Math.SQRT2;
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      const l = lab[i];
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1 || lab[i - 1] !== l || lab[i + 1] !== l || lab[i - W] !== l || lab[i + W] !== l;
      d[i] = edge ? 1 : 1e9;
    }
  }
  const relax = (i, j, w) => { if (lab[j] === lab[i] && d[j] + w < d[i]) d[i] = d[j] + w; };
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      relax(i, i - 1, 1); relax(i, i - W, 1); relax(i, i - W - 1, D); relax(i, i - W + 1, D);
    }
  }
  for (let y = H - 2; y > 0; y--) {
    for (let x = W - 2; x > 0; x--) {
      const i = y * W + x;
      relax(i, i + 1, 1); relax(i, i + W, 1); relax(i, i + W + 1, D); relax(i, i + W - 1, D);
    }
  }
  return d;
}

// Directions right, down, left, up (y grows down). Walking with the component on the right hand side.
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

/** The outer edge of one component, as the corners of the pixel cracks it follows. */
function crack(lab, W, H, id, start, eight) {
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && lab[y * W + x] === id;
  const sx = start % W, sy = (start - sx) / W;
  let x = sx, y = sy, d = 0;
  const pts = [];
  do {
    pts.push([x, y]);
    x += DX[d];
    y += DY[d];
    const nx = -DY[d], ny = DX[d]; // right hand normal
    const R = inside(Math.floor(x + 0.5 * DX[d] + 0.5 * nx), Math.floor(y + 0.5 * DY[d] + 0.5 * ny));
    const L = inside(Math.floor(x + 0.5 * DX[d] - 0.5 * nx), Math.floor(y + 0.5 * DY[d] - 0.5 * ny));
    if (L && (R || eight)) d = (d + 3) % 4; // turn left
    else if (!R) d = (d + 1) % 4; // turn right
  } while (x !== sx || y !== sy || d !== 0);
  return pts;
}

function dp(pts, eps) {
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let far = -1, fd = eps;
    for (let i = a + 1; i < b; i++) {
      const dd = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
      if (dd > fd) { fd = dd; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** A closed outline with fewer points: midpoints of the cracks (no stair steps), then Douglas-Peucker. */
function simplify(cracks, eps, max) {
  const n = cracks.length;
  const mid = cracks.map((p, i) => [(p[0] + cracks[(i + 1) % n][0]) / 2, (p[1] + cracks[(i + 1) % n][1]) / 2]);
  if (mid.length < 6) return mid;
  let far = 0, fd = -1;
  for (let i = 1; i < mid.length; i++) {
    const dd = (mid[i][0] - mid[0][0]) ** 2 + (mid[i][1] - mid[0][1]) ** 2;
    if (dd > fd) { fd = dd; far = i; }
  }
  for (let e = eps; ; e *= 1.4) {
    const a = dp(mid.slice(0, far + 1), e), b = dp([...mid.slice(far), mid[0]], e);
    const out = [...a.slice(0, -1), ...b.slice(0, -1)];
    if (out.length <= max) return out;
  }
}

/**
 * Trace a parts sheet. img = { width, height, data, channels? }.
 * Returns { width, height, parts: [{ name, box, shapes: [{ name, ink, area, at, thick, pts }] }], ink_width }
 * in image pixels. Parts are numbered in reading order (rows, then left to right); shapes in drawing order.
 */
export function traceLineArt(img, options = {}) {
  const o = { ...TRACE, ...options };
  const W = img.width, H = img.height;
  // Bigger pictures have wider gaps between an eye and its lid line.
  if (options.gap === undefined) o.gap = Math.max(TRACE.gap, Math.round(Math.max(W, H) * 0.004));
  const px = pixels(img);
  let coloredPx = 0;
  for (let i = 0; i < px.lum.length; i += 7) if (px.chroma[i] > 60 && px.lum[i] < 245) coloredPx++;
  const colored = coloredPx / Math.ceil(px.lum.length / 7) > o.colouredShare;
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < mask.length; i++) mask[i] = (colored ? px.lum[i] < 35 || (px.lum[i] < o.inkDark && px.chroma[i] < o.inkChroma) : px.lum[i] < o.threshold) ? 1 : 0;

  let { lab, comps } = label(mask, W, H);
  let changed = false;
  for (let i = 0; i < mask.length; i++) if (comps[lab[i]].ink && comps[lab[i]].area < o.minInk) { mask[i] = 0; changed = true; }
  if (changed) ({ lab, comps } = label(mask, W, H));
  const onEdge = (c) => c.box[0] === 0 || c.box[1] === 0 || c.box[2] === W || c.box[3] === H;
  changed = false;
  for (let i = 0; i < mask.length; i++) {
    const c = comps[lab[i]];
    if (!c.ink && c.area < o.minPaper && !onEdge(c)) { mask[i] = 1; changed = true; }
  }
  if (changed) ({ lab, comps } = label(mask, W, H));

  // Background: paper touching the border. Ink right inside it starts a part; nearby ink joins the same part.
  const bg = new Set(comps.filter((c) => !c.ink && onEdge(c)).map((c) => c.id));
  const groups = label(dilate(mask, W, H, Math.max(0, Math.round(o.gap / 2))), W, H).lab;
  const partOf = new Int32Array(comps.length).fill(-1);
  for (const c of comps) {
    if (bg.has(c.id)) continue;
    if (c.ink && (c.parent < 0 || bg.has(c.parent))) partOf[c.id] = groups[c.start];
    else if (c.parent >= 0) partOf[c.id] = partOf[c.parent];
  }

  const depth = depthMap(lab, W, H);
  // The colour of each region: the average away from its edges (anti-aliasing), or of all its pixels if it is thin.
  const sum = new Float64Array(comps.length * 8);
  for (let i = 0; i < depth.length; i++) {
    const k = lab[i] * 8, deep = depth[i] >= 2.5 ? 0 : 4;
    sum[k + deep] += px.rgb[i * 3]; sum[k + deep + 1] += px.rgb[i * 3 + 1]; sum[k + deep + 2] += px.rgb[i * 3 + 2]; sum[k + deep + 3]++;
  }
  const colorOf = (id) => {
    const k = id * 8 + (sum[id * 8 + 3] >= 4 ? 0 : 4), n = sum[k + 3] || 1;
    return hex(sum[k] / n, sum[k + 1] / n, sum[k + 2] / n);
  };
  const at = new Map();
  for (let i = 0; i < depth.length; i++) {
    const id = lab[i];
    const best = at.get(id);
    if (!best || depth[i] > best[2]) at.set(id, [i % W, Math.floor(i / W), depth[i]]);
  }

  const byGroup = new Map();
  for (const c of comps) {
    const gid = partOf[c.id];
    if (gid < 0) continue;
    if (!byGroup.has(gid)) byGroup.set(gid, []);
    byGroup.get(gid).push(c);
  }

  // Drawing order inside a part: parents before children (component ids already follow that order).
  let parts = [...byGroup.values()].map((cs) => {
    const box = [W, H, 0, 0];
    for (const c of cs) {
      box[0] = Math.min(box[0], c.box[0]); box[1] = Math.min(box[1], c.box[1]);
      box[2] = Math.max(box[2], c.box[2]); box[3] = Math.max(box[3], c.box[3]);
    }
    return { box, comps: cs.sort((a, b) => a.id - b.id) };
  });

  // Specks next to a part (lash dots under an eye, sparkles) join that part; lone specks far from everything go.
  const inkOf = (p) => p.comps.reduce((a, c) => a + (c.ink ? c.area : 0), 0);
  const sizes = parts.map(inkOf).sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length / 2)] ?? 0;
  const isSpeck = (p) => inkOf(p) < o.speck * median;
  const keep = parts.filter((p) => !isSpeck(p));
  let merged = 0;
  for (const p of parts.filter(isSpeck)) {
    const gapTo = (q) => Math.hypot(Math.max(0, q.box[0] - p.box[2], p.box[0] - q.box[2]), Math.max(0, q.box[1] - p.box[3], p.box[1] - q.box[3]));
    const near = keep.reduce((best, q) => (!best || gapTo(q) < gapTo(best) ? q : best), null);
    if (!near || gapTo(near) > 0.05 * Math.max(W, H)) continue;
    near.comps.push(...p.comps);
    near.comps.sort((a, b) => a.id - b.id);
    near.box = [Math.min(near.box[0], p.box[0]), Math.min(near.box[1], p.box[1]), Math.max(near.box[2], p.box[2]), Math.max(near.box[3], p.box[3])];
    merged++;
  }
  parts = keep;

  // Reading order: rows of parts that overlap vertically, top to bottom, then left to right.
  parts.sort((a, b) => a.box[1] - b.box[1]);
  const rows = [];
  for (const p of parts) {
    const h = p.box[3] - p.box[1];
    const row = rows.find((r) => Math.min(r.y1, p.box[3]) - Math.max(r.y0, p.box[1]) > 0.4 * Math.min(h, r.y1 - r.y0));
    if (row) { row.parts.push(p); row.y0 = Math.min(row.y0, p.box[1]); row.y1 = Math.max(row.y1, p.box[3]); }
    else rows.push({ y0: p.box[1], y1: p.box[3], parts: [p] });
  }
  rows.sort((a, b) => a.y0 - b.y0);
  parts = rows.flatMap((r) => r.parts.sort((a, b) => a.box[0] - b.box[0]));

  const rowOf = new Map();
  rows.forEach((r, ri) => r.parts.forEach((p) => rowOf.set(p, ri)));
  const pad = String(parts.length).length < 2 ? 2 : String(parts.length).length;
  const inkThick = [];
  const out = parts.map((p, pi) => {
    const name = `p${String(pi + 1).padStart(pad, '0')}`;
    let k = 0;
    const shapes = p.comps.map((c) => {
      const [ax, ay, r] = at.get(c.id);
      if (c.ink) inkThick.push(r * 2);
      return {
        name: `${name}_${++k}`,
        ink: c.ink,
        color: colorOf(c.id),
        area: c.area,
        at: [ax + 0.5, ay + 0.5],
        thick: Math.round(r * 2),
        pts: simplify(crack(lab, W, H, c.id, c.start, c.ink), o.epsilon, o.maxPts),
      };
    });
    return { name, row: rowOf.get(p), box: p.box, shapes };
  });
  inkThick.sort((a, b) => a - b);
  return { width: W, height: H, colored, rows: rows.map((r) => r.parts.length), merged, parts: out, ink_width: inkThick.length ? inkThick[Math.floor(inkThick.length / 2)] : 0 };
}

export const INK = '222222';
const r1 = (v) => Math.round(v * 10) / 10;

/**
 * Ops for one traced part: a group (name, parent, at, extra params) and its shapes as paths around the centre of
 * the part's box, scaled. fills(shape, index) gives a shape's paint; ink stays dark by default.
 */
export function partOps(p, { name = p.name, parent = null, at = [0, 0], scale = 1, extra = '', each = '', fills = null } = {}) {
  const cx = (p.box[0] + p.box[2]) / 2, cy = (p.box[1] + p.box[3]) / 2;
  const ops = [`add:group,name=${name}${parent ? `,parent=${parent}` : ''},at=${r1(at[0])}/${r1(at[1])}${extra ? ',' + extra : ''}`];
  p.shapes.forEach((s, i) => {
    const pts = s.pts.map(([x, y]) => `${r1((x - cx) * scale)}/${r1((y - cy) * scale)}`).join('|');
    ops.push(`add:path,name=${name}_${i + 1},parent=${name},pts=${pts},fill=${(fills && fills(s, i)) || (s.ink ? INK : 'ffffff')}${each ? ',' + each : ''}`);
  });
  return ops;
}

/** Ops that build the traced sheet as it was drawn: one group per part, numbered in reading order. */
export function traceOps(t, { scale = 1, name = 'Parts' } = {}) {
  const ops = [`board:name=${name},size=${Math.round(t.width * scale)}/${Math.round(t.height * scale)},bg=ffffff`];
  for (const p of t.parts) ops.push(...partOps(p, { at: [((p.box[0] + p.box[2]) / 2) * scale, ((p.box[1] + p.box[3]) / 2) * scale], scale }));
  return ops.join('\n');
}
