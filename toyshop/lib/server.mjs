import { config, manifest, guide, catalogText, orderUrl } from './catalog.mjs';
import { resolve, hash, randomId } from './lap.mjs';
import { home, checkout, productPage, receiptPage, messagePage, catalogPage } from './views.mjs';

const headers = { 'Cache-Control': 'no-cache', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
const html = (value, status = 200) => new Response(value, { status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'" } });
const wantsJson = request => new URL(request.url).searchParams.get('lap') === 'json' || (request.headers.get('accept') ?? '').includes('application/vnd.lap+json');
const lookupLimits = new Map();
function allowLookup(ip) {
  // SEC-6: ephemeral lookup limits leave GET handlers free of durable writes (INV-1).
  const now = Date.now(), prev = lookupLimits.get(ip);
  if (lookupLimits.size > 5000) lookupLimits.clear();
  const next = prev && prev.until > now ? { ...prev, n: prev.n + 1 } : { n: 1, until: now + 60000 };
  lookupLimits.set(ip, next); return next.n <= 60;
}

export function createHandler(store, cfg = config) {
  return async function handle(request) {
    const url = new URL(request.url), path = url.pathname, origin = url.origin;
    const ip = request.headers.get('cf-connecting-ip') ?? 'local';
    // INV-1, C-02/C-03: every GET branch is a preview or a read, never a commit.
    if (request.method === 'HEAD') { const response = await handle(new Request(request.url, { headers: request.headers })); return new Response(null, { status: response.status, headers: response.headers }); }
    if (request.method === 'GET') {
      if (path === '/') return html(home(origin, cfg));
      if (path === '/.well-known/lap.json') return json(manifest(origin, cfg));
      if (path === '/llms.txt') return new Response(guide(origin, cfg), { headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });
      if (path === '/robots.txt') return new Response('User-agent: *\nAllow: /.well-known/\nAllow: /llms.txt\nAllow: /catalog\nAllow: /checkout\nDisallow: /r/\n', { headers: { ...headers, 'Content-Type': 'text/plain' } });
      if (path === '/catalog') { const r = resolve(url, cfg, 'read'); return wantsJson(request) ? json(r) : html(catalogPage(origin, r, cfg)); }
      const readMatch = path.match(/^\/catalog\/([a-z-]+)\.txt$/);
      if (readMatch && (readMatch[1] === 'all' || cfg.categories.some(c => c.code === readMatch[1]))) return new Response(catalogText(origin, readMatch[1] === 'all' ? null : readMatch[1], cfg), { headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });
      if (path === '/checkout') { const r = resolve(url, cfg); return wantsJson(request) ? json(r) : html(checkout(origin, r, cfg)); }
      if (path === '/product') { const product = cfg.products.find(p => p.code === url.searchParams.get('item')); return product ? html(productPage(origin, product, cfg)) : html(messagePage(origin, 'Chưa tìm thấy đồ chơi', 'Bạn hãy khám phá những món đồ chơi khác trong cửa hàng.', cfg), 404); }
      if (path.startsWith('/r/')) {
        if (!allowLookup(ip)) return json({ error: 'Bạn tra cứu hơi nhanh. Vui lòng thử lại sau một phút.' }, 429);
        const id = path.slice(3);
        if (!/^MT-[A-F0-9]{32}$/.test(id)) return wantsJson(request) ? json({ error: 'Không tìm thấy đơn hàng.' }, 404) : html(messagePage(origin, 'Chưa tìm thấy đơn hàng', 'Kiểm tra lại mã đơn và thử tra cứu trên trang chủ nhé.', cfg), 404);
        const receipt = await store.getReceipt(id);
        if (!receipt) return wantsJson(request) ? json({ error: 'Không tìm thấy đơn hàng.' }, 404) : html(messagePage(origin, 'Chưa tìm thấy đơn hàng', 'Mã đơn này chưa được ghi nhận. Bạn có thể kiểm tra lại ở trang chủ.', cfg), 404);
        return wantsJson(request) ? json(receipt) : html(receiptPage(origin, receipt, cfg));
      }
      if (['/orders','/challenge'].includes(path)) return json({ error: 'Thao tác này chỉ nhận POST từ trang xác nhận.' }, 405);
      return html(messagePage(origin, 'Trang này chưa có', 'Cùng quay về cửa hàng và khám phá nhé.', cfg), 404);
    }
    if (request.method !== 'POST') return json({ error: 'Phương thức không hỗ trợ.' }, 405);
    // SEC-2: interactive commits and challenges require an exact same-origin POST.
    if (request.headers.get('origin') !== origin) return json({ error: 'Hãy xác nhận trực tiếp trên trang của cửa hàng.' }, 403);
    if (!['/orders', '/challenge'].includes(path)) return json({ error: 'Không tìm thấy thao tác.' }, 404);
    if (!(request.headers.get('content-type') ?? '').includes('application/json')) return json({ error: 'Dữ liệu không đúng định dạng.' }, 415);
    if (Number(request.headers.get('content-length') ?? 0) > 16384) return json({ error: 'Dữ liệu quá dài.' }, 413);
    let body;
    try { const text = await request.text(); if (text.length > 16384) return json({ error: 'Dữ liệu quá dài.' }, 413); body = JSON.parse(text); if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error(); } catch { return json({ error: 'Dữ liệu chưa hợp lệ. Vui lòng thử lại.' }, 400); }
    if (!await store.rateLimit('post-ip:' + await hash(ip), 40, 60)) return json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.' }, 429);
    if (path === '/challenge') {
      const a = crypto.getRandomValues(new Uint8Array(1))[0] % 8 + 2, b = crypto.getRandomValues(new Uint8Array(1))[0] % 7 + 2;
      const id = randomId(); await store.putChallenge({ id, answerHash: await hash(`${id}:${a+b}`), expires: Date.now() + 300000 });
      return json({ id, question: `${a} + ${b} = ?`, expires_in: 300, demo: true }, 201);
    }
    const key = request.headers.get('idempotency-key');
    if (!key || !/^[a-zA-Z0-9-]{16,100}$/.test(key)) return json({ error: 'Thiếu mã chống gửi trùng. Vui lòng tải lại trang.' }, 400);
    const { item, qty, payment } = body;
    const next = new URL('/checkout', origin);
    for (const [k,v] of Object.entries({ item, qty, payment })) if (v !== undefined) next.searchParams.set(k, String(v));
    const r = resolve(next, cfg);
    if (r.status !== 'ready') return json({ error: 'Sản phẩm hoặc số lượng chưa hợp lệ.', resolution: r }, 422);
    const method = r.understood.payment;
    const name = typeof body.name === 'string' ? body.name.trim() : '', phone = typeof body.phone === 'string' ? body.phone.replace(/[ .-]/g, '') : '', address = typeof body.address === 'string' ? body.address.trim() : '';
    if (name.length < 2 || name.length > 80 || !/^0\d{9}$/.test(phone) || address.length < 10 || address.length > 300 || /[\u0000-\u001f]/.test(name + phone + address)) return json({ error: 'Kiểm tra họ tên (2–80 ký tự), số điện thoại Việt Nam 10 số và địa chỉ (10–300 ký tự).', fields: ['name', 'phone', 'address'] }, 422);
    if (body.confirmed !== true) return json({ error: 'Vui lòng kiểm tra thông tin và bấm nút xác nhận đơn demo.' }, 422);
    const fingerprint = await hash(JSON.stringify({ item:r.understood.item, qty:r.understood.qty, payment:r.understood.payment, name, phone, address }));
    const existing = await store.findByKey(key);
    if (existing) return existing.fingerprint === fingerprint ? json({ id: existing.id, receipt_url: `${origin}/r/${existing.id}`, receipt: JSON.parse(existing.receipt), replay: true }) : json({ error: 'Mã gửi này đã dùng cho thông tin khác. Vui lòng tải lại trang.', code: 'conflict' }, 409);
    // INV-3, C-08: live values are recomputed immediately before commit.
    if (r.understood.seen_version !== body.seen_version) return json({ error: 'Giá hoặc tình trạng sản phẩm đã thay đổi. Vui lòng kiểm tra lại trước khi xác nhận.', code: 'changed', resolution: r }, 409);
    if (!await store.rateLimit('principal:' + await hash(phone), 8, 300)) return json({ error: 'Số điện thoại này vừa gửi nhiều yêu cầu. Vui lòng thử lại sau ít phút.' }, 429);
    let challengeId = null, answerHash = '';
    if (method === 'cod') {
      challengeId = typeof body.challenge_id === 'string' ? body.challenge_id : '';
      answerHash = await hash(`${challengeId}:${String(body.challenge_answer ?? '').trim()}`);
      if (!await store.validChallenge(challengeId, answerHash)) return json({ error: 'Kết quả xác minh chưa đúng hoặc đã hết hạn. Hãy thử lại câu hỏi mới.', code: 'captcha' }, 422);
    } else if (body.payment_confirmed !== true) return json({ error: 'Bấm “Giả lập đã thanh toán” để xác nhận QR demo.' }, 422);
    const id = randomId('MT-'), at = new Date().toISOString();
    // INV-7, SEC-5: no customer fields are copied into any public response.
    const receipt = { lap: '1.0', id, action: cfg.actions.order, state: 'committed', history: [{ state: 'committed', at }], result: { demo: true, item: r.understood.item, name: r.understood.product.name, qty: r.understood.qty, subtotal: r.understood.subtotal, shipping: r.understood.shipping, total: r.understood.total, currency: 'VND', payment: method, payment_status: method === 'cod' ? 'unpaid' : 'simulated_paid', created_at: at }, links: { self: `${origin}/r/${id}` } };
    const saved = await store.save({ id, idempotency_key: key, fingerprint, challenge_id: challengeId, answerHash, receipt: JSON.stringify(receipt), customer: JSON.stringify({ name, phone, address }), created_at: Date.now() });
    if (!saved) return json({ error: 'Câu hỏi xác minh đã dùng hoặc hết hạn. Vui lòng thử câu hỏi mới.', code: 'captcha' }, 409);
    if (saved.fingerprint !== fingerprint) return json({ error: 'Mã gửi trùng với nội dung khác.', code: 'conflict' }, 409);
    return json({ id: saved.id, receipt_url: `${origin}/r/${saved.id}`, receipt: JSON.parse(saved.receipt) }, 201);
  };
}
