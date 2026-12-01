// SVG text for a drawing list. The browser player puts this same text on screen; the server turns it into PNG.
import { paintObj } from './values.js';
import { frame } from './runtime.js';

const r2 = (n) => Math.round(n * 100) / 100;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const alpha = (c) => Math.round(Math.max(0, Math.min(1, c[3])) * 1000) / 1000;

/** fill or stroke attributes for a paint; gradients add a definition. */
function paintAttrs(kind, paint, defs, id) {
  const p = paintObj(paint);
  if (p.type === 'none' || !p.stops.length) return `${kind}="none"`;
  if (p.type === 'solid') {
    const a = alpha(p.stops[0]);
    return `${kind}="${hex(p.stops[0])}"${a < 1 ? ` ${kind}-opacity="${a}"` : ''}`;
  }
  const stops = p.stops.map((c, i) => `<stop offset="${r2(i / (p.stops.length - 1))}" stop-color="${hex(c)}"${alpha(c) < 1 ? ` stop-opacity="${alpha(c)}"` : ''}/>`).join('');
  if (p.type === 'radial') defs.push(`<radialGradient id="${id}">${stops}</radialGradient>`);
  else {
    // Angles as in CSS: 90 runs left to right, 180 top to bottom.
    const a = (p.angle * Math.PI) / 180, s = Math.sin(a) / 2, c = Math.cos(a) / 2;
    defs.push(`<linearGradient id="${id}" x1="${r2(0.5 - s)}" y1="${r2(0.5 + c)}" x2="${r2(0.5 + s)}" y2="${r2(0.5 - c)}">${stops}</linearGradient>`);
  }
  return `${kind}="url(#${id})"`;
}

const matrix = (m) => `matrix(${m.map(r2).join(' ')})`;

/** The inner SVG markup (no <svg> wrapper) for a drawing list. prefix keeps gradient ids unique on one page. */
export function itemsMarkup(doc, items, { prefix = 'g', background = true, names = true } = {}) {
  const defs = [], body = [];
  const b = doc.board;
  if (background && b.bg !== 'none') body.push(`<rect width="${b.w}" height="${b.h}" ${paintAttrs('fill', b.bg, defs, `${prefix}bg`)}/>`);
  const clips = new Set();
  let openClip = null;
  items.forEach((it, i) => {
    // Clips and effects sit on a wrapper without a transform, so they work in board pixels.
    const clipId = it.clip ? `${prefix}c_${it.clip.id}` : null;
    if (clipId !== openClip) {
      if (openClip) body.push('</g>');
      if (clipId) {
        if (!clips.has(clipId)) { clips.add(clipId); defs.push(`<clipPath id="${clipId}"><path d="${it.clip.d}" transform="${matrix(it.clip.m)}"/></clipPath>`); }
        body.push(`<g clip-path="url(#${clipId})">`);
      }
      openClip = clipId;
    }
    const data = names ? ` data-n="${esc(it.name)}"` : '';
    const op = it.op < 1 ? ` opacity="${r2(it.op)}"` : '';
    if (it.kind === 'bone') {
      const L = r2(it.len), w = r2(Math.min(10, Math.max(3, it.len * 0.12)));
      body.push(`<g transform="${matrix(it.m)}" opacity="0.8" pointer-events="none"><path d="M0 0L${w} ${-w}L${L} 0L${w} ${w}Z" fill="#ff4fa3" fill-opacity="0.35" stroke="#ff4fa3" stroke-width="1.5" vector-effect="non-scaling-stroke"/><circle r="4" fill="#ff4fa3"/></g>`);
      return;
    }
    let fxOpen = '';
    if (it.fx) {
      const id = `${prefix}x${i}`;
      const parts = [];
      if (it.fx.blur > 0) parts.push(`<feGaussianBlur in="SourceGraphic" stdDeviation="${r2(it.fx.blur)}" result="b"/>`);
      const sc = paintObj(it.fx.sc);
      if (sc.type !== 'none' && sc.stops.length) parts.push(`<feDropShadow in="${it.fx.blur > 0 ? 'b' : 'SourceGraphic'}" dx="${r2(it.fx.sx)}" dy="${r2(it.fx.sy)}" stdDeviation="${r2(it.fx.sb / 2)}" flood-color="${hex(sc.stops[0])}" flood-opacity="${alpha(sc.stops[0])}"/>`);
      if (parts.length) {
        defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">${parts.join('')}</filter>`);
        fxOpen = `<g filter="url(#${id})">`;
      }
    }
    const fill = paintAttrs('fill', it.fill, defs, `${prefix}f${i}`);
    const stroke = paintAttrs('stroke', it.stroke, defs, `${prefix}s${i}`);
    const hasStroke = !stroke.endsWith('"none"') && it.sw > 0;
    const strokeAttrs = hasStroke ? ` ${stroke} stroke-width="${r2(it.sw)}"${it.kind === 'path' ? ` stroke-linecap="${it.cap}" stroke-linejoin="${it.join}"` : ''}` : '';
    let el;
    if (it.kind === 'text') {
      const anchor = it.align === 'left' ? 'start' : it.align === 'right' ? 'end' : 'middle';
      const n = it.lines.length, step = it.size * it.lh;
      const spans = it.lines.map((line, k) => `<tspan x="${r2(it.ox)}" y="${r2(it.oy + (k - (n - 1) / 2) * step)}" dy="0.35em">${esc(line) || ' '}</tspan>`).join('');
      el = `<text transform="${matrix(it.m)}" text-anchor="${anchor}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="${r2(it.size)}" font-weight="${it.weight}" ${fill}${strokeAttrs}${op}${data}>${spans}</text>`;
    } else {
      let dash = '';
      if (it.trim && hasStroke) {
        const [s, e] = it.trim;
        const on = Math.max(0, (e - s) * it.len);
        dash = ` stroke-dasharray="${r2(on)} ${r2(it.len * 2 + 1)}" stroke-dashoffset="${r2(-s * it.len)}"`;
      } else if (it.dash && hasStroke) dash = ` stroke-dasharray="${r2(it.dash[0])} ${r2(it.dash[1] || it.dash[0])}" stroke-dashoffset="${r2(it.dash[2])}"`;
      el = `<path d="${it.d}" transform="${matrix(it.m)}" ${fill}${strokeAttrs}${dash}${op}${data}/>`;
    }
    body.push(fxOpen ? `${fxOpen}${el}</g>` : el);
  });
  if (openClip) body.push('</g>');
  return (defs.length ? `<defs>${defs.join('')}</defs>` : '') + body.join('');
}

