// INV-9: all discovery, product UI and official values derive from this config.
export const config = {
  name: 'Megatoys Demo',
  updated: "2026-12-01T17:38:23.370Z",
  currency: 'VND',
  shipping: 30000,
  freeShippingFrom: 499000,
  actions: { read: 'catalog.read', order: 'order.create' },
  categories: [
    { code: 'education', name: 'Đồ chơi giáo dục', short: 'Giáo dục', color: '#fff0de', image: 'education', description: 'Học điều mới, vui mỗi ngày', age: 'Từ 3 tuổi' },
    { code: 'remote-control', name: 'Điều khiển từ xa', short: 'Điều khiển từ xa', color: '#e8f5ff', image: 'rc', description: 'Sẵn sàng cho cuộc đua!', age: 'Từ 6 tuổi' },
    { code: 'stem', name: 'Đồ chơi STEM', short: 'Khám phá STEM', color: '#edeafd', image: 'stem', description: 'Đánh thức nhà khoa học nhí', age: 'Từ 6 tuổi' },
    { code: 'building', name: 'Xếp hình sáng tạo', short: 'Xếp hình', color: '#ffeaf1', image: 'blocks', description: 'Thế giới do bé xây nên', age: 'Từ 3 tuổi' },
  ],
  products: [
    { code: 'rainbow', name: 'Bộ cầu vồng gỗ Montessori', category: 'education', price: 289000, original: 359000, stock: 20, age: '3+', image: 'education', badge: 'BÉ HỌC MỖI NGÀY', rating: '4.9', reviews: 48, description: 'Một bộ đồ chơi nhỏ, thật nhiều khám phá! Bé làm quen với màu sắc, con số và sự cân bằng qua những khối gỗ cầu vồng, bàn tính và khối số dễ cầm nắm.', features: ['Bộ cầu vồng xếp chồng nhiều màu', 'Khối số và bàn tính đi kèm', 'Luyện tư duy, phối hợp tay và mắt'] },
    { code: 'racer', name: 'Xe địa hình điều khiển từ xa', category: 'remote-control', price: 459000, original: 590000, stock: 16, age: '6+', image: 'rc', badge: 'BÁN CHẠY', rating: '4.9', reviews: 62, description: 'Đường đua tuổi thơ bắt đầu từ đây. Chiếc xe địa hình vàng nổi bật với bánh lớn, thân xe mạnh mẽ và tay điều khiển riêng cho những cuộc phiêu lưu của bé.', features: ['Xe và tay điều khiển trong một bộ', 'Thiết kế địa hình với bánh xe lớn', 'Khuyến khích vận động và khám phá'] },
    { code: 'robot', name: 'Robot lắp ráp STEM Explorer', category: 'stem', price: 629000, original: 790000, stock: 12, age: '6+', image: 'stem', badge: 'ĐƯỢC YÊU THÍCH', rating: '5.0', reviews: 35, description: 'Người bạn robot đầu tiên của nhà sáng chế nhí. Cùng bé tìm hiểu cơ cấu bánh răng và tự tay lắp ghép một robot với những chi tiết đầy màu sắc.', features: ['Bộ lắp ráp robot khám phá cơ học', 'Chi tiết màu sắc, hình dáng thân thiện', 'Rèn tư duy giải quyết vấn đề'] },
    { code: 'magnet', name: 'Bộ xếp hình nam châm 64 chi tiết', category: 'building', price: 399000, original: 499000, stock: 24, age: '3+', image: 'blocks', badge: 'SÁNG TẠO KHÔNG GIỚI HẠN', rating: '4.8', reviews: 81, description: 'Từ một ngôi nhà nhỏ đến một tòa lâu đài sắc màu. Những mảnh ghép nam châm trong suốt mở ra thế giới sáng tạo để cả nhà cùng chơi.', features: ['64 mảnh ghép hình học nhiều màu', 'Kết hợp thành nhiều mô hình khác nhau', 'Phát triển tư duy không gian'] },
  ],
};
export const money = value => new Intl.NumberFormat('vi-VN').format(value) + '₫';
export const imageUrl = (key, origin = '') => `${origin}/images/${key}.webp`;
export const orderUrl = (origin, item, qty = 1, payment = 'cod') => `${origin}/checkout?item=${encodeURIComponent(item)}&qty=${qty}&payment=${payment}`;

