// Pictures for agents: the board, a strip of frames for an animation, and a strip of a state machine run with a
// script of inputs. Rendered from the same SVG the browser shows, then turned into PNG. Cached by content.
import { Resvg } from '@resvg/resvg-js';
import { LIMITS } from './core/vocab.js';
import { fmt, nearest } from './core/values.js';
import { animOf, machineOf, nodeOf } from './core/ops.js';
import { Machine, animFrame, simulate } from './core/runtime.js';
import { poseSvg, stripSvg } from './core/svg.js';
import { sha } from './store.js';

const cache = new Map();
function png(key, makeSvg) {
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const buf = new Resvg(makeSvg(), { font: { loadSystemFonts: true, defaultFontFamily: 'Arial' } }).render().asPng();
  cache.set(key, buf);
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  return buf;
}
const docKey = (doc) => sha(JSON.stringify(doc));

/** PNG bytes -> RGBA pixels (resvg draws the picture inside an SVG; no extra decoder). */
export function decodePng(buf) {
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20); // IHDR
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><image width="${w}" height="${h}" href="data:image/png;base64,${buf.toString('base64')}"/></svg>`;
  const r = new Resvg(svg).render();
  return { width: r.width, height: r.height, data: r.pixels, channels: 4 };
}

/** The pose people see first: the first state machine at its start, or the parts as they are. */
export function startPose(doc) {
  return doc.machines.length ? new Machine(doc, doc.machines[0].name).pose() : null;
}

/** coats: show some coats only (['base'] = bare body in grey); wear: an outfit name or '' for none. */
export function boardPng(doc, { width = 640, bones = 'bare', coats = null, wear } = {}) {
  const w = Math.max(64, Math.min(1600, Math.round(width)));
  return png(`b|${docKey(doc)}|${w}|${bones}|${coats ?? ''}|${wear ?? '-'}`, () => poseSvg(doc, startPose(doc), { width: w, bones, coats, wear }));
}

export function animPng(doc, name, { frames = 8 } = {}) {
  const a = animOf(doc, name);
  if (!a) return null;
  const n = Math.max(2, Math.min(16, Math.round(frames) || 8));
  return png(`a|${docKey(doc)}|${name}|${n}`, () => {
    const cells = Array.from({ length: n }, (_, i) => {
      const t = a.loop === 'loop' ? (a.dur * i) / n : (a.dur * i) / (n - 1);
      return { pose: animFrame(doc, name, t), label: `${fmt(t)}s` };
    });
    return stripSvg(doc, cells, { title: `${name}: ${fmt(a.dur)}s, ${a.loop}` });
  });
}

/**
 * A machine script: T:WHAT joined by |. WHAT is input=value, a trigger name, click|down|up|enter|leave=Part, or
 * move=x/y (pointer on the board, -1..1 from the centre). Returns { events, issues }.
 */
export function parseScript(doc, machineName, raw) {
  const m = machineOf(doc, machineName);
  const events = [], issues = [];
  const parts = String(raw ?? '').split('|').map((s) => s.trim()).filter(Boolean);
  if (parts.length > 60) issues.push('at most 60 events');
  for (const part of parts.slice(0, 60)) {
    const c = part.indexOf(':');
    const t = Number(part.slice(0, c));
    const what = part.slice(c + 1);
    if (c < 1 || !(t >= 0 && t <= 60)) { issues.push(`"${part}": write TIME:WHAT, time 0 to 60 seconds`); continue; }
    const [k, v] = what.split('=');
    if (['click', 'down', 'up', 'enter', 'leave'].includes(k)) {
      if (v !== 'board' && !nodeOf(doc, v)) { const near = nearest(v ?? '', doc.nodes.map((n) => n.name)); issues.push(`"${part}": no part ${v}${near ? `; did you mean ${near}?` : ''}`); continue; }
      events.push({ t, event: k, node: v });
    } else if (k === 'move') {
      const pos = String(v ?? '').split('/').map(Number);
      if (pos.length !== 2 || !pos.every(Number.isFinite)) { issues.push(`"${part}": move=x/y, each -1 to 1`); continue; }
      events.push({ t, event: 'move', node: 'board', pos });
    } else {
      const input = m.inputs.find((i) => i.name === k);
      if (!input) { const near = nearest(k, m.inputs.map((i) => i.name)); issues.push(`"${part}": no input ${k} in ${m.name}${near ? `; did you mean ${near}?` : ''}`); continue; }
      const value = what.slice(k.length + 1);
      if (input.type === 'trigger') events.push({ t, input: k, value: true });
      else if (v === undefined) issues.push(`"${part}": ${k} needs a value, like ${k}=${input.type === 'bool' ? '1' : input.type === 'text' ? 'Hello' : '0.5'}`);
      else events.push({ t, input: k, value: input.type === 'number' ? Number(v) : input.type === 'text' ? value : /^(1|true|yes|on)$/i.test(v) });
    }
  }
  return { events, issues };
}

export function runMachine(doc, machineName, doRaw, atRaw) {
  const { events, issues } = parseScript(doc, machineName, doRaw);
  let times = String(atRaw ?? '').split(',').map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n <= 60);
  if (!times.length) {
    const end = Math.max(2, ...events.map((e) => e.t + 1.2));
    times = Array.from({ length: 8 }, (_, i) => Math.round(((end * i) / 7) * 100) / 100);
  }
  times = times.slice(0, 16);
  const sim = simulate(doc, machineName, events, times);
  return { sim, times, events, issues };
}

export function machinePng(doc, machineName, run) {
  return png(`m|${docKey(doc)}|${machineName}|${JSON.stringify(run.events)}|${run.times.join(',')}`, () => {
    const cells = run.sim.frames.map((f) => ({ pose: f.pose, label: `${fmt(f.t)}s ${f.status.map((s) => s.state ?? '-').join(' ')}` }));
    return stripSvg(doc, cells, { title: `${machineName}: ${run.events.map((e) => `${fmt(e.t)}s ${e.event ? `${e.event} ${e.node}` : `${e.input}=${e.value}`}`).join(', ') || 'no input'}` });
  });
}

export function machineText(doc, machineName, run, pngUrl) {
  const L = [`State machine ${machineName} run | layers: ${run.sim.start.map((s) => s.layer).join(', ')}`];
  L.push(`Start: ${run.sim.start.map((s) => `${s.layer}=${s.state ?? '-'}`).join(' ')}`);
  for (const i of run.issues) L.push(`Problem: ${i}`);
  const rows = [
    ...run.sim.log.map((e) => ({ t: e.t, text: `${e.what}${e.ok ? '' : ' (nothing listens)'}` })),
    ...run.sim.trace.map((tr) => ({ t: tr.t, text: `${tr.layer}: ${tr.from} > ${tr.to}` })),
    ...run.sim.events.map((ev) => ({ t: ev.t, text: `event ${ev.name} (${ev.from})` })),
  ].sort((a, b) => a.t - b.t);
  for (const r of rows) L.push(`${fmt(r.t).padStart(6)}s  ${r.text}`);
  L.push('Frames:');
  for (const f of run.sim.frames) L.push(`${fmt(f.t).padStart(6)}s  ${f.status.map((s) => `${s.layer}=${s.state ?? '-'}${s.fading ? ` (fading from ${s.fading})` : ''}`).join(' ')}`);
  L.push(`Inputs at the end: ${Object.entries(run.sim.inputs).map(([k, v]) => `${k}=${typeof v === 'number' ? fmt(v) : v}`).join(' ') || 'none'}`);
  L.push(`Picture of these frames: ${pngUrl}`);
  return L.join('\n');
}

export const LIMIT_NOTE = `Limits: ${LIMITS.nodes} parts, ${LIMITS.anims} animations, ${LIMITS.ops} steps and ${LIMITS.link} characters per link.`;
