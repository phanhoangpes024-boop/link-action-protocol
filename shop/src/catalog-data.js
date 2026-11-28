// Demo catalog for the "nep." fashion shop. Everything here is fictional demo data.
// This file is the single source for products, colors, sizes, size charts, branches, prices and the
// group tee price table. Pages, /data/*.json, /.well-known/lap.json, /llms.txt and schema.org are
// generated from it (INV-9).

export const SHOP = {
  name: 'nếp.',
  legalName: 'Nếp (cửa hàng demo của Link Action Protocol)',
  tagline: 'Đồ mặc hằng ngày, phối sẵn cho từng dịp. Giữ đồ miễn phí để thử tại cửa hàng.',
  announce: 'Giữ đồ miễn phí 24 giờ để thử tại cửa hàng. Đây là cửa hàng demo, không bán thật.',
  currency: 'VND',
  locale: 'vi-VN',
  timezone: 'Asia/Ho_Chi_Minh',
  holdHours: 24,
  holdMaxItems: 6,
  // The AI brief lists every product up to this many; past it, one line per category (keeps the brief short).
  briefMaxProducts: 50,
  exchangeDays: 30,
};

export const BRANCHES = [
  { code: 'Q1', name: 'Quận 1', address: '12 Lê Thánh Tôn, Quận 1, TP.HCM', hours: '09:00-21:30' },
  { code: 'Q3', name: 'Quận 3', address: '88 Võ Văn Tần, Quận 3, TP.HCM', hours: '09:00-21:30' },
  { code: 'TD', name: 'Thủ Đức', address: '25 Võ Văn Ngân, TP. Thủ Đức', hours: '09:30-21:00' },
];

// Colors: hex for drawings, lightness 0 (dark) to 100 (light) so "a darker color" can be computed.
export const COLORS = {
  trang: { name: 'Trắng', hex: '#f3f1ea', light: 96 },
  kem: { name: 'Kem', hex: '#ece2cc', light: 90 },
  be: { name: 'Be', hex: '#d6c3a1', light: 78 },
  'xam-nhat': { name: 'Xám nhạt', hex: '#c8c8c3', light: 78 },
  'xanh-nhat': { name: 'Xanh nhạt', hex: '#b7cde2', light: 80 },
  'hong-nhat': { name: 'Hồng nhạt', hex: '#ebc8c4', light: 82 },
  'vang-nghe': { name: 'Vàng nghệ', hex: '#d4a548', light: 68 },
  'xanh-la': { name: 'Xanh lá', hex: '#4f7a5a', light: 45 },
  'xanh-reu': { name: 'Xanh rêu', hex: '#5d6847', light: 40 },
  'do-gach': { name: 'Đỏ gạch', hex: '#a24a31', light: 38 },
  denim: { name: 'Denim', hex: '#56739a', light: 46 },
  nau: { name: 'Nâu', hex: '#7a5236', light: 32 },
  'xam-dam': { name: 'Xám đậm', hex: '#4b4b49', light: 28 },
  'denim-dam': { name: 'Denim đậm', hex: '#2e4462', light: 24 },
  'xanh-navy': { name: 'Xanh navy', hex: '#26324d', light: 18 },
  den: { name: 'Đen', hex: '#1d1d1f', light: 8 },
};

export const CATEGORIES = {
  'so-mi': { name: 'Sơ mi', slot: 'top', shape: 'shirt' },
  'ao-thun': { name: 'Áo thun', slot: 'top', shape: 'tee' },
  polo: { name: 'Polo', slot: 'top', shape: 'polo' },
  'ao-kieu': { name: 'Áo kiểu', slot: 'top', shape: 'blouse' },
  'ao-khoac': { name: 'Áo khoác', slot: 'layer', shape: 'jacket' },
  quan: { name: 'Quần dài', slot: 'bottom', shape: 'pants' },
  'quan-short': { name: 'Quần short', slot: 'bottom', shape: 'shorts' },
  vay: { name: 'Chân váy', slot: 'bottom', shape: 'skirt' },
  dam: { name: 'Đầm', slot: 'dress', shape: 'dress' },
  'phu-kien': { name: 'Phụ kiện', slot: 'accessory', shape: 'accessory' },
};

// Occasions the stylist rules understand.
export const OCCASIONS = {
  'dam-cuoi': 'Đám cưới, tiệc ngoài trời',
  'di-lam': 'Đi làm, văn phòng',
  'cuoi-tuan': 'Cuối tuần, cà phê, dạo phố',
  'du-lich': 'Du lịch, đi biển',
  'hen-ho': 'Hẹn hò, ăn tối',
};

