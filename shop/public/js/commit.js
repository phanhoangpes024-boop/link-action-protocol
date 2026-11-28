// Commit forms (hold, cancel, quote request, size exchange, owner draft).
// - Prefill: personal data may arrive only in the URL fragment (INV-2). It is read here, shown in editable
//   fields, flagged as prefilled, then removed from the address bar (spec 5.2, SEC-5).
// - Each form gets one idempotency key, so a double click or a retry never creates two records (INV-6).
// - On 409 (changed, sold out) the page shows what happened and the links to fix it; nothing was held.

// Canonical prefill keys (spec 8): the form fields use the same names.
const PREFILL = { name: 'name', phone: 'phone', note: 'note' };

function prefillFromFragment(form) {
  if (!location.hash || location.hash.length < 2) return;
  const params = new URLSearchParams(location.hash.slice(1));
  let used = false;
  for (const [key, value] of params) {
    const field = form.elements.namedItem(PREFILL[key] ?? '');
    if (field && 'value' in field && !field.value) { field.value = value.slice(0, 300); used = true; }
  }
  history.replaceState(null, '', location.pathname + location.search);
  const note = form.querySelector('.prefill-note');
  if (used && note) note.hidden = false;
}

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

function showError(form, body) {
  const box = form.querySelector('.form-error');
  if (!box) return;
  box.replaceChildren();
  const p = document.createElement('p');
  p.textContent = body?.message ?? 'Chưa gửi được, thử lại.';
  box.append(p);
  if (body?.issues?.length) {
    const ul = document.createElement('ul');
    for (const issue of body.issues) for (const s of issue.suggestions ?? []) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = s.url; a.textContent = s.label;
      li.append(a); ul.append(li);
    }
    if (ul.childElementCount) box.append(ul);
  }
  box.hidden = false;
}

for (const form of document.querySelectorAll('form[data-kind]')) {
  const kind = form.dataset.kind;
  if (kind === 'logout') continue;
  if (kind === 'hold' || kind === 'quote') prefillFromFragment(form);
  const idem = form.elements.namedItem('idempotency_key');
  if (idem) idem.value = newKey();
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    const label = button.textContent;
    button.textContent = 'Đang gửi...';
    try {
      const data = Object.fromEntries(new FormData(form));
      const r = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Idempotency-Key': data.idempotency_key }, body: JSON.stringify(data) });
      const body = await r.json().catch(() => ({}));
      if (r.ok && body.receipt_url) { location.assign(body.receipt_url); return; }
      showError(form, body);
    } catch {
      showError(form, { message: 'Mất kết nối, thử lại. Bấm lại không tạo trùng.' });
    }
    button.disabled = false;
    button.textContent = label;
  });
}
