// Technical drawings as SVG strings: a plan per floor and the front elevation. Pure functions, shared by the server
// (pages that work without JavaScript) and the browser (pasted plans kept in localStorage).
import { OPTIONS, ROOFS, ROOMS, WALLS, WALL_T, floorWalls, fmt, stairFlights } from './core.js';
import { roofShape } from './roof.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const INK = '#23262d', SOFT = '#7d8490';

/** Plan of one floor. The street is at the bottom, as on most Vietnamese drawings. */
export function floorPlanSvg(plan, index, { width = 640 } = {}) {
  const [lotW, lotD] = plan.lot;
  const pad = { l: 58, r: 58, t: 46, b: 74 };
  const s = Math.min((width - pad.l - pad.r) / lotW, 900 / lotD, 60);
  const W = Math.round(lotW * s + pad.l + pad.r), H = Math.round(lotD * s + pad.t + pad.b);
  const X = (x) => +(pad.l + x * s).toFixed(1), Y = (y) => +(pad.t + (lotD - y) * s).toFixed(1);
  const rooms = plan.floors[index];
  const walls = floorWalls(plan, index);
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="plan-svg" role="img" aria-label="Mặt bằng tầng ${index + 1}" font-family="Segoe UI, Arial, sans-serif">`);
  out.push(`<rect width="${W}" height="${H}" fill="#fbfaf7"/>`);
  out.push(`<rect x="${X(0)}" y="${Y(lotD)}" width="${(lotW * s).toFixed(1)}" height="${(lotD * s).toFixed(1)}" fill="none" stroke="${SOFT}" stroke-dasharray="6 5" stroke-width="1"/>`);
  for (const r of rooms) {
    out.push(`<rect x="${X(r.x)}" y="${Y(r.y + r.d)}" width="${(r.w * s).toFixed(1)}" height="${(r.d * s).toFixed(1)}" fill="${ROOMS[r.code].color}" opacity="0.75"/>`);
  }
  // Stairs: treads of each flight (straight or U, as the 3D view builds them), an arrow up each flight.
  for (const r of rooms.filter((x) => x.code === 'stairs')) {
    const st = stairFlights(r, plan.height, plan.stair_type);
    for (const f of st.flights) {
      const n = Math.max(3, Math.round(st.steps * (f.to - f.from)));
      for (let i = 0; i <= n; i++) {
        const y = f.y + (f.d * i) / n;
        out.push(`<line x1="${X(f.x)}" y1="${Y(y)}" x2="${X(f.x + f.w)}" y2="${Y(y)}" stroke="${SOFT}" stroke-width="0.8"/>`);
      }
      const [y0, y1] = f.up > 0 ? [f.y + 0.2, f.y + f.d - 0.2] : [f.y + f.d - 0.2, f.y + 0.2];
      out.push(`<line x1="${X(f.x + f.w / 2)}" y1="${Y(y0)}" x2="${X(f.x + f.w / 2)}" y2="${Y(y1)}" stroke="${INK}" stroke-width="1.2" marker-end="url(#arrow${index})"/>`);
    }
    if (st.landing) out.push(`<rect x="${X(st.landing.x)}" y="${Y(st.landing.y + st.landing.d)}" width="${(st.landing.w * s).toFixed(1)}" height="${(st.landing.d * s).toFixed(1)}" fill="none" stroke="${SOFT}" stroke-width="0.8"/>`);
    const f0 = st.flights[0];
    out.push(`<text x="${X(f0.x + f0.w / 2)}" y="${Y(f0.y) + 13}" font-size="10" text-anchor="middle" fill="${INK}">LÊN</text>`);
  }
  // Lift: the shaft drawn with its cross.
  for (const r of rooms.filter((x) => x.code === 'elevator')) out.push(`<path d="M ${X(r.x + 0.15)} ${Y(r.y + 0.15)} L ${X(r.x + r.w - 0.15)} ${Y(r.y + r.d - 0.15)} M ${X(r.x + r.w - 0.15)} ${Y(r.y + 0.15)} L ${X(r.x + 0.15)} ${Y(r.y + r.d - 0.15)}" stroke="${SOFT}" stroke-width="0.8" fill="none"/>`);
  // Walls with their openings left out, then door swings and window marks.
  for (const w of walls) {
    const t = (w.outer ? (plan.wallT ?? WALL_T).outer : (plan.wallT ?? WALL_T).inner) * s;
    const L = w.length, ops = [...w.openings].sort((a, b) => a.at - b.at);
    const pt = (u) => (w.horizontal ? [w.x1 + u, w.y1] : [w.x1, w.y1 + u]);
    if (w.railing) {
      const [a, b] = [pt(0), pt(L)];
      out.push(`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${INK}" stroke-width="2" stroke-dasharray="3 3"/>`);
      continue;
    }
    let from = 0;
    const solid = (u0, u1) => {
      if (u1 - u0 < 0.01) return;
      const [a, b] = [pt(u0), pt(u1)];
      out.push(`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${INK}" stroke-width="${t.toFixed(1)}" stroke-linecap="square"/>`);
    };
    for (const o of ops) {
      const u0 = o.at - o.width / 2, u1 = o.at + o.width / 2;
      solid(from, u0);
      from = u1;
      const [a, b] = [pt(u0), pt(u1)];
      if (o.kind === 'window') {
        for (const off of [-0.06, 0, 0.06]) {
          const dx = w.horizontal ? 0 : off, dy = w.horizontal ? off : 0;
          out.push(`<line x1="${X(a[0] + dx)}" y1="${Y(a[1] + dy)}" x2="${X(b[0] + dx)}" y2="${Y(b[1] + dy)}" stroke="#3b82c4" stroke-width="1"/>`);
        }
      } else if (o.kind === 'garage') {
        out.push(`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${INK}" stroke-width="1.5" stroke-dasharray="8 4"/>`);
      } else if (o.kind === 'glass') {
        out.push(`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="#3b82c4" stroke-width="2"/>`);
      } else {
        // A swinging door: the leaf drawn open at 90 degrees and its arc, opening into the room on the high side.
        const r = o.width * s, [hx, hy] = [X(a[0]), Y(a[1])];
        const [lx, ly] = w.horizontal ? [hx, hy - r] : [hx + r, hy];
        const [ex, ey] = [X(b[0]), Y(b[1])];
        out.push(`<line x1="${hx}" y1="${hy}" x2="${lx.toFixed(1)}" y2="${ly.toFixed(1)}" stroke="${INK}" stroke-width="1.3"/>`);
        out.push(`<path d="M ${lx.toFixed(1)} ${ly.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${w.horizontal ? 1 : 0} ${ex} ${ey}" fill="none" stroke="${SOFT}" stroke-width="0.8" stroke-dasharray="3 2"/>`);
      }
    }
    solid(from, L);
  }
  // Labels: name, area and size in the middle of each room.
  for (const r of rooms) {
    const cx = X(r.x + r.w / 2), cy = Y(r.y + r.d / 2);
    const small = r.w * s < 70 || r.d * s < 46;
    out.push(`<text x="${cx}" y="${cy - (small ? 2 : 6)}" font-size="${small ? 9 : 12}" font-weight="600" text-anchor="middle" fill="${INK}">${esc(r.label)}</text>`);
    out.push(`<text x="${cx}" y="${cy + (small ? 9 : 10)}" font-size="${small ? 8 : 10}" text-anchor="middle" fill="${SOFT}">${fmt(r.area)} m²${small ? '' : ` · ${fmt(r.w)} × ${fmt(r.d)}`}</text>`);
  }
  // Dimension chains: overall width at the top, overall depth on the left, room depths on the right.
  const dimH = (x0, x1, y, label) => `<g stroke="${INK}" stroke-width="0.8"><line x1="${X(x0)}" y1="${y}" x2="${X(x1)}" y2="${y}"/><line x1="${X(x0)}" y1="${y - 5}" x2="${X(x0)}" y2="${y + 5}"/><line x1="${X(x1)}" y1="${y - 5}" x2="${X(x1)}" y2="${y + 5}"/></g><text x="${(X(x0) + X(x1)) / 2}" y="${y - 5}" font-size="10" text-anchor="middle" fill="${INK}">${label}</text>`;
  const dimV = (y0, y1, x, label) => `<g stroke="${INK}" stroke-width="0.8"><line x1="${x}" y1="${Y(y0)}" x2="${x}" y2="${Y(y1)}"/><line x1="${x - 5}" y1="${Y(y0)}" x2="${x + 5}" y2="${Y(y0)}"/><line x1="${x - 5}" y1="${Y(y1)}" x2="${x + 5}" y2="${Y(y1)}"/></g><text x="${x - 6}" y="${(Y(y0) + Y(y1)) / 2}" font-size="10" text-anchor="middle" fill="${INK}" transform="rotate(-90 ${x - 6} ${(Y(y0) + Y(y1)) / 2})">${label}</text>`;
  out.push(dimH(0, lotW, pad.t - 18, `${fmt(lotW)} m`));
  out.push(dimV(0, lotD, pad.l - 22, `${fmt(lotD)} m`));
  const cuts = [...new Set(rooms.flatMap((r) => [r.y, r.y + r.d]).map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) if (cuts[i + 1] - cuts[i] > 0.3) out.push(dimV(cuts[i], cuts[i + 1], X(lotW) + 30, fmt(cuts[i + 1] - cuts[i])));
  out.push(`<defs><marker id="arrow${index}" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="${INK}"/></marker></defs>`);
  out.push(`<text x="${(X(0) + X(lotW)) / 2}" y="${H - 44}" font-size="11" text-anchor="middle" fill="${SOFT}" letter-spacing="2">▲ MẶT TIỀN · ĐƯỜNG</text>`);
  out.push(`<text x="${pad.l}" y="${H - 22}" font-size="13" font-weight="700" fill="${INK}">MẶT BẰNG TẦNG ${index + 1}</text>`);
  out.push(`<text x="${pad.l}" y="${H - 7}" font-size="9" fill="${SOFT}">Bản vẽ minh họa, không dùng để thi công</text>`);
  out.push('</svg>');
  return out.join('');
}

