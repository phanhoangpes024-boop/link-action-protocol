// Roof geometry as plain polygons, shared by the 3D view (meshes) and the drawings (roof plan, elevations).
// World axes: x along the street, y up, z away from the street (the plan's y).
import { ROOMS } from './core.js';

const D2R = Math.PI / 180;

/** Footprint the roof covers: the bounding box of the top floor's closed rooms. */
export function roofFootprint(plan) {
  const top = (plan.floors[plan.floors.length - 1] ?? []).filter((r) => !ROOMS[r.code].open);
  if (!top.length) return null;
  const x0 = Math.min(...top.map((r) => r.x)), x1 = Math.max(...top.map((r) => r.x + r.w));
  const z0 = Math.min(...top.map((r) => r.y)), z1 = Math.max(...top.map((r) => r.y + r.d));
  return { x0, x1, z0, z1, w: x1 - x0, d: z1 - z0, base: plan.floors.length * plan.height };
}

/**
 * Roof faces for the plan. Returns { faces: [{ kind: 'roof' | 'wall', pts: [[x, y, z], ...] }], lines: [[p, q]],
 * top, alongZ, footprint } or null for a plan with no closed room on the top floor. A flat roof has no faces
 * (the view draws a parapet) but still reports its footprint.
 */
export function roofShape(plan) {
  const fp = roofFootprint(plan);
  if (!fp) return null;
  const alongZ = plan.ridge === 'depth' ? true : plan.ridge === 'width' ? false : fp.d >= fp.w;
  // Local frame: ridge along Z, span along X; mapped back to world below.
  const a0 = (alongZ ? fp.w : fp.d) / 2, b0 = (alongZ ? fp.d : fp.w) / 2;
  // A shed roof spans the whole width, so the default pitch is gentler there (12 degrees) unless the link sets one.
  const pitch = plan.roof === 'shed' && (plan.pitch ?? 30) === 30 ? 12 : plan.pitch ?? 30;
  const t = Math.tan(pitch * D2R);
  const o = plan.overhang ?? 0.6;
  const faces = [], lines = [];
  const roof = (...pts) => faces.push({ kind: 'roof', pts });
  const wall = (...pts) => faces.push({ kind: 'wall', pts });
  const hipOver = (a, b, e, h0, slope) => {
    // A hip roof over the rectangle [-a, a] x [-b, b] whose eaves sit at height e and ridge at h0 + span * slope.
    const H = h0 + a * slope, r = Math.max(0, b - a);
    roof([-a, e, -b], [-a, e, b], [0, H, r], [0, H, -r]);
    roof([a, e, b], [a, e, -b], [0, H, -r], [0, H, r]);
    roof([a, e, -b], [-a, e, -b], [0, H, -r]);
    roof([-a, e, b], [a, e, b], [0, H, r]);
    if (r > 0) lines.push([[0, H, -r], [0, H, r]]);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) lines.push([[sx * a, e, sz * b], [0, H, sz * r]]);
    return H;
  };
  let top = 0;
  switch (plan.roof) {
    case 'gable': {
      const a = a0 + o, b = b0 + o, e = -o * t, H = a0 * t;
      roof([-a, e, -b], [-a, e, b], [0, H, b], [0, H, -b]);
      roof([a, e, b], [a, e, -b], [0, H, -b], [0, H, b]);
      for (const z of [-b0, b0]) wall([-a0, 0, z], [a0, 0, z], [0, H, z]);
      lines.push([[0, H, -b], [0, H, b]]);
      top = H;
      break;
    }
    case 'hip':
      top = hipOver(a0 + o, b0 + o, -o * t, -o * t, t) ;
      break;
    case 'shed': {
      const a = a0 + o, b = b0 + o, low = -o * t, high = (2 * a0 + o) * t, H = 2 * a0 * t;
      roof([-a, low, -b], [-a, low, b], [a, high, b], [a, high, -b]);
      for (const z of [-b0, b0]) wall([-a0, 0, z], [a0, 0, z], [a0, H, z]);
      wall([a0, 0, -b0], [a0, 0, b0], [a0, H, b0], [a0, H, -b0]);
      lines.push([[a, high, -b], [a, high, b]]);
      top = high;
      break;
    }
    case 'mansard': {
      // A steep lower slope all round (70 degrees), then a low hip over the inset top.
      const steep = Math.tan(70 * D2R), os = Math.min(o, 0.3);
      const hm = Math.min(1.8, a0 * 0.7), inset = hm / steep;
      const a = a0 + os, b = b0 + os, e = -os * steep, ai = a0 - inset, bi = b0 - inset;
      roof([-a, e, -b], [a, e, -b], [ai, hm, -bi], [-ai, hm, -bi]);
      roof([a, e, b], [-a, e, b], [-ai, hm, bi], [ai, hm, bi]);
      roof([-a, e, b], [-a, e, -b], [-ai, hm, -bi], [-ai, hm, bi]);
      roof([a, e, -b], [a, e, b], [ai, hm, bi], [ai, hm, -bi]);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) lines.push([[sx * a, e, sz * b], [sx * ai, hm, sz * bi]]);
      top = hipOver(ai, bi, hm, hm, Math.min(t, Math.tan(25 * D2R)));
      break;
    }
    case 'gambrel': {
      // Barn roof: a steep lower pitch (60 degrees) to a knee, then the chosen pitch to the ridge; gable ends filled.
      const steep = Math.tan(60 * D2R), os = Math.min(o, 0.4);
      const ak = a0 * 0.55, yk = (a0 - ak) * steep, H = yk + ak * Math.min(t, Math.tan(35 * D2R));
      const a = a0 + os, b = b0 + os, e = -os * steep;
      for (const s of [-1, 1]) {
        roof([s * a, e, -b * s], [s * a, e, b * s], [s * ak, yk, b * s], [s * ak, yk, -b * s]);
        roof([s * ak, yk, -b * s], [s * ak, yk, b * s], [0, H, b * s], [0, H, -b * s]);
        lines.push([[s * ak, yk, -b], [s * ak, yk, b]]);
      }
      for (const z of [-b0, b0]) wall([-a0, 0, z], [a0, 0, z], [ak, yk, z], [0, H, z], [-ak, yk, z]);
      lines.push([[0, H, -b], [0, H, b]]);
      top = H;
      break;
    }
    default:
      top = 0.9; // flat: the parapet
  }
  const cx = (fp.x0 + fp.x1) / 2, cz = (fp.z0 + fp.z1) / 2;
  const toWorld = ([X, Y, Z]) => (alongZ ? [cx + X, fp.base + Y, cz + Z] : [cx + Z, fp.base + Y, cz + X]);
  return {
    faces: faces.map((f) => ({ kind: f.kind, pts: f.pts.map(toWorld) })),
    lines: lines.map(([p, q]) => [toWorld(p), toWorld(q)]),
    top, alongZ, footprint: fp,
  };
}
