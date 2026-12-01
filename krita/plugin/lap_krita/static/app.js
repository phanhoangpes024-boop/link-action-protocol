'use strict';
const $ = (id) => document.getElementById(id);
const initial = JSON.parse($('initial').textContent);
const query = new URLSearchParams(initial.query);
const fragment = new URLSearchParams(location.hash.slice(1));
const text = fragment.get('text') || '';
// INV-2: content in fragments is read locally, flagged and removed immediately.
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
$('text').value = text;
if (text) $('prefill').textContent = 'Đã điền từ link  -  anh kiểm tra lại nhé';
$('mode').value = initial.path === '/edit' ? '/edit' : '/create';
for (const field of ['width', 'height', 'background']) $(field).value = initial.defaults[field];
for (const field of ['width', 'height']) $(field).max = initial.limits.canvas;
for (const key of ['width', 'height', 'background', 'ops']) if (query.has(key)) $(key).value = query.get(key);
$('document').value = query.get('id') || '';
if (!$('ops').value) $('ops').value = initial.example_ops;
let prepared = null;
let busy = false;
let revision = 0;
let key = null;
function invalidate() { revision++; prepared = null; key = null; $('apply').disabled = true; }
$('edit-form').addEventListener('input', invalidate);
function requestData() {
  const params = new URLSearchParams({ops: $('ops').value});
  if ($('mode').value === '/create') {
    for (const field of ['width', 'height', 'background']) params.set(field, $(field).value);
  } else params.set('id', $('document').value);
  return {path: $('mode').value, query: params.toString(), text: $('text').value};
}
function lines(value) {
  if (!value) return [];
  const result = value.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/);
  if (result.at(-1) === '') result.pop();
  return result;
}
async function contentHash(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function displayImages(body, content) {
  $('before').src = body.images.before;
  let after = body.images.after;
  if (body.text_commands.length) {
    // SEC-5: fragment text never goes to /preview, including automatic previews.
    // Only a digest and line count leave the browser before confirmation.
    const image = new Image(); image.src = after; await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d'); ctx.drawImage(image,0,0);
    ctx.scale(canvas.width/body.resolution.understood.width,canvas.height/body.resolution.understood.height);
    const contentLines = lines(content);
    for (const cmd of body.text_commands) {
      ctx.fillStyle = '#' + (cmd.color || 'ff765e');
      ctx.font = `${Math.round(cmd.size || 48)}px "Segoe UI", sans-serif`;
      ctx.textBaseline = 'alphabetic';
      const at = cmd.at || [40,80]; ctx.fillText(contentLines[cmd.target],at[0],at[1]);
    }
    after = canvas.toDataURL('image/png');
    $('effect').textContent = 'Mở bản mới có layer và chia sẻ kết quả với LAP trên máy này. Nét chữ có thể khác nhẹ khi mở trong Krita.';
  }
  $('after').src = after;
  for (const side of ['before','after']) $(side).parentElement.classList.add('ready');
}
async function post(path, data, extra = {}) {
  const response = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json', 'X-LAP-CSRF': initial.csrf, ...extra}, body: JSON.stringify(data)});
  const body = await response.json();
  return {response, body};
}
function showIssues(issues) {
  const panel = $('issues'); panel.replaceChildren();
  for (const issue of issues || []) {
    const row = document.createElement('div'); row.textContent = issue.message + ' ';
    for (const suggestion of issue.suggestions || []) {
      const a = document.createElement('a'); a.textContent = suggestion.label; a.href = suggestion.url; row.append(a);
    }
    panel.append(row);
  }
}
async function preview(event, useInitial = false) {
  if (event) event.preventDefault();
  if (busy) return;
  busy = true; invalidate();
  const currentRevision = revision;
  $('preview').disabled = true; $('status').textContent = 'Krita đang dựng bản xem trước…';
  try {
    const data = useInitial ? {path: initial.path, query: initial.query, text: $('text').value} : requestData();
    const content = data.text;
    data.text_hash = await contentHash(content); data.text_lines = lines(content).length;
    delete data.text;
    const {response, body} = await post('/preview', data);
    if (revision !== currentRevision) { $('status').textContent = 'Thông số đã đổi  -  hãy xem trước lại'; return; }
    showIssues(body.resolution?.issues || body.issues);
    if (!response.ok || !body.preview) { $('status').textContent = body.message || 'Cần sửa phương án trước khi tiếp tục'; return; }
    await displayImages(body,content);
    if (revision !== currentRevision) return;
    prepared = body; key = crypto.randomUUID();
    const info = body.resolution.understood;
    $('status').textContent = `${info.width} × ${info.height} px · ${info.operations} bước · ${info.layers} layer`;
    $('apply').disabled = false;
  } catch { $('status').textContent = 'Không kết nối được Krita. Kiểm tra plugin rồi thử lại.'; }
  finally { busy = false; $('preview').disabled = false; }
}
$('edit-form').addEventListener('submit', preview);
$('apply').addEventListener('click', async () => {
  if (!prepared || busy) return;
  busy = true; $('apply').disabled = true; $('status').textContent = 'Đang mở kết quả trong Krita…';
  try {
    const {response, body} = await post('/commit', {preview: prepared.preview, seen_version: prepared.resolution.version, text: $('text').value}, {'Idempotency-Key': key});
    if (response.ok) { location.assign(body.receipt_url); return; }
    showIssues(body.resolution?.issues || body.issues);
    $('status').textContent = body.message || 'Cần xem trước lại';
    if (response.status === 409) invalidate();
  } catch { $('status').textContent = 'Kết nối bị gián đoạn. Bấm lại để lấy cùng biên nhận.'; }
  finally { busy = false; $('apply').disabled = !prepared; }
});
if (initial.path !== '/') preview(null, true);