// Size charts in cm. Tops: flat chest (half chest measured with the garment laid flat) and length.
// Bottoms: flat waist and length. Dresses: flat chest, flat waist, length. "ease" is the garment allowance
// over the body chest, used only to estimate from a body measurement.
const TOP_REGULAR = { S: { chest: 50, length: 69 }, M: { chest: 52, length: 71 }, L: { chest: 54.5, length: 73 }, XL: { chest: 57, length: 75 } };
const TOP_RELAXED = { S: { chest: 53, length: 68 }, M: { chest: 55.5, length: 70 }, L: { chest: 58, length: 72 }, XL: { chest: 60.5, length: 74 } };
const TOP_SLIM = { S: { chest: 48, length: 66 }, M: { chest: 50, length: 68 }, L: { chest: 52.5, length: 70 }, XL: { chest: 55, length: 72 } };
const BLOUSE = { S: { chest: 47, length: 60 }, M: { chest: 49, length: 61 }, L: { chest: 51.5, length: 62 } };
const PANTS = { S: { waist: 37, length: 98 }, M: { waist: 39, length: 100 }, L: { waist: 41.5, length: 102 }, XL: { waist: 44, length: 104 } };
const SHORTS = { S: { waist: 37, length: 45 }, M: { waist: 39, length: 47 }, L: { waist: 41.5, length: 49 }, XL: { waist: 44, length: 51 } };
const SKIRT = { S: { waist: 33, length: 72 }, M: { waist: 35, length: 73 }, L: { waist: 37.5, length: 74 } };
const DRESS = { S: { chest: 44, waist: 35, length: 112 }, M: { chest: 46, waist: 37, length: 114 }, L: { chest: 48.5, waist: 39.5, length: 116 } };
const ONE = { F: {} };

