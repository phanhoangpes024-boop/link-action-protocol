// Technical drawings as SVG strings: a plan per floor and the front elevation. Pure functions, shared by the server
// (pages that work without JavaScript) and the browser (pasted plans kept in localStorage).
import { ROOMS, WALLS, WALL_T, floorWalls, fmt } from './core.js';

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
  // Stairs: treads across a 1.2 m flight on the right of the stair band, arrow pointing up the flight.
  for (const r of rooms.filter((x) => x.code === 'stairs')) {
    const fw = Math.min(1.2, r.w), x0 = r.x + r.w - fw, steps = Math.max(6, Math.round(plan.height / 0.17));
    const run = Math.min(r.d, steps * 0.27);
    for (let i = 0; i <= steps; i++) {
      const y = r.y + (run * i) / steps;
      out.push(`<line x1="${X(x0)}" y1="${Y(y)}" x2="${X(x0 + fw)}" y2="${Y(y)}" stroke="${SOFT}" stroke-width="0.8"/>`);
    }
    out.push(`<line x1="${X(x0 + fw / 2)}" y1="${Y(r.y + 0.2)}" x2="${X(x0 + fw / 2)}" y2="${Y(r.y + run - 0.2)}" stroke="${INK}" stroke-width="1.2" marker-end="url(#arrow${index})"/>`);
    out.push(`<text x="${X(x0 + fw / 2)}" y="${Y(r.y) + 13}" font-size="10" text-anchor="middle" fill="${INK}">LÊN</text>`);
  }
  // Walls with their openings left out, then door swings and window marks.
  for (const w of walls) {
    const t = (w.outer ? WALL_T.outer : WALL_T.inner) * s;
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

/** Front elevation: each floor's street face with its windows and doors, then the roof. */
export function elevationSvg(plan, { width = 640 } = {}) {
  const [lotW] = plan.lot;
  const floors = plan.floors.length, h = plan.height;
  const roofH = plan.roof === 'flat' ? 0.9 : Math.min(3, lotW * 0.35);
  const totalH = floors * h + roofH + 0.3;
  const pad = { l: 64, r: 40, t: 30, b: 70 };
  const s = Math.min((width - pad.l - pad.r) / lotW, 520 / totalH, 60);
  const W = Math.round(lotW * s + pad.l + pad.r), H = Math.round(totalH * s + pad.t + pad.b);
  const X = (x) => +(pad.l + x * s).toFixed(1), Z = (z) => +(pad.t + (totalH - 0.3 - z) * s).toFixed(1);
  const wallColor = WALLS[plan.wall].color;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="plan-svg" role="img" aria-label="Mặt đứng chính" font-family="Segoe UI, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#fbfaf7"/>`];
  for (let i = 0; i < floors; i++) {
    const z0 = i * h, rooms = plan.floors[i];
    if (!rooms.length) continue;
    const front = Math.min(...rooms.map((r) => r.y));
    const span = rooms.filter((r) => Math.abs(r.y - front) < 0.05);
    const x0 = Math.min(...span.map((r) => r.x)), x1 = Math.max(...span.map((r) => r.x + r.w));
    out.push(`<rect x="${X(x0)}" y="${Z(z0 + h)}" width="${((x1 - x0) * s).toFixed(1)}" height="${(h * s).toFixed(1)}" fill="${wallColor}" stroke="${INK}" stroke-width="1.4"/>`);
    out.push(`<line x1="${X(x0)}" y1="${Z(z0 + h)}" x2="${X(x1)}" y2="${Z(z0 + h)}" stroke="${INK}" stroke-width="3"/>`);
    for (const w of floorWalls(plan, i).filter((w) => w.horizontal && Math.abs(w.y1 - front) < 0.05)) {
      if (w.railing) { out.push(`<rect x="${X(w.x1)}" y="${Z(z0 + 1.05)}" width="${(w.length * s).toFixed(1)}" height="${(1.05 * s).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="1"/>`); continue; }
      for (const o of w.openings) {
        const ox = w.x1 + o.at - o.width / 2;
        const fill = o.kind === 'window' || o.kind === 'glass' ? '#bcd7ee' : o.kind === 'garage' ? '#b9bcc2' : '#a77b56';
        out.push(`<rect x="${X(ox)}" y="${Z(z0 + o.top)}" width="${(o.width * s).toFixed(1)}" height="${((o.top - o.sill) * s).toFixed(1)}" fill="${fill}" stroke="${INK}" stroke-width="1"/>`);
      }
    }
  }
  // Roof seen from the street: parapet, gable end or hipped slope.
  const top = floors * h, rx0 = 0, rx1 = lotW;
  if (plan.roof === 'flat') out.push(`<rect x="${X(rx0)}" y="${Z(top + 0.9)}" width="${(lotW * s).toFixed(1)}" height="${(0.9 * s).toFixed(1)}" fill="${wallColor}" stroke="${INK}" stroke-width="1.4"/>`);
  else if (plan.roof === 'gable') out.push(`<polygon points="${X(rx0 - 0.3)},${Z(top)} ${X(lotW / 2)},${Z(top + roofH)} ${X(rx1 + 0.3)},${Z(top)}" fill="#b8573d" stroke="${INK}" stroke-width="1.4"/>`);
  else out.push(`<polygon points="${X(rx0 - 0.3)},${Z(top)} ${X(lotW * 0.3)},${Z(top + roofH)} ${X(lotW * 0.7)},${Z(top + roofH)} ${X(rx1 + 0.3)},${Z(top)}" fill="#b8573d" stroke="${INK}" stroke-width="1.4"/>`);
  out.push(`<line x1="${X(-1)}" y1="${Z(0)}" x2="${X(lotW + 1)}" y2="${Z(0)}" stroke="${INK}" stroke-width="2.4"/>`);
  for (let i = 0; i <= floors; i++) out.push(`<text x="${pad.l - 10}" y="${Z(i * h) + 4}" font-size="10" text-anchor="end" fill="${SOFT}">+${fmt(i * h)}</text>`);
  out.push(`<text x="${pad.l}" y="${H - 24}" font-size="13" font-weight="700" fill="${INK}">MẶT ĐỨNG CHÍNH</text>`);
  out.push(`<text x="${pad.l}" y="${H - 9}" font-size="9" fill="${SOFT}">Bản vẽ minh họa, không dùng để thi công</text></svg>`);
  return out.join('');
}
