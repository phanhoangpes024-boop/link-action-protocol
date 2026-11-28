// Remember hold receipts opened on this device (localStorage only) and list them with their live state.
const KEY = 'nep:holds';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };

const marker = document.getElementById('receipt-id');
if (marker?.dataset.hold) {
  const ids = read().filter((x) => x !== marker.dataset.hold);
  ids.unshift(marker.dataset.hold);
  localStorage.setItem(KEY, JSON.stringify(ids.slice(0, 20)));
}

const list = document.getElementById('my-holds');
if (list) {
  const ids = read();
  if (ids.length) list.replaceChildren();
  const label = { committed: 'Đang giữ', cancelled: 'Đã hủy', expired: 'Đã hết hạn' };
  for (const id of ids) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `/hold/${id}`; a.textContent = id;
    li.append(a);
    list.append(li);
    fetch(`/hold/${id}?lap=json`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) li.append(` · ${label[d.state] ?? d.state} · ${d.result.items.length} món tại ${d.result.branch}`); });
  }
}