/** A whole SVG document for a pose. */
export function poseSvg(doc, pose, { width, height, prefix, bones = 'bare', background = true, coats = null, wear } = {}) {
  const b = doc.board;
  const w = width ?? b.w, h = height ?? Math.round((w * b.h) / b.w);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${b.w} ${b.h}" width="${w}" height="${h}">${itemsMarkup(doc, frame(doc, pose, { bones, coats, wear }), { prefix, background, names: false })}</svg>`;
}

/**
 * A strip of frames side by side with a caption under each, for agents that cannot watch motion.
 * cells: [{ pose, label }]
 */
export function stripSvg(doc, cells, { cell = 220, cols = 4, title = '' } = {}) {
  const b = doc.board;
  const cw = cell, ch = Math.round((cell * b.h) / b.w);
  const rows = Math.ceil(cells.length / cols);
  const pad = 10, cap = 24, head = title ? 30 : 0;
  const W = cols * (cw + pad) + pad, H = head + rows * (ch + cap + pad) + pad;
  const parts = [`<rect width="${W}" height="${H}" fill="#f3f1ec"/>`];
  if (title) parts.push(`<text x="${pad}" y="21" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700" fill="#1f2430">${esc(title)}</text>`);
  cells.forEach((c, i) => {
    const x = pad + (i % cols) * (cw + pad), y = head + pad + Math.floor(i / cols) * (ch + cap + pad);
    parts.push(`<rect x="${x - 1}" y="${y - 1}" width="${cw + 2}" height="${ch + 2}" fill="#d9d5cc"/>`);
    parts.push(`<svg x="${x}" y="${y}" width="${cw}" height="${ch}" viewBox="0 0 ${b.w} ${b.h}">${itemsMarkup(doc, frame(doc, c.pose, { bones: c.bones ?? 'bare' }), { prefix: `c${i}`, names: false })}</svg>`);
    parts.push(`<text x="${x}" y="${y + ch + 17}" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#3b4150">${esc(c.label)}</text>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${parts.join('')}</svg>`;
}
