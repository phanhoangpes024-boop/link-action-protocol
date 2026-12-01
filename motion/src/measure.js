// Metrics use the same solved pose and drawing bounds as the Motion preview.
import { boxes, outlinePoints, solve } from './core/runtime.js';
import { descendants, nodeOf } from './core/ops.js';

export function parseChecks(doc, raw) {
  let checks;
  try { checks = raw === undefined ? [] : JSON.parse(raw); }
  catch { throw new Error('checks must be a JSON array.'); }
  if (!Array.isArray(checks) || checks.length > 8) throw new Error('Provide up to eight checks.');
  return checks.map(check => {
    const { type, part, target, max_px, point } = check ?? {};
    const node = typeof part === 'string' && nodeOf(doc, part);
    if (!node) throw new Error(`Unknown part: ${String(part).slice(0, 40)}.`);
    if (type === 'inside') return { type, part, nodes: [part, ...descendants(doc, part)] };
    if (type !== 'distance' || typeof target !== 'string' || !nodeOf(doc, target) || !Number.isFinite(max_px) || max_px < 0 || max_px > 20_000) {
      throw new Error('Use inside with a part, or distance with a part, target and max_px from 0 to 20000.');
    }
    if (point !== undefined && (!Number.isInteger(point) || point < 0 || node.type !== 'path' || point >= (node.props.pts?.length ?? 0))) {
      throw new Error('point must be a zero-based vertex of a path.');
    }
    return { type, part, target, max_px, ...(point === undefined ? {} : { point }) };
  });
}

const rounded = n => Number(n.toFixed(4));

export function measure(doc, checks, frames) {
  const needBounds = checks.some(c => c.type === 'inside');
  const needPivots = checks.some(c => c.type === 'distance');
  const rows = checks.map(({ nodes, ...check }) => ({ ...check, samples: 0, failures: 0, worst_px: 0, worst_at: null }));
  for (const { t, pose } of frames) {
    const bounds = needBounds && boxes(doc, pose);
    const solved = needPivots && solve(doc, pose);
    const outlines = new Map();
    for (const [i, check] of checks.entries()) {
      const row = rows[i];
      let value;
      if (check.type === 'inside') {
        const visible = check.nodes.map(name => bounds.get(name)).filter(Boolean);
        if (!visible.length) continue;
        value = Math.max(0, ...visible.map(([x0, y0, x1, y1]) => Math.max(-x0, -y0, x1 - doc.board.w, y1 - doc.board.h)));
      } else {
        let source = solved.W.get(check.part).slice(4);
        if (check.point !== undefined) {
          if (!outlines.has(check.part)) outlines.set(check.part, outlinePoints(doc, solved.byName.get(check.part), solved));
          source = outlines.get(check.part)?.[check.point];
          if (!source) continue;
        }
        const target = solved.W.get(check.target);
        value = Math.hypot(source[0] - target[4], source[1] - target[5]);
      }
      row.samples++;
      if (value > (check.max_px ?? 0) + 1e-7) row.failures++;
      if (row.worst_at === null || value > row.worst_px) {
        row.worst_px = value;
        row.worst_at = rounded(t);
      }
    }
  }
  return rows.map(row => ({ ...row, worst_px: rounded(row.worst_px), passed: row.samples > 0 && !row.failures }));
}
