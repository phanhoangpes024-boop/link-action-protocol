// Metrics use the same solved pose and drawing bounds as the Motion preview.
import { boxes, solve } from './core/runtime.js';
import { descendants, nodeOf } from './core/ops.js';

export function parseChecks(doc, raw) {
  let checks;
  try { checks = raw === undefined ? [] : JSON.parse(raw); }
  catch { throw new Error('checks must be a JSON array.'); }
  if (!Array.isArray(checks) || checks.length > 8) throw new Error('Provide up to eight checks.');
  return checks.map(check => {
    const { type, part, target, max_px } = check ?? {};
    if (typeof part !== 'string' || !nodeOf(doc, part)) throw new Error(`Unknown part: ${String(part).slice(0, 40)}.`);
    if (type === 'inside') return { type, part, nodes: [part, ...descendants(doc, part)] };
    if (type !== 'distance' || typeof target !== 'string' || !nodeOf(doc, target) || !Number.isFinite(max_px) || max_px < 0 || max_px > 20_000) {
      throw new Error('Use inside with a part, or distance with a part, target and max_px from 0 to 20000.');
    }
    return { type, part, target, max_px };
  });
}

const rounded = n => Number(n.toFixed(4));

export function measure(doc, checks, frames) {
  const needBounds = checks.some(c => c.type === 'inside');
  const needPivots = checks.some(c => c.type === 'distance');
  const rows = checks.map(({ nodes, ...check }) => ({ ...check, samples: 0, failures: 0, worst_px: 0, worst_at: null }));
  for (const { t, pose } of frames) {
    const bounds = needBounds && boxes(doc, pose);
    const world = needPivots && solve(doc, pose).W;
    for (const [i, check] of checks.entries()) {
      const row = rows[i];
      let value;
      if (check.type === 'inside') {
        const visible = check.nodes.map(name => bounds.get(name)).filter(Boolean);
        if (!visible.length) continue;
        value = Math.max(0, ...visible.map(([x0, y0, x1, y1]) => Math.max(-x0, -y0, x1 - doc.board.w, y1 - doc.board.h)));
      } else {
        const a = world.get(check.part), b = world.get(check.target);
        value = Math.hypot(a[4] - b[4], a[5] - b[5]);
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
