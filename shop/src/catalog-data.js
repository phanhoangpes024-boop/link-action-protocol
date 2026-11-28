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
  white: { name: 'Trắng', hex: '#f3f1ea', light: 96 },
  cream: { name: 'Kem', hex: '#ece2cc', light: 90 },
  beige: { name: 'Be', hex: '#d6c3a1', light: 78 },
  'light-gray': { name: 'Xám nhạt', hex: '#c8c8c3', light: 78 },
  'light-blue': { name: 'Xanh nhạt', hex: '#b7cde2', light: 80 },
  'light-pink': { name: 'Hồng nhạt', hex: '#ebc8c4', light: 82 },
  'mustard': { name: 'Vàng nghệ', hex: '#d4a548', light: 68 },
  'green': { name: 'Xanh lá', hex: '#4f7a5a', light: 45 },
  'olive': { name: 'Xanh rêu', hex: '#5d6847', light: 40 },
  'brick': { name: 'Đỏ gạch', hex: '#a24a31', light: 38 },
  denim: { name: 'Denim', hex: '#56739a', light: 46 },
  brown: { name: 'Nâu', hex: '#7a5236', light: 32 },
  'charcoal': { name: 'Xám đậm', hex: '#4b4b49', light: 28 },
  'dark-denim': { name: 'Denim đậm', hex: '#2e4462', light: 24 },
  'navy': { name: 'Xanh navy', hex: '#26324d', light: 18 },
  black: { name: 'Đen', hex: '#1d1d1f', light: 8 },
};

export const CATEGORIES = {
  'shirt': { name: 'Sơ mi', slot: 'top', shape: 'shirt' },
  'tee': { name: 'Áo thun', slot: 'top', shape: 'tee' },
  polo: { name: 'Polo', slot: 'top', shape: 'polo' },
  'blouse': { name: 'Áo kiểu', slot: 'top', shape: 'blouse' },
  'jacket': { name: 'Áo khoác', slot: 'layer', shape: 'jacket' },
  pants: { name: 'Quần dài', slot: 'bottom', shape: 'pants' },
  'shorts': { name: 'Quần short', slot: 'bottom', shape: 'shorts' },
  skirt: { name: 'Chân váy', slot: 'bottom', shape: 'skirt' },
  dress: { name: 'Đầm', slot: 'dress', shape: 'dress' },
  'accessory': { name: 'Phụ kiện', slot: 'accessory', shape: 'accessory' },
};

