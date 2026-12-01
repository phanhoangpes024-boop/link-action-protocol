// Reading a document: lookups shared by the ops, the runtime and the pages. No dependencies but the vocabulary, so
// the runtime and the skeleton tools can use it without importing the ops (and the embed bundle stays small).
import { PROPS } from './vocab.js';

export const emptyDoc = () => ({ board: { name: 'Untitled', w: 500, h: 500, bg: 'ffffff' }, nodes: [], anims: [], machines: [], constraints: [], layers: [] });

/** Older projects have no constraints, layers or animation events; give them empty ones. */
export function normalize(doc) {
  doc.constraints ??= [];
  doc.layers ??= [];
  for (const a of doc.anims) a.events ??= [];
  return doc;
}

export const nodeOf = (doc, name) => doc.nodes.find((n) => n.name === name);
export const animOf = (doc, name) => doc.anims.find((a) => a.name === name);
export const machineOf = (doc, name) => doc.machines.find((m) => m.name === name);
export const propValue = (node, prop) => (node.props[prop] !== undefined ? node.props[prop] : PROPS[prop].def);
/** State machine layers (several states play at once, one per layer). Not the same thing as draw layers. */
export const layersOf = (m) => [...new Set(m.states.map((s) => s.layer))];

/** Draw layers, back to front. */
export const drawLayers = (doc) => doc.layers ?? [];
export const layerOf = (doc, name) => drawLayers(doc).find((l) => l.name === name);

/** The draw layer a part is on: its own layer, or the nearest parent's. '' when none of them has one. */
export function effectiveLayer(doc, name, byName = new Map(doc.nodes.map((n) => [n.name, n]))) {
  for (let n = byName.get(name), d = 0; n && d < 64; n = n.parent ? byName.get(n.parent) : null, d++) if (n.props.layer) return n.props.layer;
  return '';
}

/** What a part is: base (the bare body), skin (colour and face on it), clothes (worn over it). Inherited. */
export const COATS = ['base', 'skin', 'clothes'];
export function effectiveCoat(doc, name, byName = new Map(doc.nodes.map((n) => [n.name, n]))) {
  for (let n = byName.get(name), d = 0; n && d < 64; n = n.parent ? byName.get(n.parent) : null, d++) if (n.props.coat && n.props.coat !== 'none') return n.props.coat;
  return 'none';
}
/** The outfit a part belongs to (its own or its nearest parent's), '' for parts worn always. */
export function effectiveOutfit(doc, name, byName = new Map(doc.nodes.map((n) => [n.name, n]))) {
  for (let n = byName.get(name), d = 0; n && d < 64; n = n.parent ? byName.get(n.parent) : null, d++) if (n.props.outfit) return n.props.outfit;
  return '';
}
/** Outfits in the order they first appear. */
export const outfitsOf = (doc) => [...new Set(doc.nodes.map((n) => n.props.outfit).filter(Boolean))];
/** The outfit on show: doc.wearing ('' = none), or the first outfit when nothing was chosen. */
export function wornOutfit(doc) {
  const all = outfitsOf(doc);
  if (doc.wearing === '') return '';
  return all.includes(doc.wearing) ? doc.wearing : all[0] ?? '';
}

const DRAWN = new Set(['rect', 'ellipse', 'polygon', 'star', 'path', 'text']);
/** Bones with nothing drawn on them yet: no drawn part whose nearest bone is this one, and no shape skinned to it. */
export function bareBones(doc) {
  const byName = new Map(doc.nodes.map((n) => [n.name, n]));
  const dressed = new Set();
  for (const n of doc.nodes) {
    if (!DRAWN.has(n.type)) continue;
    for (const b of n.props.skin ?? []) dressed.add(b);
    for (let p = n.parent ? byName.get(n.parent) : null, d = 0; p && d < 64; p = p.parent ? byName.get(p.parent) : null, d++) {
      if (p.type === 'bone') { dressed.add(p.name); break; }
    }
  }
  return doc.nodes.filter((n) => n.type === 'bone' && !dressed.has(n.name)).map((n) => n.name);
}
