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

const saveCopy = document.querySelector('[data-save-copy]');
if (saveCopy) {
  saveCopy.hidden = false;
  const form = saveCopy.form;
  const status = document.querySelector('[data-save-status]');
  let saved;
  async function saveProject() {
    const response = await fetch(form.action, {
      method: 'POST', body: new URLSearchParams(new FormData(form)),
      headers: { Accept: 'application/vnd.lap+json' },
    });
    if (!response.ok) throw new Error(String(response.status));
    const receipt = await response.json();
    const link = document.createElement('a');
    link.href = receipt.project_url;
    link.textContent = link.href;
    const receiptLink = document.createElement('a');
    receiptLink.href = receipt.receipt_url;
    receiptLink.textContent = 'Biên nhận';
    form.after(link, document.createTextNode(' · '), receiptLink);
    form.querySelector('[type="submit"]').hidden = true;
    form.querySelector('.small').hidden = true;
    document.querySelector('[data-unsaved]').hidden = true;
    saveCopy.textContent = 'Chép lại link';
    saved = link.href;
    return saved;
  }
  async function copyProject(url) {
    try {
      // Safari requires starting the clipboard operation inside the click, before the POST resolves.
      if (window.ClipboardItem && navigator.clipboard?.write) {
        const blob = url.then(value => new Blob([value], { type: 'text/plain' }));
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
      } else {
        const value = await url;
        await navigator.clipboard.writeText(value);
      }
      return true;
    } catch { return false; }
  }
  saveCopy.addEventListener('click', async () => {
    // INV-4 / INV-6: submit the reviewed form on click, keeping its token and idempotency key for retries.
    const buttons = form.querySelectorAll('button');
    for (const b of buttons) b.disabled = true;
    try {
      if (!saved) status.textContent = 'Đang lưu dự án…';
      const url = saved ? Promise.resolve(saved) : saveProject();
      const [, copied] = await Promise.all([url, copyProject(url)]);
      status.textContent = copied ? 'Đã lưu và chép link dự án.' : 'Đã lưu dự án. Bạn có thể chép link ở trên.';
    } catch {
      status.textContent = 'Chưa xác nhận được kết quả lưu. Bạn có thể bấm lại để thử.';
    } finally {
      for (const b of buttons) b.disabled = false;
    }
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