// Occasions the stylist rules understand.
export const OCCASIONS = {
  'wedding': 'Đám cưới, tiệc ngoài trời',
  'work': 'Đi làm, văn phòng',
  'weekend': 'Cuối tuần, cà phê, dạo phố',
  'travel': 'Du lịch, đi biển',
  'date': 'Hẹn hò, ăn tối',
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
  { code: 'SM01', name: 'Sơ mi linen cổ tàu', cat: 'shirt', price: 390000, material: 'Linen 55%, cotton 45%', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['white', 'beige', 'light-blue'], occasions: ['wedding', 'weekend', 'travel'], tags: ['linen', 'breathable', 'smart'], pairs: ['white-sneakers', 'kaki', 'dress-pants'], note: 'Linen thoáng cho tiệc ngoài trời, cổ tàu lịch sự mà không cần cà vạt.' },
  { code: 'SM02', name: 'Sơ mi oxford tay dài', cat: 'shirt', price: 420000, material: 'Cotton oxford 100%', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['white', 'light-blue', 'light-pink'], occasions: ['work', 'wedding', 'date'], tags: ['oxford', 'smart'], pairs: ['dress-pants', 'kaki', 'white-sneakers', 'leather-shoes'], note: 'Oxford đứng dáng, mặc đi tiệc hay đi làm đều ổn.' },
  { code: 'SM03', name: 'Sơ mi tay ngắn cổ cuban', cat: 'shirt', price: 350000, material: 'Rayon pha linen', fit: 'relaxed', chart: TOP_RELAXED, ease: 14, colors: ['cream', 'olive', 'black'], occasions: ['weekend', 'travel', 'wedding'], tags: ['cuban', 'breathable'], pairs: ['white-sneakers', 'kaki', 'shorts'], note: 'Cổ cuban rộng, hợp tiệc ngoài trời không quá trang trọng.' },
  { code: 'SM04', name: 'Sơ mi denim mỏng', cat: 'shirt', price: 450000, material: 'Denim cotton 6oz', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['denim', 'dark-denim'], occasions: ['weekend', 'travel'], tags: ['denim'], pairs: ['kaki', 'white-sneakers'], note: 'Denim mỏng mặc như áo khoác nhẹ.' },
  // Tees and polos
  { code: 'AT01', name: 'Áo thun cotton dày', cat: 'tee', price: 220000, material: 'Cotton 100%, 230gsm', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['white', 'black', 'light-gray', 'navy'], occasions: ['weekend', 'travel'], tags: ['basic'], pairs: ['jeans', 'kaki', 'shorts', 'white-sneakers'], note: 'Áo thun dày, cổ không bai, nền cho mọi bộ đồ.' },
  { code: 'AT02', name: 'Áo thun oversize', cat: 'tee', price: 250000, material: 'Cotton 100%, 250gsm', fit: 'relaxed', chart: TOP_RELAXED, ease: 16, colors: ['cream', 'black', 'olive'], occasions: ['weekend'], tags: ['oversize'], pairs: ['jeans', 'shorts', 'white-sneakers'], note: 'Dáng rộng thoải mái cho cuối tuần.' },
  { code: 'AT03', name: 'Áo thun cổ henley', cat: 'tee', price: 260000, material: 'Cotton waffle', fit: 'slim', chart: TOP_SLIM, ease: 6, colors: ['cream', 'charcoal', 'brown'], occasions: ['weekend', 'date'], tags: ['henley'], pairs: ['jeans', 'kaki', 'white-sneakers'], note: 'Có hàng cúc nên lịch sự hơn áo thun thường.' },
  { code: 'PL01', name: 'Polo dệt kim', cat: 'polo', price: 380000, material: 'Cotton dệt kim', fit: 'regular', chart: TOP_REGULAR, ease: 9, colors: ['cream', 'navy', 'olive', 'black'], occasions: ['wedding', 'work', 'date'], tags: ['knit', 'smart'], pairs: ['kaki', 'dress-pants', 'white-sneakers'], note: 'Polo dệt kim đủ chỉn chu cho tiệc mà vẫn mát.' },
  { code: 'PL02', name: 'Polo piqué cổ điển', cat: 'polo', price: 320000, material: 'Cotton piqué', fit: 'regular', chart: TOP_REGULAR, ease: 9, colors: ['white', 'navy', 'brick'], occasions: ['work', 'weekend'], tags: ['pique'], pairs: ['kaki', 'jeans', 'white-sneakers'], note: 'Polo piqué cổ điển, dễ phối.' },
  // Blouses
  { code: 'AK01', name: 'Áo kiểu cổ nơ', cat: 'blouse', price: 360000, material: 'Lụa chiffon', fit: 'regular', chart: BLOUSE, ease: 8, colors: ['white', 'cream', 'light-pink'], occasions: ['wedding', 'work', 'date'], tags: ['feminine', 'smart'], pairs: ['midi-skirt', 'dress-pants', 'white-sneakers'], note: 'Cổ nơ mềm, hợp tiệc ban ngày.' },
  { code: 'AK02', name: 'Áo croptop dệt kim', cat: 'blouse', price: 290000, material: 'Len cotton', fit: 'slim', chart: BLOUSE, ease: 4, colors: ['cream', 'black', 'mustard'], occasions: ['weekend', 'date'], tags: ['knit'], pairs: ['midi-skirt', 'jeans', 'white-sneakers'], note: 'Croptop dệt kim đi cùng chân váy cạp cao.' },
  { code: 'AK03', name: 'Áo sơ mi lụa tay phồng', cat: 'blouse', price: 420000, material: 'Lụa satin', fit: 'regular', chart: BLOUSE, ease: 8, colors: ['white', 'light-blue', 'black'], occasions: ['wedding', 'date'], tags: ['silk', 'feminine'], pairs: ['midi-skirt', 'dress-pants', 'white-sneakers'], note: 'Tay phồng nhẹ, satin bắt sáng ngoài trời.' },
  // Jackets
  { code: 'KH01', name: 'Blazer linen không lót', cat: 'jacket', price: 690000, material: 'Linen 100%', fit: 'regular', chart: TOP_REGULAR, ease: 12, colors: ['beige', 'olive', 'navy'], occasions: ['wedding', 'work'], tags: ['blazer', 'smart'], pairs: ['tee', 'shirt', 'kaki', 'white-sneakers'], note: 'Blazer không lót, khoác ngoài áo thun là đủ đi tiệc.' },
  { code: 'KH02', name: 'Áo khoác kaki overshirt', cat: 'jacket', price: 520000, material: 'Kaki cotton', fit: 'relaxed', chart: TOP_RELAXED, ease: 16, colors: ['beige', 'olive', 'black'], occasions: ['weekend', 'travel'], tags: ['overshirt'], pairs: ['tee', 'jeans', 'white-sneakers'], note: 'Overshirt mặc như sơ mi hoặc khoác ngoài.' },
  { code: 'KH03', name: 'Cardigan len mỏng', cat: 'jacket', price: 450000, material: 'Len merino pha', fit: 'regular', chart: TOP_REGULAR, ease: 10, colors: ['cream', 'charcoal', 'brown'], occasions: ['work', 'date'], tags: ['knit'], pairs: ['tee', 'blouse', 'midi-skirt'], note: 'Cardigan mỏng cho phòng máy lạnh.' },
  // Trousers
  { code: 'QK01', name: 'Quần kaki ống đứng', cat: 'pants', price: 420000, material: 'Kaki cotton co giãn', fit: 'regular', chart: PANTS, ease: 0, colors: ['beige', 'olive', 'charcoal', 'navy'], occasions: ['wedding', 'work', 'weekend'], tags: ['kaki'], pairs: ['white-sneakers', 'shirt', 'polo'], note: 'Kaki ống đứng gọn chân, hợp sneaker trắng.' },
  { code: 'QK02', name: 'Quần kaki xếp ly', cat: 'pants', price: 460000, material: 'Kaki cotton', fit: 'relaxed', chart: PANTS, ease: 0, colors: ['cream', 'brown', 'black'], occasions: ['wedding', 'date', 'work'], tags: ['kaki', 'pleated'], pairs: ['white-sneakers', 'shirt', 'blouse'], note: 'Xếp ly tạo dáng rộng thanh lịch.' },
  { code: 'QT01', name: 'Quần tây ống côn', cat: 'pants', price: 480000, material: 'Polyester pha viscose', fit: 'slim', chart: PANTS, ease: 0, colors: ['light-gray', 'charcoal', 'black'], occasions: ['work', 'wedding'], tags: ['dress-pants', 'smart'], pairs: ['shirt', 'polo', 'leather-shoes', 'white-sneakers'], note: 'Quần tây ống côn, đi sneaker trắng vẫn gọn.' },
  { code: 'QJ01', name: 'Jeans ống suông', cat: 'pants', price: 450000, material: 'Denim cotton 12oz', fit: 'regular', chart: PANTS, ease: 0, colors: ['denim', 'dark-denim', 'black'], occasions: ['weekend', 'travel'], tags: ['jeans'], pairs: ['tee', 'white-sneakers', 'shirt'], note: 'Jeans suông, hợp áo thun và sneaker.' },
  { code: 'QJ02', name: 'Jeans ống rộng nữ', cat: 'pants', price: 490000, material: 'Denim cotton', fit: 'relaxed', chart: PANTS, ease: 0, colors: ['denim', 'white', 'black'], occasions: ['weekend', 'date'], tags: ['jeans'], pairs: ['blouse', 'white-sneakers'], note: 'Ống rộng cạp cao kéo dài chân.' },
  { code: 'QS01', name: 'Quần short kaki', cat: 'shorts', price: 280000, material: 'Kaki cotton', fit: 'regular', chart: SHORTS, ease: 0, colors: ['beige', 'navy', 'olive'], occasions: ['travel', 'weekend'], tags: ['shorts'], pairs: ['tee', 'shirt', 'white-sneakers'], note: 'Short kaki dài vừa gối.' },
  { code: 'QS02', name: 'Quần short linen', cat: 'shorts', price: 260000, material: 'Linen pha', fit: 'relaxed', chart: SHORTS, ease: 0, colors: ['cream', 'black'], occasions: ['travel'], tags: ['shorts', 'linen'], pairs: ['shirt', 'white-sneakers'], note: 'Short linen mát cho đi biển.' },
  // Skirts
  { code: 'CV01', name: 'Chân váy midi xếp ly', cat: 'skirt', price: 380000, material: 'Voan lót lụa', fit: 'regular', chart: SKIRT, ease: 0, colors: ['beige', 'olive', 'black'], occasions: ['wedding', 'work', 'date'], tags: ['midi-skirt'], pairs: ['blouse', 'white-sneakers', 'tee'], note: 'Midi xếp ly bay nhẹ khi đi lại, hợp sneaker trắng.' },
  { code: 'CV02', name: 'Chân váy chữ A', cat: 'skirt', price: 320000, material: 'Kaki cotton', fit: 'regular', chart: SKIRT, ease: 0, colors: ['cream', 'denim', 'black'], occasions: ['weekend', 'work'], tags: ['midi-skirt'], pairs: ['tee', 'blouse', 'white-sneakers'], note: 'Chữ A dễ mặc, đứng form.' },
  { code: 'CV03', name: 'Chân váy satin xéo', cat: 'skirt', price: 410000, material: 'Satin', fit: 'regular', chart: SKIRT, ease: 0, colors: ['cream', 'olive', 'black'], occasions: ['wedding', 'date'], tags: ['midi-skirt', 'silk'], pairs: ['blouse', 'white-sneakers'], note: 'Satin cắt xéo rủ mềm, sang mà không quá trịnh trọng.' },
  // Dresses
  { code: 'DM01', name: 'Đầm linen hai dây', cat: 'dress', price: 560000, material: 'Linen 100%', fit: 'regular', chart: DRESS, ease: 6, colors: ['white', 'olive', 'brick'], occasions: ['wedding', 'travel'], tags: ['linen', 'feminine'], pairs: ['white-sneakers', 'bag'], note: 'Đầm linen dài, đi sneaker trắng cho tiệc ngoài trời.' },
  { code: 'DM02', name: 'Đầm sơ mi thắt eo', cat: 'dress', price: 620000, material: 'Cotton poplin', fit: 'regular', chart: DRESS, ease: 8, colors: ['light-blue', 'beige', 'black'], occasions: ['wedding', 'work'], tags: ['smart'], pairs: ['white-sneakers', 'belt', 'bag'], note: 'Đầm sơ mi có đai, lịch sự cho tiệc ban ngày.' },
  { code: 'DM03', name: 'Đầm hoa nhí', cat: 'dress', price: 590000, material: 'Voan in hoa', fit: 'regular', chart: DRESS, ease: 8, colors: ['cream', 'navy'], occasions: ['wedding', 'date', 'travel'], tags: ['floral', 'feminine'], pairs: ['white-sneakers', 'bag'], note: 'Hoa nhí nhẹ nhàng, hợp đám cưới ngoài trời.' },
  { code: 'DM04', name: 'Đầm suông dệt kim', cat: 'dress', price: 540000, material: 'Len cotton', fit: 'relaxed', chart: DRESS, ease: 10, colors: ['light-gray', 'black', 'brown'], occasions: ['work', 'weekend'], tags: ['knit'], pairs: ['white-sneakers'], note: 'Suông thoải mái, dễ mặc cả ngày.' },
  // Accessories
  { code: 'PK01', name: 'Thắt lưng da trơn', cat: 'accessory', price: 180000, material: 'Da bò', fit: 'one', chart: ONE, ease: 0, colors: ['brown', 'black'], occasions: ['wedding', 'work', 'date'], tags: ['belt'], pairs: ['kaki', 'dress-pants', 'jeans'], note: 'Thắt lưng da hoàn thiện bộ đồ có sơ vin.' },
  { code: 'PK02', name: 'Túi tote canvas', cat: 'accessory', price: 220000, material: 'Canvas dày', fit: 'one', chart: ONE, ease: 0, colors: ['cream', 'black'], occasions: ['weekend', 'travel', 'work'], tags: ['bag'], pairs: ['tee', 'dress'], note: 'Tote canvas đựng vừa máy tính 14 inch.' },
  { code: 'PK03', name: 'Túi đeo chéo mini', cat: 'accessory', price: 260000, material: 'Da PU', fit: 'one', chart: ONE, ease: 0, colors: ['beige', 'black', 'brick'], occasions: ['wedding', 'date'], tags: ['bag'], pairs: ['dress', 'midi-skirt'], note: 'Túi mini vừa điện thoại và thỏi son.' },
  { code: 'PK04', name: 'Mũ bucket', cat: 'accessory', price: 150000, material: 'Cotton', fit: 'one', chart: ONE, ease: 0, colors: ['cream', 'black', 'olive'], occasions: ['travel', 'weekend'], tags: ['hat'], pairs: ['tee', 'shorts'], note: 'Mũ bucket che nắng.' },
  { code: 'PK05', name: 'Tất cổ cao (3 đôi)', cat: 'accessory', price: 90000, material: 'Cotton', fit: 'one', chart: ONE, ease: 0, colors: ['white', 'black'], occasions: ['weekend', 'work'], tags: ['socks'], pairs: ['white-sneakers'], note: 'Tất trắng cổ cao đi cùng sneaker.' },
  { code: 'PK06', name: 'Khăn lụa vuông', cat: 'accessory', price: 160000, material: 'Lụa', fit: 'one', chart: ONE, ease: 0, colors: ['light-pink', 'navy', 'mustard'], occasions: ['wedding', 'date'], tags: ['scarf'], pairs: ['blouse', 'bag'], note: 'Khăn lụa buộc túi hoặc cổ, thêm điểm nhấn màu.' },
  { code: 'PK07', name: 'Kính râm gọng tròn', cat: 'accessory', price: 240000, material: 'Gọng acetate', fit: 'one', chart: ONE, ease: 0, colors: ['black', 'brown'], occasions: ['travel', 'wedding', 'weekend'], tags: ['sunglasses'], pairs: ['shirt', 'dress'], note: 'Gọng tròn cho tiệc ngoài trời nắng.' },
  // Shoes: the shop sells a few, but a customer's own sneakers are only a pairing condition.
  { code: 'GI01', name: 'Giày loafer da', cat: 'accessory', price: 690000, material: 'Da bò', fit: 'one', chart: { 39: {}, 40: {}, 41: {}, 42: {} }, ease: 0, colors: ['brown', 'black'], occasions: ['wedding', 'work'], tags: ['leather-shoes'], pairs: ['dress-pants', 'kaki'], note: 'Loafer da cho bộ đồ trang trọng hơn.' },
  { code: 'GI02', name: 'Sandal quai mảnh', cat: 'accessory', price: 350000, material: 'Da PU', fit: 'one', chart: { 36: {}, 37: {}, 38: {}, 39: {} }, ease: 0, colors: ['beige', 'black'], occasions: ['travel', 'date'], tags: ['sandal'], pairs: ['dress', 'midi-skirt'], note: 'Sandal quai mảnh nhẹ chân.' },
];

