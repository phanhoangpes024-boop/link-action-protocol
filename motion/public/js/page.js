// Mounts players on [data-stage] figures and wires the copy buttons and animation chips.
import { Player } from './player.js';

const dataEl = document.getElementById('page-data');
const data = dataEl ? JSON.parse(dataEl.textContent) : { docs: {} };
const players = [];
for (const fig of document.querySelectorAll('[data-stage]')) {
  const doc = data.docs?.[fig.dataset.stage];
  const host = fig.querySelector('.canvas');
  if (!doc) { host.textContent = 'Trống'; continue; }
  players.push(new Player(host, doc, { controls: fig.dataset.controls ? fig.querySelector('.controls') : null, transparent: Boolean(data.transparent) }));
}

for (const b of document.querySelectorAll('[data-anim]')) {
  b.addEventListener('click', () => {
    const on = players[0]?.setSolo(b.dataset.anim);
    for (const x of document.querySelectorAll('[data-anim]')) x.setAttribute('aria-pressed', String(x.dataset.anim === on));
    players[0]?.svg.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

for (const b of document.querySelectorAll('[data-copy]')) {
  b.addEventListener('click', async () => {
    const text = document.getElementById(b.dataset.copy)?.textContent ?? '';
    try {
      await navigator.clipboard.writeText(text);
      const was = b.textContent;
      b.textContent = 'Đã chép';
      setTimeout(() => { b.textContent = was; }, 1600);
    } catch {
      const r = document.createRange();
      r.selectNodeContents(document.getElementById(b.dataset.copy));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    }
  });
}
