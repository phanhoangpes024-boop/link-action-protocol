// One file for other websites and for offline export: the shared runtime and the player, each module wrapped in
// its own scope, plus the <lap-motion> element. Built from the same files the pages load (INV-9).
import { readFileSync } from 'node:fs';

const FILES = [
  ['vocab', './core/vocab.js'], ['values', './core/values.js'], ['doc', './core/doc.js'],
  ['runtime', './core/runtime.js'], ['svg', './core/svg.js'], ['player', '../public/js/player.js'],
];

const ELEMENT = `
const { Player } = __player;
const { normalize } = __doc;
/** <lap-motion src="https://.../p/ID/project.json" machine="Main" outfit="School" transparent></lap-motion>
 *  el.set('talk', true), el.fire('wave'), el.wear('School'), el.inputs; machine events arrive as 'lapmotion' DOM events. */
class LapMotion extends HTMLElement {
  connectedCallback() {
    if (this.player || !this.getAttribute('src')) return;
    fetch(this.getAttribute('src')).then((r) => r.json()).then((d) => this.load(d.doc ?? d)).catch((e) => { this.textContent = 'LAP Motion: ' + e.message; });
  }
  load(doc) {
    this.replaceChildren();
    const host = document.createElement('div');
    this.append(host);
    this.player = new Player(host, normalize(doc), { transparent: this.hasAttribute('transparent'), machine: this.getAttribute('machine') });
    const svg = this.player.svg;
    svg.style.display = 'block';
    svg.style.width = '100%';
    svg.style.height = 'auto';
    if (this.hasAttribute('outfit')) this.player.wear(this.getAttribute('outfit'));
    this.dispatchEvent(new CustomEvent('ready'));
    return this.player;
  }
  set(name, value) { return this.player?.machine?.set(name, value) ?? false; }
  fire(name) { return this.player?.machine?.fire(name) ?? false; }
  wear(name) { return this.player?.wear(name); }
  get inputs() { return { ...(this.player?.machine?.inputs ?? {}) }; }
}
if (!customElements.get('lap-motion')) customElements.define('lap-motion', LapMotion);
export { LapMotion, Player };
`;

let cached = null;
export function bundle() {
  if (cached) return cached;
  let out = `// LAP Motion runtime and <lap-motion> element. https://github.com/phanhoangpes024-boop/link-action-protocol (Apache-2.0)\n`;
  for (const [name, path] of FILES) {
    let src = readFileSync(new URL(path, import.meta.url), 'utf8');
    const imports = [];
    src = src.replace(/import\s*\{([^}]*)\}\s*from\s*'\.\/(?:core\/)?([a-z]+)\.js';?/g, (_, names, from) => { imports.push(`const {${names}} = __${from};`); return ''; });
    const exported = [];
    src = src.replace(/^export (async function|function|const|class|let) ([A-Za-z_$][\w$]*)/gm, (_, kw, id) => { exported.push(id); return `${kw} ${id}`; });
    out += `const __${name} = (() => {\n${imports.join('\n')}\n${src}\nreturn { ${exported.join(', ')} };\n})();\n`;
  }
  cached = out + ELEMENT;
  return cached;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** A single HTML file that plays the project offline, with its state machine buttons. */
export function exportHtml(doc) {
  const b = doc.board;
  const code = (bundle() + `\nconst el = document.querySelector('lap-motion');\nconst player = el.load(${JSON.stringify(doc).replaceAll('<', '\\u003c')});\n` + CONTROLS).replaceAll('</script', '<\\/script');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.name)}</title>
<style>html,body{margin:0;min-height:100%}body{display:grid;place-items:center;gap:12px;padding:16px;box-sizing:border-box;background:#f6f3ee;font:14px system-ui,sans-serif;color:#1f2430}
lap-motion{display:block;width:min(92vw,${b.w}px)}#controls{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
#controls button,#controls label{font:inherit;padding:6px 12px;border-radius:999px;border:1px solid #d9d4c9;background:#fff}#controls button[aria-pressed=true]{background:#1f2430;color:#fff}</style></head>
<body><lap-motion></lap-motion><div id="controls"></div><script type="module">${code}</script></body></html>`;
}

const CONTROLS = `
const box = document.getElementById('controls');
const m = player.machine;
for (const inp of m?.def.inputs ?? []) {
  if (inp.type === 'trigger') { const b = document.createElement('button'); b.textContent = inp.name; b.onclick = () => m.fire(inp.name); box.append(b); }
  else if (inp.type === 'bool') { const b = document.createElement('button'); b.textContent = inp.name; const sync = () => b.setAttribute('aria-pressed', String(Boolean(m.inputs[inp.name]))); b.onclick = () => { m.set(inp.name, !m.inputs[inp.name]); sync(); }; sync(); box.append(b); }
  else if (inp.type === 'text') { const l = document.createElement('label'); l.textContent = inp.name + ' '; const t = document.createElement('input'); t.value = m.inputs[inp.name]; t.oninput = () => m.set(inp.name, t.value); l.append(t); box.append(l); }
}
`;
