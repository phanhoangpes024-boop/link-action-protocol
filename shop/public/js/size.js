// size.compare (render): everything is computed here in the browser. The measurement stays in the fragment,
// so it never reaches the server (INV-2).
import { compareSize, MEASURES } from './lib/size.js';

const data = JSON.parse(document.getElementById('size-data').textContent);
const form = document.getElementById('size-form');
const out = document.getElementById('size-result');
const typeEl = document.getElementById('measure');
const cmEl = document.getElementById('cm');

function el(tag, text, cls) { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; }

function render() {
  const res = compareSize({ chart: data.chart, ease: data.ease, type: typeEl.value, cm: cmEl.value.replace(',', '.') });
  out.replaceChildren();
  if (!res.ok) { out.append(el('div', res.reason, 'notice warn')); return; }
  const box = el('div', undefined, 'notice ' + (res.suggestion ? 'ok' : 'warn'));
  box.append(el('p', res.suggestion ? `Gợi ý size ${res.suggestion}.` : 'Chưa gợi ý được size chắc chắn.'));
  for (const n of res.notes) box.append(el('p', n, 'small'));
  out.append(box);
  const table = el('table', undefined, 'tbl');
  const head = el('tr');
  for (const h of ['Size', `${res.dim === 'chest' ? 'Ngang ngực' : 'Ngang eo'} (cm)`, 'Chênh lệch']) head.append(el('th', h));
  table.append(head);
  for (const r of res.rows) {
    const tr = el('tr', undefined, r.size === res.suggestion ? 'on' : '');
    tr.append(el('th', r.size), el('td', String(r.value)), el('td', r.diff === 0 ? 'vừa khớp' : `${r.diff > 0 ? 'rộng hơn' : 'chật hơn'} ${Math.abs(r.diff)} cm`));
    table.append(tr);
  }
  out.append(table);
}

// Read the fragment (#measure=chest-flat&cm=52) so a shared link reopens the same comparison.
const h = new URLSearchParams(location.hash.slice(1));
if (MEASURES[h.get('measure')] && [...typeEl.options].some((o) => o.value === h.get('measure'))) typeEl.value = h.get('measure');
if (h.get('cm')) { cmEl.value = h.get('cm'); render(); }

form.addEventListener('submit', (ev) => {
  ev.preventDefault();
  history.replaceState(null, '', `${location.pathname}${location.search}#measure=${encodeURIComponent(typeEl.value)}&cm=${encodeURIComponent(cmEl.value)}`);
  render();
});