// Products. code: stable public code. colors: available colors. charts: size chart. ease: cm over body chest.
// tags: style tags the stylist uses; pairs: tags this item goes well with; note: why it pairs (shown to people).
export const PRODUCTS = [
  // Shirts
  { code: 'SM01', name: 'Sơ mi linen cổ tàu', cat: 'so-mi', price: 390000, material: 'Linen 55%, cotton 45%', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['trang', 'be', 'xanh-nhat'], occasions: ['dam-cuoi', 'cuoi-tuan', 'du-lich'], tags: ['linen', 'thoang', 'lich-su'], pairs: ['sneaker-trang', 'kaki', 'quan-tay'], note: 'Linen thoáng cho tiệc ngoài trời, cổ tàu lịch sự mà không cần cà vạt.' },
  { code: 'SM02', name: 'Sơ mi oxford tay dài', cat: 'so-mi', price: 420000, material: 'Cotton oxford 100%', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['trang', 'xanh-nhat', 'hong-nhat'], occasions: ['di-lam', 'dam-cuoi', 'hen-ho'], tags: ['oxford', 'lich-su'], pairs: ['quan-tay', 'kaki', 'sneaker-trang', 'giay-da'], note: 'Oxford đứng dáng, mặc đi tiệc hay đi làm đều ổn.' },
  { code: 'SM03', name: 'Sơ mi tay ngắn cổ cuban', cat: 'so-mi', price: 350000, material: 'Rayon pha linen', fit: 'relaxed', chart: TOP_RELAXED, ease: 14, colors: ['kem', 'xanh-reu', 'den'], occasions: ['cuoi-tuan', 'du-lich', 'dam-cuoi'], tags: ['cuban', 'thoang'], pairs: ['sneaker-trang', 'kaki', 'short'], note: 'Cổ cuban rộng, hợp tiệc ngoài trời không quá trang trọng.' },
  { code: 'SM04', name: 'Sơ mi denim mỏng', cat: 'so-mi', price: 450000, material: 'Denim cotton 6oz', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['denim', 'denim-dam'], occasions: ['cuoi-tuan', 'du-lich'], tags: ['denim'], pairs: ['kaki', 'sneaker-trang'], note: 'Denim mỏng mặc như áo khoác nhẹ.' },
  // Tees and polos
  { code: 'AT01', name: 'Áo thun cotton dày', cat: 'ao-thun', price: 220000, material: 'Cotton 100%, 230gsm', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['trang', 'den', 'xam-nhat', 'xanh-navy'], occasions: ['cuoi-tuan', 'du-lich'], tags: ['co-ban'], pairs: ['jeans', 'kaki', 'short', 'sneaker-trang'], note: 'Áo thun dày, cổ không bai, nền cho mọi bộ đồ.' },
  { code: 'AT02', name: 'Áo thun oversize', cat: 'ao-thun', price: 250000, material: 'Cotton 100%, 250gsm', fit: 'relaxed', chart: TOP_RELAXED, ease: 16, colors: ['kem', 'den', 'xanh-reu'], occasions: ['cuoi-tuan'], tags: ['oversize'], pairs: ['jeans', 'short', 'sneaker-trang'], note: 'Dáng rộng thoải mái cho cuối tuần.' },
  { code: 'AT03', name: 'Áo thun cổ henley', cat: 'ao-thun', price: 260000, material: 'Cotton waffle', fit: 'slim', chart: TOP_SLIM, ease: 6, colors: ['kem', 'xam-dam', 'nau'], occasions: ['cuoi-tuan', 'hen-ho'], tags: ['henley'], pairs: ['jeans', 'kaki', 'sneaker-trang'], note: 'Có hàng cúc nên lịch sự hơn áo thun thường.' },
  { code: 'PL01', name: 'Polo dệt kim', cat: 'polo', price: 380000, material: 'Cotton dệt kim', fit: 'regular', chart: TOP_REGULAR, ease: 9, colors: ['kem', 'xanh-navy', 'xanh-reu', 'den'], occasions: ['dam-cuoi', 'di-lam', 'hen-ho'], tags: ['det-kim', 'lich-su'], pairs: ['kaki', 'quan-tay', 'sneaker-trang'], note: 'Polo dệt kim đủ chỉn chu cho tiệc mà vẫn mát.' },
  { code: 'PL02', name: 'Polo piqué cổ điển', cat: 'polo', price: 320000, material: 'Cotton piqué', fit: 'regular', chart: TOP_REGULAR, ease: 9, colors: ['trang', 'xanh-navy', 'do-gach'], occasions: ['di-lam', 'cuoi-tuan'], tags: ['pique'], pairs: ['kaki', 'jeans', 'sneaker-trang'], note: 'Polo piqué cổ điển, dễ phối.' },
  // Blouses
  { code: 'AK01', name: 'Áo kiểu cổ nơ', cat: 'ao-kieu', price: 360000, material: 'Lụa chiffon', fit: 'regular', chart: BLOUSE, ease: 8, colors: ['trang', 'kem', 'hong-nhat'], occasions: ['dam-cuoi', 'di-lam', 'hen-ho'], tags: ['nu-tinh', 'lich-su'], pairs: ['vay-midi', 'quan-tay', 'sneaker-trang'], note: 'Cổ nơ mềm, hợp tiệc ban ngày.' },
  { code: 'AK02', name: 'Áo croptop dệt kim', cat: 'ao-kieu', price: 290000, material: 'Len cotton', fit: 'slim', chart: BLOUSE, ease: 4, colors: ['kem', 'den', 'vang-nghe'], occasions: ['cuoi-tuan', 'hen-ho'], tags: ['det-kim'], pairs: ['vay-midi', 'jeans', 'sneaker-trang'], note: 'Croptop dệt kim đi cùng chân váy cạp cao.' },
  { code: 'AK03', name: 'Áo sơ mi lụa tay phồng', cat: 'ao-kieu', price: 420000, material: 'Lụa satin', fit: 'regular', chart: BLOUSE, ease: 8, colors: ['trang', 'xanh-nhat', 'den'], occasions: ['dam-cuoi', 'hen-ho'], tags: ['lua', 'nu-tinh'], pairs: ['vay-midi', 'quan-tay', 'sneaker-trang'], note: 'Tay phồng nhẹ, satin bắt sáng ngoài trời.' },
  // Jackets
  { code: 'KH01', name: 'Blazer linen không lót', cat: 'ao-khoac', price: 690000, material: 'Linen 100%', fit: 'regular', chart: TOP_REGULAR, ease: 12, colors: ['be', 'xanh-reu', 'xanh-navy'], occasions: ['dam-cuoi', 'di-lam'], tags: ['blazer', 'lich-su'], pairs: ['ao-thun', 'so-mi', 'kaki', 'sneaker-trang'], note: 'Blazer không lót, khoác ngoài áo thun là đủ đi tiệc.' },
  { code: 'KH02', name: 'Áo khoác kaki overshirt', cat: 'ao-khoac', price: 520000, material: 'Kaki cotton', fit: 'relaxed', chart: TOP_RELAXED, ease: 16, colors: ['be', 'xanh-reu', 'den'], occasions: ['cuoi-tuan', 'du-lich'], tags: ['overshirt'], pairs: ['ao-thun', 'jeans', 'sneaker-trang'], note: 'Overshirt mặc như sơ mi hoặc khoác ngoài.' },
  { code: 'KH03', name: 'Cardigan len mỏng', cat: 'ao-khoac', price: 450000, material: 'Len merino pha', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['kem', 'xam-dam', 'nau'], occasions: ['di-lam', 'hen-ho'], tags: ['det-kim'], pairs: ['ao-thun', 'ao-kieu', 'vay-midi'], note: 'Cardigan mỏng cho phòng máy lạnh.' },
  // Trousers
  { code: 'QK01', name: 'Quần kaki ống đứng', cat: 'quan', price: 420000, material: 'Kaki cotton co giãn', fit: 'regular', chart: PANTS, ease: 0, colors: ['be', 'xanh-reu', 'xam-dam', 'xanh-navy'], occasions: ['dam-cuoi', 'di-lam', 'cuoi-tuan'], tags: ['kaki'], pairs: ['sneaker-trang', 'so-mi', 'polo'], note: 'Kaki ống đứng gọn chân, hợp sneaker trắng.' },
  { code: 'QK02', name: 'Quần kaki xếp ly', cat: 'quan', price: 460000, material: 'Kaki cotton', fit: 'relaxed', chart: PANTS, ease: 0, colors: ['kem', 'nau', 'den'], occasions: ['dam-cuoi', 'hen-ho', 'di-lam'], tags: ['kaki', 'xep-ly'], pairs: ['sneaker-trang', 'so-mi', 'ao-kieu'], note: 'Xếp ly tạo dáng rộng thanh lịch.' },
  { code: 'QT01', name: 'Quần tây ống côn', cat: 'quan', price: 480000, material: 'Polyester pha viscose', fit: 'slim', chart: PANTS, ease: 0, colors: ['xam-nhat', 'xam-dam', 'den'], occasions: ['di-lam', 'dam-cuoi'], tags: ['quan-tay', 'lich-su'], pairs: ['so-mi', 'polo', 'giay-da', 'sneaker-trang'], note: 'Quần tây ống côn, đi sneaker trắng vẫn gọn.' },
  { code: 'QJ01', name: 'Jeans ống suông', cat: 'quan', price: 450000, material: 'Denim cotton 12oz', fit: 'regular', chart: PANTS, ease: 0, colors: ['denim', 'denim-dam', 'den'], occasions: ['cuoi-tuan', 'du-lich'], tags: ['jeans'], pairs: ['ao-thun', 'sneaker-trang', 'so-mi'], note: 'Jeans suông, hợp áo thun và sneaker.' },
  { code: 'QJ02', name: 'Jeans ống rộng nữ', cat: 'quan', price: 490000, material: 'Denim cotton', fit: 'relaxed', chart: PANTS, ease: 0, colors: ['denim', 'trang', 'den'], occasions: ['cuoi-tuan', 'hen-ho'], tags: ['jeans'], pairs: ['ao-kieu', 'sneaker-trang'], note: 'Ống rộng cạp cao kéo dài chân.' },
  { code: 'QS01', name: 'Quần short kaki', cat: 'quan-short', price: 280000, material: 'Kaki cotton', fit: 'regular', chart: SHORTS, ease: 0, colors: ['be', 'xanh-navy', 'xanh-reu'], occasions: ['du-lich', 'cuoi-tuan'], tags: ['short'], pairs: ['ao-thun', 'so-mi', 'sneaker-trang'], note: 'Short kaki dài vừa gối.' },
  { code: 'QS02', name: 'Quần short linen', cat: 'quan-short', price: 260000, material: 'Linen pha', fit: 'relaxed', chart: SHORTS, ease: 0, colors: ['kem', 'den'], occasions: ['du-lich'], tags: ['short', 'linen'], pairs: ['so-mi', 'sneaker-trang'], note: 'Short linen mát cho đi biển.' },
  // Skirts
  { code: 'CV01', name: 'Chân váy midi xếp ly', cat: 'vay', price: 380000, material: 'Voan lót lụa', fit: 'regular', chart: SKIRT, ease: 0, colors: ['be', 'xanh-reu', 'den'], occasions: ['dam-cuoi', 'di-lam', 'hen-ho'], tags: ['vay-midi'], pairs: ['ao-kieu', 'sneaker-trang', 'ao-thun'], note: 'Midi xếp ly bay nhẹ khi đi lại, hợp sneaker trắng.' },
  { code: 'CV02', name: 'Chân váy chữ A', cat: 'vay', price: 320000, material: 'Kaki cotton', fit: 'regular', chart: SKIRT, ease: 0, colors: ['kem', 'denim', 'den'], occasions: ['cuoi-tuan', 'di-lam'], tags: ['vay-midi'], pairs: ['ao-thun', 'ao-kieu', 'sneaker-trang'], note: 'Chữ A dễ mặc, đứng form.' },
  { code: 'CV03', name: 'Chân váy satin xéo', cat: 'vay', price: 410000, material: 'Satin', fit: 'regular', chart: SKIRT, ease: 0, colors: ['kem', 'xanh-reu', 'den'], occasions: ['dam-cuoi', 'hen-ho'], tags: ['vay-midi', 'lua'], pairs: ['ao-kieu', 'sneaker-trang'], note: 'Satin cắt xéo rủ mềm, sang mà không quá trịnh trọng.' },
  // Dresses
  { code: 'DM01', name: 'Đầm linen hai dây', cat: 'dam', price: 560000, material: 'Linen 100%', fit: 'regular', chart: DRESS, ease: 6, colors: ['trang', 'xanh-reu', 'do-gach'], occasions: ['dam-cuoi', 'du-lich'], tags: ['linen', 'nu-tinh'], pairs: ['sneaker-trang', 'tui'], note: 'Đầm linen dài, đi sneaker trắng cho tiệc ngoài trời.' },
  { code: 'DM02', name: 'Đầm sơ mi thắt eo', cat: 'dam', price: 620000, material: 'Cotton poplin', fit: 'regular', chart: DRESS, ease: 8, colors: ['xanh-nhat', 'be', 'den'], occasions: ['dam-cuoi', 'di-lam'], tags: ['lich-su'], pairs: ['sneaker-trang', 'that-lung', 'tui'], note: 'Đầm sơ mi có đai, lịch sự cho tiệc ban ngày.' },
  { code: 'DM03', name: 'Đầm hoa nhí', cat: 'dam', price: 590000, material: 'Voan in hoa', fit: 'regular', chart: DRESS, ease: 8, colors: ['kem', 'xanh-navy'], occasions: ['dam-cuoi', 'hen-ho', 'du-lich'], tags: ['hoa', 'nu-tinh'], pairs: ['sneaker-trang', 'tui'], note: 'Hoa nhí nhẹ nhàng, hợp đám cưới ngoài trời.' },
  { code: 'DM04', name: 'Đầm suông dệt kim', cat: 'dam', price: 540000, material: 'Len cotton', fit: 'relaxed', chart: DRESS, ease: 10, colors: ['xam-nhat', 'den', 'nau'], occasions: ['di-lam', 'cuoi-tuan'], tags: ['det-kim'], pairs: ['sneaker-trang'], note: 'Suông thoải mái, dễ mặc cả ngày.' },
  // Accessories
  { code: 'PK01', name: 'Thắt lưng da trơn', cat: 'phu-kien', price: 180000, material: 'Da bò', fit: 'one', chart: ONE, ease: 0, colors: ['nau', 'den'], occasions: ['dam-cuoi', 'di-lam', 'hen-ho'], tags: ['that-lung'], pairs: ['kaki', 'quan-tay', 'jeans'], note: 'Thắt lưng da hoàn thiện bộ đồ có sơ vin.' },
  { code: 'PK02', name: 'Túi tote canvas', cat: 'phu-kien', price: 220000, material: 'Canvas dày', fit: 'one', chart: ONE, ease: 0, colors: ['kem', 'den'], occasions: ['cuoi-tuan', 'du-lich', 'di-lam'], tags: ['tui'], pairs: ['ao-thun', 'dam'], note: 'Tote canvas đựng vừa máy tính 14 inch.' },
  { code: 'PK03', name: 'Túi đeo chéo mini', cat: 'phu-kien', price: 260000, material: 'Da PU', fit: 'one', chart: ONE, ease: 0, colors: ['be', 'den', 'do-gach'], occasions: ['dam-cuoi', 'hen-ho'], tags: ['tui'], pairs: ['dam', 'vay-midi'], note: 'Túi mini vừa điện thoại và thỏi son.' },
  { code: 'PK04', name: 'Mũ bucket', cat: 'phu-kien', price: 150000, material: 'Cotton', fit: 'one', chart: ONE, ease: 0, colors: ['kem', 'den', 'xanh-reu'], occasions: ['du-lich', 'cuoi-tuan'], tags: ['mu'], pairs: ['ao-thun', 'short'], note: 'Mũ bucket che nắng.' },
  { code: 'PK05', name: 'Tất cổ cao (3 đôi)', cat: 'phu-kien', price: 90000, material: 'Cotton', fit: 'one', chart: ONE, ease: 0, colors: ['trang', 'den'], occasions: ['cuoi-tuan', 'di-lam'], tags: ['tat'], pairs: ['sneaker-trang'], note: 'Tất trắng cổ cao đi cùng sneaker.' },
  { code: 'PK06', name: 'Khăn lụa vuông', cat: 'phu-kien', price: 160000, material: 'Lụa', fit: 'one', chart: ONE, ease: 0, colors: ['hong-nhat', 'xanh-navy', 'vang-nghe'], occasions: ['dam-cuoi', 'hen-ho'], tags: ['khan'], pairs: ['ao-kieu', 'tui'], note: 'Khăn lụa buộc túi hoặc cổ, thêm điểm nhấn màu.' },
  { code: 'PK07', name: 'Kính râm gọng tròn', cat: 'phu-kien', price: 240000, material: 'Gọng acetate', fit: 'one', chart: ONE, ease: 0, colors: ['den', 'nau'], occasions: ['du-lich', 'dam-cuoi', 'cuoi-tuan'], tags: ['kinh'], pairs: ['so-mi', 'dam'], note: 'Gọng tròn cho tiệc ngoài trời nắng.' },
  // Shoes: the shop sells a few, but a customer's own sneakers are only a pairing condition.
  { code: 'GI01', name: 'Giày loafer da', cat: 'phu-kien', price: 690000, material: 'Da bò', fit: 'one', chart: { 39: {}, 40: {}, 41: {}, 42: {} }, ease: 0, colors: ['nau', 'den'], occasions: ['dam-cuoi', 'di-lam'], tags: ['giay-da'], pairs: ['quan-tay', 'kaki'], note: 'Loafer da cho bộ đồ trang trọng hơn.' },
  { code: 'GI02', name: 'Sandal quai mảnh', cat: 'phu-kien', price: 350000, material: 'Da PU', fit: 'one', chart: { 36: {}, 37: {}, 38: {}, 39: {} }, ease: 0, colors: ['be', 'den'], occasions: ['du-lich', 'hen-ho'], tags: ['sandal'], pairs: ['dam', 'vay-midi'], note: 'Sandal quai mảnh nhẹ chân.' },
];

