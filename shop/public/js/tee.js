// tee.design (render): the design lives in the URL fragment, drawn and priced instantly in the browser.
// The shared link reopens exactly the same design. The quote page uses the same parameters as a query.
import { parseDesign, quoteFor, teeSvg, designParams } from './lib/tee.js';

const pricing = await fetch('/data/tee-pricing.json').then((r) => r.json());
const form = document.getElementById('tee-form');
const front = document.getElementById('tee-front');
const back = document.getElementById('tee-back');
const priceBox = document.getElementById('tee-price');
const issuesBox = document.getElementById('tee-issues');
const quoteLink = document.getElementById('tee-quote');
const money = (n) => `${Math.round(n).toLocaleString('vi-VN')}đ`;

// Start from the fragment (shared link), falling back to the defaults.
const start = new URLSearchParams(location.hash.slice(1));
const initial = parseDesign(start, pricing).design;
for (const [k, v] of Object.entries(initial)) if (form.elements.namedItem(k)) form.elements.namedItem(k).value = v;
if (start.get('sl')) form.elements.namedItem('sl').value = start.get('sl');

function svgInto(node, markup) {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  node.replaceChildren(document.importNode(doc.documentElement, true));
}

function update() {
  const params = new URLSearchParams(new FormData(form));
  const { design, issues } = parseDesign(params, pricing);
  svgInto(front, teeSvg(design, 'front', pricing.palette, { title: 'Mặt trước' }));
  svgInto(back, teeSvg(design, 'back', pricing.palette, { title: 'Mặt sau' }));
  const qty = params.get('sl');
  const q = quoteFor(design, qty, pricing);
  issuesBox.replaceChildren(...[...issues, ...q.issues].map((i) => { const p = document.createElement('p'); p.className = 'notice warn'; p.textContent = i.message; return p; }));
  priceBox.textContent = q.total ? `${q.qty} áo × ${money(q.perTee)}${q.setup ? ` + khuôn in ${money(q.setup)}` : ''} = ${money(q.total)} (dự tính)` : 'Nhập số lượng để xem giá.';
  const dp = new URLSearchParams(designParams(design));
  history.replaceState(null, '', `${location.pathname}#${dp}${qty ? `&sl=${encodeURIComponent(qty)}` : ''}`);
  dp.set('sl', qty || '1');
  quoteLink.href = `/ao-nhom/bao-gia?${dp}`;
}

form.addEventListener('input', update);
form.addEventListener('change', update);
form.addEventListener('submit', (ev) => ev.preventDefault());
document.getElementById('tee-share').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); priceBox.textContent = 'Đã chép link thiết kế.'; setTimeout(update, 1500); } catch { prompt('Chép link này:', location.href); }
});
update();
