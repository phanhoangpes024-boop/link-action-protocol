// The import page: a parts sheet picture -> traced paths -> a rigged character, all in the browser with the same
// core files the server uses. Only the resulting ops are posted, and only when the person clicks Create.
import { traceLineArt } from './core/trace.js';
import { SHEET_PARTS, autoRig } from './core/rig.js';
import { apply, emptyDoc } from './core/ops.js';
import { Player } from './player.js';

const $ = (id) => document.getElementById(id);
const MAX_SIDE = 1600;
let traced = null, player = null, busy = false;

const say = (text) => { $('status').textContent = text; };
function notes(list) {
  $('notes').replaceChildren(...list.map((n) => { const li = document.createElement('li'); li.textContent = n; return li; }));
}

async function pixelsOf(blob) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return { canvas: c, img: g.getImageData(0, 0, c.width, c.height) };
}

function drawSheet(source, t, ok) {
  const c = $('sheet');
  const k = Math.min(1, 900 / source.width);
  c.width = Math.round(source.width * k);
  c.height = Math.round(source.height * k);
  const g = c.getContext('2d');
  g.drawImage(source, 0, 0, c.width, c.height);
  g.font = `600 ${Math.max(11, Math.round(14 * k * 1.4))}px system-ui, sans-serif`;
  t.parts.forEach((p, i) => {
    const [x0, y0, x1, y1] = p.box.map((v) => v * k);
    g.strokeStyle = ok ? '#2bb3a3' : '#d9822b';
    g.lineWidth = 2;
    g.setLineDash([6, 4]);
    g.strokeRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6);
    const label = ok ? SHEET_PARTS[i] : p.name;
    const w = g.measureText(label).width;
    g.fillStyle = ok ? '#1f2430' : '#8a4b0f';
    g.fillRect(x0 - 3, Math.max(0, y0 - 22), w + 8, 18);
    g.fillStyle = '#fff';
    g.fillText(label, x0 + 1, Math.max(14, y0 - 8));
  });
}

function show(doc) {
  if (player) cancelAnimationFrame(player.raf);
  $('stage').replaceChildren();
  player = new Player($('stage'), doc, { controls: $('controls') });
}

function rig() {
  const name = $('title').value.trim() || 'Nhân vật';
  const r = autoRig(traced, { name });
  const res = apply(emptyDoc(), r.ops, { post: true });
  return { r, res };
}

async function load(blob) {
  if (busy) return;
  busy = true;
  try {
    say('Đang đọc ảnh...');
    const { canvas, img } = await pixelsOf(blob);
    await new Promise((ok) => setTimeout(ok, 20)); // let the status paint before the heavy part
    say('Đang tách các mảnh...');
    const t0 = performance.now();
    traced = traceLineArt({ width: img.width, height: img.height, data: img.data, channels: 4 });
    const { r, res } = rig();
    const ms = Math.round(performance.now() - t0);
    const list = [...r.notes];
    if (!traced.colored && r.ok) list.push('Ảnh chỉ có nét đen nên phần mềm tô màu mặc định; vẽ theo prompt mới (tô màu phẳng) để giữ màu của bạn.');
    if (res.issues.length) list.push(...res.issues.slice(0, 3).map((i) => i.message));
    notes(list);
    drawSheet(canvas, traced, r.ok);
    $('result').hidden = false;
    show(res.doc);
    $('ref-row').hidden = !res.doc.nodes.some((n) => n.name === 'Reference');
    $('ref').setAttribute('aria-pressed', 'false');
    $('create').hidden = Boolean(res.issues.length);
    say(r.ok
      ? `Xong trong ${ms} ms: ${traced.parts.length} mảnh, ${res.doc.nodes.length} phần, ${res.doc.anims.length} hoạt ảnh. Thử nhân vật bên phải rồi bấm Tạo dự án.`
      : `Tìm thấy ${traced.parts.length} mảnh nhưng chưa đúng quy ước, nên chưa gắn xương được. Vẫn tạo dự án được: AI ráp lại các mảnh bằng link.`);
  } catch (err) {
    say(`Không đọc được ảnh này (${err.message}). Thử ảnh PNG hoặc JPG khác.`);
  } finally {
    busy = false;
  }
}

// Show the whole character as drawn over the rig, to compare proportions.
$('ref').addEventListener('click', () => {
  const doc = player?.doc;
  const ref = doc?.nodes.find((n) => n.name === 'Reference');
  if (!ref) return;
  ref.props.visible = !ref.props.visible;
  $('ref').setAttribute('aria-pressed', String(ref.props.visible));
  show(doc);
});

$('file').addEventListener('change', () => { const f = $('file').files[0]; if (f) load(f); });
const drop = $('drop');
drop.addEventListener('dragover', (ev) => { ev.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (ev) => {
  ev.preventDefault();
  drop.classList.remove('over');
  const f = [...ev.dataTransfer.files].find((x) => x.type.startsWith('image/'));
  if (f) load(f); else say('Hãy thả một file ảnh.');
});
drop.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); $('file').click(); } });
document.addEventListener('paste', (ev) => {
  const item = [...(ev.clipboardData?.items ?? [])].find((x) => x.type.startsWith('image/'));
  if (item) load(item.getAsFile());
});
$('sample').addEventListener('click', async () => {
  say('Đang tải ảnh mẫu...');
  load(await (await fetch($('sample').dataset.src)).blob());
});

$('create').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!traced || busy) return;
  busy = true;
  const button = $('create').querySelector('button');
  button.disabled = true;
  try {
    const { r } = rig();
    const res = await fetch('/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ ops: r.ops }),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.message ?? res.status);
    location.href = out.url;
  } catch (err) {
    say(`Chưa tạo được dự án: ${err.message}`);
    button.disabled = false;
  } finally {
    busy = false;
  }
});
