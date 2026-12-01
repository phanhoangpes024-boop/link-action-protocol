// The import page: sheet pictures -> traced paths -> a rigged character, all in the browser with the same core files
// the server uses. One body sheet (or the older dressed sheet) and any number of clothes sheets, dropped in any
// order: the body becomes the bare body on the skeleton, each clothes sheet an outfit over it. Only the resulting ops
// are posted, and only when the person clicks Create.
import { traceLineArt } from './core/trace.js';
import { SHEETS, autoRig, sheetKind } from './core/rig.js';
import { apply, emptyDoc } from './core/ops.js';
import { Player } from './player.js';

const $ = (id) => document.getElementById(id);
const MAX_SIDE = 1600;
const KIND_VI = { body: 'bảng thân', clothes: 'bảng quần áo', dressed: 'bảng nhân vật mặc sẵn đồ (kiểu cũ)' };
let sheets = []; // { traced, canvas, kind }
let player = null, busy = false;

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

/** The picture with a dashed box and the role of every part found on it. */
function sheetCanvas(source, t, kind) {
  const c = document.createElement('canvas');
  const k = Math.min(1, 900 / source.width);
  c.width = Math.round(source.width * k);
  c.height = Math.round(source.height * k);
  const g = c.getContext('2d');
  g.drawImage(source, 0, 0, c.width, c.height);
  g.font = `600 ${Math.max(11, Math.round(14 * k * 1.4))}px system-ui, sans-serif`;
  const roles = kind ? SHEETS[kind].flat() : null;
  t.parts.forEach((p, i) => {
    const [x0, y0, x1, y1] = p.box.map((v) => v * k);
    g.strokeStyle = kind ? '#2bb3a3' : '#d9822b';
    g.lineWidth = 2;
    g.setLineDash([6, 4]);
    g.strokeRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6);
    const label = roles?.[i] ?? p.name;
    const w = g.measureText(label).width;
    g.fillStyle = kind ? '#1f2430' : '#8a4b0f';
    g.fillRect(x0 - 3, Math.max(0, y0 - 22), w + 8, 18);
    g.fillStyle = '#fff';
    g.fillText(label, x0 + 1, Math.max(14, y0 - 8));
  });
  c.setAttribute('aria-label', `${kind ? KIND_VI[kind] : 'bảng chưa nhận ra'} với tên từng mảnh`);
  return c;
}

function show(doc) {
  if (player) cancelAnimationFrame(player.raf);
  $('stage').replaceChildren();
  player = new Player($('stage'), doc, { controls: $('controls') });
}

/** The body (or dressed) sheet first, then every clothes sheet in the order dropped, each an outfit. */
function rig() {
  const name = $('title').value.trim() || 'Nhân vật';
  const body = sheets.find((s) => s.kind !== 'clothes') ?? sheets[0];
  const clothes = sheets.filter((s) => s !== body && s.kind === 'clothes').map((s) => s.traced);
  const r = autoRig(body.traced, { name, clothes });
  const res = apply(emptyDoc(), r.ops, { post: true });
  return { r, res, body };
}

function render() {
  $('sheets').replaceChildren(...sheets.map((s, i) => {
    const fig = document.createElement('figure');
    fig.className = 'card sheet';
    const cap = document.createElement('figcaption');
    const outfitNo = sheets.filter((x, j) => j < i && x.kind === 'clothes').length + 1;
    cap.textContent = `${s.kind ? KIND_VI[s.kind] : 'Chưa nhận ra'} · ${s.traced.parts.length} mảnh${s.kind === 'clothes' ? ` · bộ Outfit${outfitNo}` : ''} `;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'linkish';
    del.textContent = 'Bỏ ảnh này';
    del.addEventListener('click', () => { sheets.splice(i, 1); update(); });
    cap.append(del);
    fig.append(cap, s.canvas);
    return fig;
  }));
}

function update() {
  render();
  if (!sheets.length) { $('result').hidden = true; $('create').hidden = true; say(''); notes([]); return; }
  $('result').hidden = false;
  const hasBody = sheets.some((s) => s.kind === 'body' || s.kind === 'dressed');
  const nClothes = sheets.filter((s) => s.kind === 'clothes').length;
  const { r, res } = rig();
  const list = [...r.notes];
  if (hasBody && sheets.some((s) => !s.kind)) list.push('Có ảnh chưa nhận ra là bảng thân hay bảng quần áo; ảnh đó được bỏ qua.');
  if (res.issues.length) list.push(...res.issues.slice(0, 3).map((i) => i.message));
  notes(list.filter(Boolean));
  show(res.doc);
  $('ref-row').hidden = !res.doc.nodes.some((n) => n.name === 'Reference');
  $('ref').setAttribute('aria-pressed', 'false');
  $('create').hidden = Boolean(res.issues.length);
  if (!r.ok) say(hasBody ? `Chưa gắn xương được: ${r.notes[0] ?? ''}` : 'Đã có bảng quần áo. Thả thêm bảng thân: quần áo sẽ được mặc lên thân đó.');
  else if (r.kind === 'body') say(`Xong: thân trần trên bộ xương${nClothes ? ` và ${nClothes} bộ đồ` : ''}, ${res.doc.nodes.length} phần, ${res.doc.anims.length} hoạt ảnh. Bấm Thân trần, Có da, Mặc đồ để xem từng tầng. ${nClothes ? 'Thả thêm bảng quần áo để có thêm bộ.' : 'Thả bảng quần áo để mặc đồ cho nhân vật.'}`);
  else say(`Xong: ${res.doc.nodes.length} phần, ${res.doc.anims.length} hoạt ảnh (bảng kiểu cũ, không tách thân và quần áo).`);
}

async function load(blob) {
  if (busy) return;
  busy = true;
  try {
    say('Đang đọc ảnh...');
    const { canvas, img } = await pixelsOf(blob);
    await new Promise((ok) => setTimeout(ok, 20)); // let the status paint before the heavy part
    say('Đang tách các mảnh...');
    const traced = traceLineArt({ width: img.width, height: img.height, data: img.data, channels: 4 });
    const kind = sheetKind(traced);
    // A second body sheet replaces the first; clothes sheets add up.
    if (kind === 'body' || kind === 'dressed') sheets = sheets.filter((s) => s.kind === 'clothes');
    sheets.push({ traced, kind, canvas: sheetCanvas(canvas, traced, kind) });
    update();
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

const loadAll = (files) => { const imgs = [...files].filter((x) => x.type.startsWith('image/')); if (!imgs.length) return say('Hãy thả một file ảnh.'); imgs.reduce((p, f) => p.then(() => load(f)), Promise.resolve()); };
$('file').addEventListener('change', () => loadAll($('file').files));
const drop = $('drop');
drop.addEventListener('dragover', (ev) => { ev.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (ev) => { ev.preventDefault(); drop.classList.remove('over'); loadAll(ev.dataTransfer.files); });
drop.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); $('file').click(); } });
document.addEventListener('paste', (ev) => {
  const item = [...(ev.clipboardData?.items ?? [])].find((x) => x.type.startsWith('image/'));
  if (item) load(item.getAsFile());
});
for (const b of document.querySelectorAll('[data-src]')) {
  b.addEventListener('click', async () => {
    say('Đang tải ảnh mẫu...');
    await load(await (await fetch(b.dataset.src)).blob());
  });
}

$('create').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!sheets.length || busy) return;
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
