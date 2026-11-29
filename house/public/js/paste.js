// Paste a long plan: it is checked here and kept in this browser's localStorage only, never sent to the server.
import { readPlanText } from '/js/core.js';
import { resolvePlan } from '/js/resolve.js';

const STORE = 'nhamo:plans';
const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } };
const save = (list) => localStorage.setItem(STORE, JSON.stringify(list.slice(0, 50)));
const id = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');

function render() {
  const list = load();
  const ul = document.getElementById('saved');
  ul.innerHTML = '';
  if (!list.length) { ul.innerHTML = '<li class="muted">Chưa có.</li>'; return; }
  for (const p of list) {
    const li = document.createElement('li');
    const a = document.createElement('a'); a.href = `/plan#local=${p.id}`; a.textContent = p.title;
    const when = document.createElement('small'); when.textContent = ' · ' + new Date(p.saved).toLocaleString('vi-VN');
    const del = document.createElement('button'); del.type = 'button'; del.className = 'btn small ghost'; del.textContent = 'Xóa';
    del.addEventListener('click', () => { save(load().filter((x) => x.id !== p.id)); render(); });
    li.append(a, when, ' ', del);
    ul.append(li);
  }
}

document.getElementById('paste-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const text = document.getElementById('paste-text').value;
  const fields = readPlanText(text);
  const r = resolvePlan(fields, location.origin);
  if (r.empty) { alert('Chưa đọc được bản thiết kế. Cần ít nhất dòng lot=... và f1=...'); return; }
  const entry = { id: id(), title: r.plan.title || `Nhà ${r.plan.lot[0]}x${r.plan.lot[1]}, ${r.plan.floors.length} tầng`, text, saved: Date.now() };
  save([entry, ...load()]);
  location.href = `/plan#local=${entry.id}`;
});
render();