// Items a customer may already own and mention; they are pairing conditions, never priced or held.
export const OWNED_ITEMS = {
  'white-sneakers': { name: 'Sneaker trắng của bạn', note: 'Sneaker trắng hợp màu sáng, kaki, linen và đầm dài.' },
  'leather-shoes': { name: 'Giày da của bạn', note: 'Giày da hợp quần tây và kaki.' },
};

// Group tee printing price table (per tee, VND). Tiers by quantity.
export const TEE_PRICING = {
  baseColors: ['black', 'white', 'navy', 'light-gray', 'brick', 'olive'],
  textColors: ['white', 'black', 'mustard', 'brick', 'navy'],
  sizes: ['S', 'M', 'L', 'XL', 'XXL'],
  tiers: [
    { min: 1, max: 9, shirt: 135000 },
    { min: 10, max: 29, shirt: 115000 },
    { min: 30, max: 49, shirt: 99000 },
    { min: 50, max: 99, shirt: 89000 },
    { min: 100, max: 10000, shirt: 79000 },
  ],
  // Print cost per tee and per side, by print size.
  print: { small: 15000, medium: 22000, large: 30000 },
  setupPerSide: 80000,
  setupWaivedFrom: 30,
  maxText: 24,
  minQty: 1,
  maxQty: 500,
  turnaroundDays: 5,
};

export const tierFor = (qty) => TEE_PRICING.tiers.find((t) => qty >= t.min && qty <= t.max) ?? null;