/**
 * Elevation from the street (side 'front') or from the right (side 'side'): each floor's face with its openings, then
 * the roof projected from the same polygons the 3D view uses, farthest faces first.
 */
export function elevationSvg(plan, { width = 640, side = 'front' } = {}) {
  const [lotW, lotD] = plan.lot;
  const floors = plan.floors.length, h = plan.height;
  const shape = roofShape(plan);
  const front = side === 'front';
  const spanLen = front ? lotW : lotD;
  // Horizontal axis: x seen from the street; seen from the right side, the street is on the right.
  const hOf = ([x, , z]) => (front ? x : lotD - z);
  const depthOf = ([x, , z]) => (front ? z : -x);
  const faceTop = shape ? Math.max(0, ...shape.faces.flatMap((f) => f.pts.map((p) => p[1]))) : 0;
  const roofTop = Math.max(floors * h + (shape && !shape.faces.length ? 0.9 : 0), faceTop);
  const totalH = roofTop + 0.4;
  const pad = { l: 64, r: 40, t: 30, b: 70 };
  const s = Math.min((width - pad.l - pad.r) / (spanLen + 1.6), 520 / totalH, 60);
  const W = Math.round((spanLen + 1.6) * s + pad.l + pad.r), H = Math.round(totalH * s + pad.t + pad.b);
  const X = (u) => +(pad.l + (u + 0.8) * s).toFixed(1), Z = (z) => +(pad.t + (totalH - 0.2 - z) * s).toFixed(1);
  const wallColor = WALLS[plan.wall].color, roofColor = OPTIONS.roof_color.colors[plan.roof_color ?? 'red'];
  const label = front ? 'MẶT ĐỨNG CHÍNH' : 'MẶT ĐỨNG BÊN PHẢI';
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="plan-svg" role="img" aria-label="${label}" font-family="Segoe UI, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#fbfaf7"/>`];
  for (let i = 0; i < floors; i++) {
    const z0 = i * h, rooms = plan.floors[i].filter((r) => !ROOMS[r.code].open);
    if (!rooms.length) continue;
    // The floor's outline as seen from this side, then the openings on its outermost wall.
    const u0 = Math.min(...rooms.map((r) => (front ? r.x : lotD - r.y - r.d))), u1 = Math.max(...rooms.map((r) => (front ? r.x + r.w : lotD - r.y)));
    out.push(`<rect x="${X(u0)}" y="${Z(z0 + h)}" width="${((u1 - u0) * s).toFixed(1)}" height="${(h * s).toFixed(1)}" fill="${wallColor}" stroke="${INK}" stroke-width="1.4"/>`);
    out.push(`<line x1="${X(u0)}" y1="${Z(z0 + h)}" x2="${X(u1)}" y2="${Z(z0 + h)}" stroke="${INK}" stroke-width="3"/>`);
    const face = front ? Math.min(...rooms.map((r) => r.y)) : Math.max(...rooms.map((r) => r.x + r.w));
    for (const w of floorWalls(plan, i)) {
      const onFace = front ? w.horizontal && Math.abs(w.y1 - face) < 0.05 : !w.horizontal && Math.abs(w.x1 - face) < 0.05;
      if (!onFace) continue;
      if (w.railing) { const a = front ? w.x1 : lotD - w.y2; out.push(`<rect x="${X(a)}" y="${Z(z0 + 1.05)}" width="${(w.length * s).toFixed(1)}" height="${(1.05 * s).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="1"/>`); continue; }
      for (const o of w.openings) {
        const a = front ? w.x1 + o.at - o.width / 2 : lotD - (w.y1 + o.at + o.width / 2);
        const fill = o.kind === 'window' || o.kind === 'glass' ? '#bcd7ee' : o.kind === 'garage' ? '#b9bcc2' : '#a77b56';
        out.push(`<rect x="${X(a)}" y="${Z(z0 + o.top)}" width="${(o.width * s).toFixed(1)}" height="${((o.top - o.sill) * s).toFixed(1)}" fill="${fill}" stroke="${INK}" stroke-width="1"/>`);
        if (plan.canopy === 'yes' && o.kind !== 'door') out.push(`<rect x="${X(a - 0.2)}" y="${Z(z0 + o.top + 0.2)}" width="${((o.width + 0.4) * s).toFixed(1)}" height="${(0.08 * s).toFixed(1)}" fill="#cfcac2" stroke="${INK}" stroke-width="0.8"/>`);
      }
    }
  }
  if (shape && shape.faces.length) {
    const faces = [...shape.faces].sort((a, b) => Math.max(...b.pts.map(depthOf)) - Math.max(...a.pts.map(depthOf)));
    for (const f of faces) out.push(`<polygon points="${f.pts.map((p) => `${X(hOf(p))},${Z(p[1])}`).join(' ')}" fill="${f.kind === 'roof' ? roofColor : wallColor}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`);
  } else if (shape) {
    const fp = shape.footprint, a = front ? fp.x0 : lotD - fp.z1, b = front ? fp.x1 : lotD - fp.z0;
    out.push(`<rect x="${X(a)}" y="${Z(fp.base + 0.9)}" width="${((b - a) * s).toFixed(1)}" height="${(0.9 * s).toFixed(1)}" fill="${wallColor}" stroke="${INK}" stroke-width="1.4"/>`);
  }
  out.push(`<line x1="${X(-0.8)}" y1="${Z(0)}" x2="${X(spanLen + 0.8)}" y2="${Z(0)}" stroke="${INK}" stroke-width="2.4"/>`);
  for (let i = 0; i <= floors; i++) out.push(`<text x="${pad.l - 10}" y="${Z(i * h) + 4}" font-size="10" text-anchor="end" fill="${SOFT}">+${fmt(i * h)}</text>`);
  if (shape && shape.faces.length) out.push(`<text x="${pad.l - 10}" y="${Z(roofTop) + 4}" font-size="10" text-anchor="end" fill="${SOFT}">+${fmt(roofTop)}</text>`);
  if (!front) out.push(`<text x="${X(spanLen)}" y="${Z(0) + 16}" font-size="10" text-anchor="end" fill="${SOFT}">ĐƯỜNG ▶</text>`);
  out.push(`<text x="${pad.l}" y="${H - 24}" font-size="13" font-weight="700" fill="${INK}">${label}</text>`);
  out.push(`<text x="${pad.l}" y="${H - 9}" font-size="9" fill="${SOFT}">Bản vẽ minh họa, không dùng để thi công</text></svg>`);
  return out.join('');
}

