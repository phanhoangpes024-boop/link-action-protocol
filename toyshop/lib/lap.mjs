import { config, orderUrl } from './catalog.mjs';
const tracking = /^(utm_.*|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|igshid|mc_cid|mc_eid|_ga|_gl|ref|ref_src|srsltid|si)$/;
const normalize = value => String(value ?? '').trim().toLowerCase();
export function resolve(url, cfg = config, kind = 'order') {
  const read = kind === 'read', params = url.searchParams, origin = url.origin;
  const issues = [], allowed = read ? ['category'] : ['item', 'qty', 'payment', 'expected_total'];
  const defaultLink = read ? `${origin}/catalog?category=${cfg.categories[0].code}` : orderUrl(origin, cfg.products[0].code);
  const add = (code, param, message, suggestions = [{ label: 'Xem lựa chọn hợp lệ', url: defaultLink }]) => issues.push({ code, param, message, suggestions });
  // INV-2: never echo unknown or personal values into HTML/JSON.
  for (const key of new Set(params.keys())) {
    if (!allowed.includes(key) && key !== 'lap' && !tracking.test(key)) add('invalid_param', 'query', `Tham số chưa khai báo. Dùng ${allowed.join(', ')}; tên, điện thoại, địa chỉ chỉ điền sau dấu #.`);
    if (allowed.includes(key) && params.getAll(key).length > 1) add('invalid_param', key, 'Mỗi tham số chỉ được xuất hiện một lần.');
  }
  if (read) {
    const category = normalize(params.get('category'));
    if (category && !cfg.categories.some(c => c.code === category)) add('unknown_code', 'category', 'Danh mục chưa có trong cửa hàng.', cfg.categories.map(c => ({ label: c.name, url: `${origin}/catalog?category=${c.code}` })));
    return { lap: '1.0', action: cfg.actions.read, status: issues.length ? 'invalid' : 'ready', summary: 'Danh mục đồ chơi demo và giá chính thức.', understood: { category: cfg.categories.some(c => c.code === category) ? category : '', products: cfg.products.filter(p => !category || p.category === category) }, effects: [], issues, risk: 'R0', commit: { via: 'none', consent: 'none' }, canonical_url: `${origin}/catalog${category && cfg.categories.some(c => c.code === category) ? '?category=' + category : ''}` };
  }
  const item = normalize(params.get('item')), product = cfg.products.find(p => p.code === item);
  const qtyRaw = params.get('qty') ?? '1', qty = /^\d+$/.test(qtyRaw) ? Number(qtyRaw) : NaN;
  const payment = normalize(params.get('payment') ?? 'cod');
  if (!product) add(item ? 'unknown_code' : 'missing_param', 'item', 'Hãy chọn một món đồ chơi hợp lệ.', cfg.products.map(p => ({ label: p.name, url: orderUrl(origin, p.code) })));
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > 10) add('out_of_range', 'qty', 'Số lượng cần là số nguyên từ 1 đến 10.', [{ label: 'Chọn 1 sản phẩm', url: orderUrl(origin, product?.code ?? cfg.products[0].code) }]);
  if (!['cod', 'qr'].includes(payment)) add('invalid_param', 'payment', 'Chọn COD hoặc QR giả lập.', ['cod', 'qr'].map(p => ({ label: p === 'cod' ? 'Thanh toán COD' : 'QR giả lập', url: orderUrl(origin, product?.code ?? cfg.products[0].code, 1, p) })));
  if (product && qty > product.stock) add('unavailable', 'qty', 'Số lượng này hiện không đủ trong bản demo.');
  const validQty = Number.isSafeInteger(qty) && qty >= 1 && qty <= 10;
  const subtotal = product && validQty ? product.price * qty : 0;
  const shipping = subtotal >= cfg.freeShippingFrom ? 0 : cfg.shipping, total = subtotal ? subtotal + shipping : 0;
  // INV-3, C-05: agent-quoted prices are comparison-only, never price inputs.
  if (params.has('expected_total') && (!/^\d+$/.test(params.get('expected_total')) || Number(params.get('expected_total')) !== total)) add('value_updated', 'expected_total', 'Giá dự kiến khác tổng tiền máy chủ tính. Vui lòng kiểm tra giá hiện tại.', [{ label: 'Dùng giá hiện tại', url: orderUrl(origin, product?.code ?? cfg.products[0].code, validQty ? qty : 1, ['cod','qr'].includes(payment) ? payment : 'cod') }]);
  const blocking = issues.some(i => i.code !== 'value_updated');
  const canonical = orderUrl(origin, product?.code ?? cfg.products[0].code, validQty ? qty : 1, ['cod', 'qr'].includes(payment) ? payment : 'cod');
  return { lap: '1.0', action: cfg.actions.order, status: blocking ? (issues.some(i => i.code === 'missing_param') ? 'needs_input' : 'invalid') : 'ready', summary: product ? `${qty} × ${product.name} - đơn hàng mô phỏng, không thu tiền thật.` : 'Chọn đồ chơi để chuẩn bị đơn demo.', understood: { item: product?.code ?? null, qty: validQty ? qty : null, payment: ['cod', 'qr'].includes(payment) ? payment : null, ...(product ? { product, subtotal, shipping, total } : {}), seen_version: product && validQty ? `${cfg.updated}|${product.code}|${product.price}|${product.stock}|${qty}|${shipping}|${payment}` : '' }, effects: [{ type: 'create_demo_order', target: product?.name ?? 'Đơn hàng demo', amount: total, currency: 'VND', when: 'on_commit', detail: 'Chỉ lưu đơn mô phỏng; không thu tiền, không giao hàng.' }], issues, risk: 'R2', commit: { via: 'page', consent: 'interactive' }, canonical_url: canonical, next: [{ label: 'Biên nhận đơn hàng', url_template: `${origin}/r/{id}` }] };
}
export async function hash(text) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(n => n.toString(16).padStart(2, '0')).join('');
}
export function randomId(prefix = '') { return prefix + crypto.randomUUID().replaceAll('-', '').toUpperCase(); }