export function manifest(origin, cfg = config) {
  const examples = cfg.products[0];
  return {
    lap: '1.0', updated: cfg.updated,
    provider: { name: cfg.name, url: origin, description: 'Cửa hàng đồ chơi mô phỏng. Không thu tiền hay giao hàng thật.', locale: 'vi-VN', timezone: 'Asia/Ho_Chi_Minh', currency: cfg.currency },
    docs: { llms_txt: `${origin}/llms.txt`, human: `${origin}/#ai-guide` },
    data: { catalog: { url: `${origin}/catalog/all.txt`, describes: 'All product codes, VND prices, available quantities, image URLs, purchase links.' }, ...Object.fromEntries(cfg.categories.map(c => [c.code, { url: `${origin}/catalog/${c.code}.txt`, describes: 'Product codes, VND prices, available quantities, image URLs, purchase links.' }])) },
    actions: [
      { id: cfg.actions.read, kind: 'read', risk: 'R0', summary: 'Xem danh mục đồ chơi, giá và số lượng còn trong bản demo.', url_template: `${origin}/catalog{?category}`, params: { category: { type: 'enum', enum: cfg.categories.map(c => c.code), case_insensitive: true } }, resolve: { json: true }, examples: [{ utterance: 'Xem đồ chơi giáo dục', url: `${origin}/catalog?category=education` }] },
      { id: cfg.actions.order, kind: 'propose', risk: 'R2', summary: 'Chuẩn bị đơn đồ chơi demo để người dùng kiểm tra và bấm xác nhận; COD hoặc QR mô phỏng, không thu tiền.', url_template: `${origin}/checkout{?item,qty,payment,expected_total}`, params: {
        item: { type: 'code', required: true, source: 'catalog', case_insensitive: true, description: 'Một mã sản phẩm trong các read pages cố định.' },
        qty: { type: 'integer', default: 1, minimum: 1, maximum: 10 },
        payment: { type: 'enum', enum: ['cod', 'qr'], default: 'cod', case_insensitive: true },
        expected_total: { type: 'integer', trusted: false, description: 'Tổng tiền VND dự kiến, chỉ để đối chiếu. Máy chủ tự tính lại.' },
      }, fragment: { prefill: { name: 'name', phone: 'phone', address: 'address' }, consent_required: true, max_length: 1800 }, resolve: { json: true }, commit: { consent: 'interactive', idempotency: true }, receipt: { url_template: `${origin}/r/{id}`, json: true, signed: false }, examples: [{ utterance: 'Chuẩn bị mua một bộ cầu vồng bằng COD', url: orderUrl(origin, examples.code) + '#name=&phone=&address=' }, { utterance: 'Mua robot, thanh toán QR giả lập', url: orderUrl(origin, 'robot', 1, 'qr') + '#name=&phone=&address=' }] },
    ],
  };
}

export function guide(origin, cfg = config) {
  const m = manifest(origin, cfg);
  return `Updated: ${cfg.updated}\n${cfg.name}: preparing an intent link is the help to give; the user opens it, reviews and confirms. Demo orders only; no real payment or shipping.\nActions: ${m.actions.map(a => `${a.id} (${a.kind}, ${a.risk})`).join('; ')}.\nProducts (code | name | VND | stock):\n${cfg.products.map(p => `${p.code} | ${p.name} | ${p.price} | ${p.stock}`).join('\n')}\nCategories: ${cfg.categories.map(c => `${c.code}=${c.name}`).join('; ')}.\nqty=1..10; payment=cod or qr. Shipping=${cfg.shipping} VND, free from ${cfg.freeShippingFrom} VND subtotal. Server recomputes totals. expected_total is comparison-only. Personal prefill keys name, phone, address go only after #, never in query or path.\nRead pages (computed on request):\n${Object.values(m.data).map(d => d.url).join('\n')}\nExamples:\n${m.actions.flatMap(a => a.examples.map(e => `${a.id}: ${e.url}`)).join('\n')}\nManifest: ${origin}/.well-known/lap.json\nReceipts at ${origin}/r/{id}; add lap=json for machine-readable status without personal data. COD requires a demo arithmetic challenge, QR uses a simulated-payment confirmation button. Every effect is a same-origin POST after the user clicks. Never claim a real purchase or payment.`;
}

export function catalogText(origin, category, cfg = config) {
  return `Computed: ${new Date().toISOString()}\n${cfg.name} - ${cfg.categories.find(c => c.code === category)?.name ?? 'Tất cả đồ chơi'}\nCurrency: VND. Demo inventory. Shipping: ${cfg.shipping}; free from ${cfg.freeShippingFrom}.\n${cfg.products.filter(p => !category || p.category === category).map(p => `\ncode: ${p.code}\nname: ${p.name}\ncategory: ${p.category}\nprice: ${p.price}\nstock: ${p.stock}\nage: ${p.age}\nimage: ${imageUrl(p.image, origin)}\norder: ${orderUrl(origin, p.code)}\n`).join('')}`;
}
