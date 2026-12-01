// A project as plain text for agents: what is in it, where to look, and the ops that rebuild it.
import { TYPES } from './vocab.js';
import { fmt, formatValue } from './values.js';
import { conditionText, docToOps, layersOf } from './ops.js';
import { bareBones, effectiveCoat, effectiveLayer, effectiveOutfit, outfitsOf, wornOutfit } from './doc.js';
import { boxes } from './runtime.js';

const box = (b) => (b ? `box ${fmt(b[0])},${fmt(b[1])} to ${fmt(b[2])},${fmt(b[3])}` : '');

/** urls: { project, edit, board, anim(name), machine(name), json } */
export function fileText(doc, { title, version, updated, urls }) {
  const L = [];
  L.push(`${title} | version ${version} | updated ${updated}`);
  L.push(`Board "${doc.board.name}" ${fmt(doc.board.w)}x${fmt(doc.board.h)} px, background ${doc.board.bg}. x grows right, y grows down, (0,0) is the top-left corner.`);
  L.push(`Picture now: ${urls.board}`);
  L.push(`Change it: ${urls.edit}?ops=STEP;STEP (one link, many steps). Open with &lap=json to check before giving it to the user.`);
  L.push('');
  L.push(`PARTS (${doc.nodes.length}, back to front; children are indented and move with their parent)`);
  const bx = boxes(doc);
  const walk = (parent, depth) => {
    for (const n of doc.nodes.filter((x) => x.parent === parent)) {
      // Long outlines (traced drawings) are summed up here; the rebuild ops at the end keep every point.
      const props = Object.entries(n.props).map(([k, v]) => (k === 'pts' && v.length > 16 ? `pts=(${v.length} points)` : `${k}=${formatValue(k, v)}`)).join(' ');
      L.push(`${'  '.repeat(depth)}- ${n.name} [${n.type}] ${props}${bx.get(n.name) ? ` | ${box(bx.get(n.name))}` : ''}`);
      walk(n.name, depth + 1);
    }
  };
  walk(null, 0);
  if (!doc.nodes.length) L.push('(none yet)');
  L.push('');
  // Draw order: layers first (back to front), then the tree order inside each layer.
  const layers = doc.layers ?? [];
  if (layers.length) {
    const byName = new Map(doc.nodes.map((n) => [n.name, n]));
    const drawn = doc.nodes.filter((n) => n.type !== 'group' && n.type !== 'bone');
    const on = (l) => drawn.filter((n) => effectiveLayer(doc, n.name, byName) === l).map((n) => n.name);
    L.push(`DRAW LAYERS (${layers.length}, back to front; a part is on its own layer or its nearest parent's)`);
    const loose = on('');
    if (loose.length) L.push(`- (no layer, under all): ${loose.join(' ')}`);
    for (const l of layers) {
      const names = on(l.name);
      L.push(`- ${l.name}${l.visible === false ? ' (hidden)' : ''}${l.opacity !== undefined ? ` (opacity ${fmt(l.opacity)})` : ''}: ${names.length > 14 ? `${names.slice(0, 14).join(' ')} ... (${names.length} parts)` : names.join(' ') || '(empty)'}`);
    }
    L.push('');
  }
  // Coats and outfits: the bare body, its skin, and the clothes of each outfit.
  const coated = doc.nodes.some((n) => n.props.coat && n.props.coat !== 'none');
  const outfits = outfitsOf(doc);
  if (coated || outfits.length) {
    const byName = new Map(doc.nodes.map((n) => [n.name, n]));
    const drawnParts = doc.nodes.filter((n) => n.type !== 'group' && n.type !== 'bone');
    const tops = (list) => list.filter((n) => !n.parent || !list.some((x) => x.name === n.parent)).map((n) => n.name);
    const groupsOf = (pred) => tops(doc.nodes.filter((n) => pred(n.name) && (n.type === 'group' || drawnParts.includes(n))));
    L.push('COATS (inside each draw layer: base < skin < clothes)');
    for (const c of ['base', 'skin', 'clothes']) {
      const names = groupsOf((nm) => (effectiveCoat(doc, nm, byName) === c || (c === 'base' && effectiveCoat(doc, nm, byName) === 'none')) && !effectiveOutfit(doc, nm, byName));
      if (names.length) L.push(`- ${c}${c === 'base' ? ' (the bare body)' : c === 'skin' ? ' (skin colours, face)' : ' (worn always)'}: ${names.slice(0, 30).join(' ')}`);
    }
    if (outfits.length) {
      const worn = wornOutfit(doc);
      L.push(`OUTFITS (wear:NAME puts one on, wear:none takes them off; worn now: ${worn || 'none'})`);
      for (const o of outfits) L.push(`- ${o}: ${groupsOf((nm) => effectiveOutfit(doc, nm, byName) === o).slice(0, 30).join(' ')}`);
    }
    L.push(`Pictures: ${urls.board}?coats=base (bare body, grey) | ?coats=base,skin | ?wear=NAME`);
    L.push('');
  }
  const bare = bareBones(doc);
  if (bare.length) {
    L.push(`BONES WITH NOTHING DRAWN ON THEM (${bare.length}): ${bare.join(' ')}. Draw each with part:BONE,name=...,shape=capsule,thick=PX,fill=...`);
    L.push('');
  }
  L.push(`ANIMATIONS (${doc.anims.length})`);
  for (const a of doc.anims) {
    L.push(`- ${a.name}: ${fmt(a.dur)}s, ${a.loop}. Frames: ${urls.anim(a.name)}`);
    for (const t of a.tracks) L.push(`    ${t.node}.${t.prop}: ${t.keys.map((k) => `${fmt(k.t)}=${formatValue(t.prop, k.v)}`).join(' ')}`);
    if (a.events?.length) L.push(`    events: ${a.events.map((e) => `${e.name} at ${fmt(e.t)}s`).join(', ')}`);
  }
  if (!doc.anims.length) L.push('(none yet)');
  L.push('');
  const cons = doc.constraints ?? [];
  L.push(`CONSTRAINTS (${cons.length}, applied in this order after the animations)`);
  for (const c of cons) L.push(`- ${c.node}: ${c.type}${c.target ? ` to ${c.target}` : ''}${c.type === 'ik' ? ` (upper bone ${doc.nodes.find((n) => n.name === c.node)?.parent}, bend ${c.bend})` : ''}${c.type === 'limit' ? ` ${fmt(c.min)}..${fmt(c.max)} degrees` : ''}${c.strength !== 1 ? `, strength ${fmt(c.strength)}` : ''}`);
  if (!cons.length) L.push('(none)');
  L.push('');
  L.push(`STATE MACHINES (${doc.machines.length})`);
  for (const m of doc.machines) {
    L.push(`- ${m.name}. Run it: ${urls.machine(m.name)}`);
    L.push(`    inputs: ${m.inputs.map((i) => `${i.name} (${i.type}${i.type !== 'trigger' ? ` = ${i.type === 'bool' ? (i.value ? 'true' : 'false') : i.type === 'text' ? JSON.stringify(i.value) : fmt(i.value)}` : ''})`).join(', ') || 'none'}`);
    for (const layer of layersOf(m)) {
      const states = m.states.filter((s) => s.layer === layer);
      const entry = states.find((s) => s.entry) ?? states[0];
      L.push(`    layer ${layer}: ${states.map((s) => `${s.name}${s === entry ? ' (start)' : ''}${s.anim ? ` plays ${s.anim}` : s.blend ? ` blends ${s.blend.points.map((p) => `${p.anim}@${fmt(p.at)}`).join('|')} by ${s.blend.input}` : ' (still)'}${s.speed !== 1 ? ` x${fmt(s.speed)}` : ''}${s.enter ? `, fires ${s.enter} on entry` : ''}`).join('; ')}`);
    }
    for (const g of m.gos) L.push(`    ${g.from} > ${g.to}${g.when.length ? ` when ${g.when.map(conditionText).join(' and ')}` : ''}${g.exit !== null ? ` after ${fmt(g.exit)} of the animation` : ''}${g.fade ? `, fade ${fmt(g.fade)}s` : ''}`);
    for (const o of m.ons) L.push(`    on ${o.event} ${o.node}: ${[o.fire && `fire ${o.fire}`, o.set && `set ${o.set.input}=${JSON.stringify(o.set.value)}`, o.follow && `follow pointer into ${o.follow.filter(Boolean).join(', ')}`, o.emit && `emit event ${o.emit}`].filter(Boolean).join(', ')}`);
    for (const b of m.binds) L.push(b.prop === 'text' ? `    ${b.node}.text = ${b.input}` : `    ${b.node}.${b.prop} ${b.mode === 'add' ? '+=' : '='} ${b.input} mapped ${b.from.map(fmt).join('..')} to ${b.to.map(fmt).join('..')}`);
  }
  if (!doc.machines.length) L.push('(none yet)');
  L.push('');
  L.push(`Types: ${Object.keys(TYPES).join(', ')}. Whole project as JSON: ${urls.json}`);
  L.push('');
  L.push('OPS THAT REBUILD THIS PROJECT (one per line; join with ; in a link)');
  L.push(...docToOps(doc));
  return L.join('\n');
}
