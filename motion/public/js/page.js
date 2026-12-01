// Mounts players on [data-stage] figures and wires the copy buttons and animation chips.
import { Player } from './player.js';

const dataEl = document.getElementById('page-data');
const data = dataEl ? JSON.parse(dataEl.textContent) : { docs: {} };
const players = [];
const review = document.querySelector('[data-review]');
for (const fig of document.querySelectorAll('[data-stage]')) {
  const doc = data.docs?.[fig.dataset.stage];
  const host = fig.querySelector('.canvas');
  if (!doc) { host.textContent = 'Trống'; continue; }
  players.push(new Player(host, doc, { controls: fig.dataset.controls ? fig.querySelector('.controls') : null, transparent: Boolean(data.transparent), sharedClock: Boolean(review) }));
}

if (review && players.length === 2) {
  const tools = review.querySelector('.review-tools');
  const sides = [...tools.querySelectorAll('[data-side]')];
  const motions = [...tools.querySelectorAll('[data-review-anim]')];
  const pause = tools.querySelector('[data-review-pause]');
  players.forEach((player, i) => {
    player.onInput = (name, value) => {
      const other = players[1 - i];
      if (other.machine?.input(name)?.type === player.machine.input(name)?.type) {
        other.machine.set(name, value);
        other.syncControls();
      }
    };
  });
  let selected = motions[0]?.dataset.reviewAnim ?? null;
  let paused = false;
  function show(side) {
    for (const fig of review.querySelectorAll('[data-stage]')) fig.hidden = fig.dataset.stage !== side;
    for (const b of sides) b.setAttribute('aria-pressed', String(b.dataset.side === side));
  }
  function run(animation) {
    selected = animation;
    paused = false;
    pause.textContent = 'Tạm dừng';
    for (const player of players) {
      player.restart(animation ?? (player.machine ? null : player.doc.anims[0]?.name ?? null));
      player.controls.hidden = Boolean(animation);
    }
    for (const b of motions) b.setAttribute('aria-pressed', String(b.dataset.reviewAnim === animation));
  }
  for (const b of sides) b.addEventListener('click', () => show(b.dataset.side));
  for (const b of motions) b.addEventListener('click', () => run(b.dataset.reviewAnim));
  tools.querySelector('[data-review-live]').addEventListener('click', () => run(null));
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.textContent = paused ? 'Tiếp tục' : 'Tạm dừng';
  });
  tools.querySelector('[data-review-replay]').addEventListener('click', () => run(selected));
  tools.hidden = false;
  show('after');
  run(selected);
  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused) for (const player of players) if (player.playing) player.step(dt);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

for (const panel of document.querySelectorAll('[data-edit-request]')) {
  const message = panel.querySelector('[data-edit-message]');
  const output = panel.querySelector('[data-edit-output]');
  const status = panel.querySelector('[data-edit-status]');
  panel.querySelector('[data-edit-copy]').addEventListener('click', async () => {
    const request = message.value.trim();
    if (!request) {
      status.textContent = 'Nhập điều bạn muốn sửa.';
      message.focus();
      return;
    }
    const target = panel.querySelector('[data-edit-target]').value;
    output.value = [panel.querySelector('[data-edit-context]').textContent, target, request].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(output.value);
      output.hidden = true;
      status.textContent = 'Đã chép. Dán yêu cầu vào trợ lý AI bạn đang dùng.';
    } catch {
      output.hidden = false;
      output.focus();
      output.select();
      status.textContent = 'Yêu cầu đã được chọn. Hãy chép rồi dán vào trợ lý AI.';
    }
  });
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