// Items a customer may already own and mention; they are pairing conditions, never priced or held.
export const OWNED_ITEMS = {
  'sneaker-trang': { name: 'Sneaker trắng của bạn', note: 'Sneaker trắng hợp màu sáng, kaki, linen và đầm dài.' },
  'giay-da': { name: 'Giày da của bạn', note: 'Giày da hợp quần tây và kaki.' },
};

// Group tee printing price table (per tee, VND). Tiers by quantity.
export const TEE_PRICING = {
  baseColors: ['den', 'trang', 'xanh-navy', 'xam-nhat', 'do-gach', 'xanh-reu'],
  textColors: ['trang', 'den', 'vang-nghe', 'do-gach', 'xanh-navy'],
  sizes: ['S', 'M', 'L', 'XL', 'XXL'],
  tiers: [
    { min: 1, max: 9, shirt: 135000 },
    { min: 10, max: 29, shirt: 115000 },
    { min: 30, max: 49, shirt: 99000 },
    { min: 50, max: 99, shirt: 89000 },
    { min: 100, max: 10000, shirt: 79000 },
  ],
  // Print cost per tee and per side, by print size.
  print: { nho: 15000, vua: 22000, lon: 30000 },
  setupPerSide: 80000,
  setupWaivedFrom: 30,
  maxText: 24,
  minQty: 1,
  maxQty: 500,
  turnaroundDays: 5,
};

export const tierFor = (qty) => TEE_PRICING.tiers.find((t) => qty >= t.min && qty <= t.max) ?? null;