/** Roof plan seen from above: slopes, ridge and hip lines, an arrow down each slope, the pitch and the material. */
export function roofPlanSvg(plan, { width = 640 } = {}) {
  const [lotW, lotD] = plan.lot;
  const shape = roofShape(plan);
  const pad = { l: 40, r: 40, t: 40, b: 80 };
  const s = Math.min((width - pad.l - pad.r) / (lotW + 2), 900 / (lotD + 2), 60);
  const W = Math.round((lotW + 2) * s + pad.l + pad.r), H = Math.round((lotD + 2) * s + pad.t + pad.b);
  const X = (x) => +(pad.l + (x + 1) * s).toFixed(1), Y = (z) => +(pad.t + (lotD + 1 - z) * s).toFixed(1); // street at the bottom
  const roofColor = OPTIONS.roof_color.colors[plan.roof_color ?? 'red'];
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="plan-svg" role="img" aria-label="Mặt bằng mái" font-family="Segoe UI, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#fbfaf7"/>`];
  out.push(`<defs><marker id="slope" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="${INK}"/></marker></defs>`);
  out.push(`<rect x="${X(0)}" y="${Y(lotD)}" width="${(lotW * s).toFixed(1)}" height="${(lotD * s).toFixed(1)}" fill="none" stroke="${SOFT}" stroke-dasharray="6 5"/>`);
  let note;
  if (!shape) note = 'Tầng trên cùng không có phòng kín nên không có mái.';
  else if (!shape.faces.length) {
    const fp = shape.footprint;
    out.push(`<rect x="${X(fp.x0)}" y="${Y(fp.z1)}" width="${(fp.w * s).toFixed(1)}" height="${(fp.d * s).toFixed(1)}" fill="#e6e2da" stroke="${INK}" stroke-width="${(0.15 * s).toFixed(1)}"/>`);
    out.push(`<line x1="${X(fp.x0 + fp.w / 2)}" y1="${Y(fp.z0 + fp.d * 0.7)}" x2="${X(fp.x0 + fp.w / 2)}" y2="${Y(fp.z0 + fp.d * 0.3)}" stroke="${INK}" stroke-width="1.2" marker-end="url(#slope)"/>`);
    note = 'Mái bằng bê tông, tường chắn mái cao 0,9 m, dốc thoát nước khoảng 2%.';
  } else {
    for (const f of shape.faces.filter((x) => x.kind === 'roof')) {
      out.push(`<polygon points="${f.pts.map((p) => `${X(p[0])},${Y(p[2])}`).join(' ')}" fill="${roofColor}" fill-opacity="0.55" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`);
      // Downhill: the horizontal part of the upward face normal points down the slope.
      const [a, b, c] = f.pts;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (n[1] < 0) n = n.map((x) => -x);
      const len = Math.hypot(n[0], n[2]);
      if (len < 1e-6) continue;
      const cx = f.pts.reduce((t, p) => t + p[0], 0) / f.pts.length, cz = f.pts.reduce((t, p) => t + p[2], 0) / f.pts.length;
      const dx = (n[0] / len) * 0.9, dz = (n[2] / len) * 0.9;
      out.push(`<line x1="${X(cx - dx / 2)}" y1="${Y(cz - dz / 2)}" x2="${X(cx + dx / 2)}" y2="${Y(cz + dz / 2)}" stroke="${INK}" stroke-width="1.2" marker-end="url(#slope)"/>`);
    }
    for (const [p, q] of shape.lines) out.push(`<line x1="${X(p[0])}" y1="${Y(p[2])}" x2="${X(q[0])}" y2="${Y(q[2])}" stroke="${INK}" stroke-width="2"/>`);
    const fp = shape.footprint;
    out.push(`<rect x="${X(fp.x0)}" y="${Y(fp.z1)}" width="${(fp.w * s).toFixed(1)}" height="${(fp.d * s).toFixed(1)}" fill="none" stroke="${INK}" stroke-dasharray="4 3" stroke-width="0.8"/>`);
    note = `${ROOFS[plan.roof].name}, độ dốc ${fmt(plan.roof === 'shed' && plan.pitch === 30 ? 12 : plan.pitch)}°, vươn ${fmt(plan.overhang)} m, ${OPTIONS.roof_material.codes[plan.roof_material].toLowerCase()} màu ${OPTIONS.roof_color.codes[plan.roof_color].toLowerCase()}. Nét đậm: đường nóc, đường bờ; nét đứt: mép tường.`;
  }
  out.push(`<text x="${(X(0) + X(lotW)) / 2}" y="${H - 52}" font-size="11" text-anchor="middle" fill="${SOFT}" letter-spacing="2">▲ MẶT TIỀN · ĐƯỜNG</text>`);
  out.push(`<text x="${pad.l}" y="${H - 30}" font-size="13" font-weight="700" fill="${INK}">MẶT BẰNG MÁI</text>`);
  out.push(`<text x="${pad.l}" y="${H - 12}" font-size="9" fill="${SOFT}">${esc(note)}</text></svg>`);
  return out.join('');
}
