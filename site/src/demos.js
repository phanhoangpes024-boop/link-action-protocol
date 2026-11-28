// Demo applications shown on /showcase, one source for the cards, the app pages and the ready-made prompts (INV-9).
// Every text has a Vietnamese and an English version; the page shows the visitor's language.

const SHOP = 'https://shop.linkactionprotocol.com';

export const DEMOS = [
  {
    slug: 'shop',
    origin: SHOP,
    directory: '/site/shop-linkactionprotocol-com',
    source: 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/shop',
    // Screenshots made with site/scripts/shot.mjs.
    preview: { desktop: '/images/demo/shop-desktop.webp', mobile: '/images/demo/shop-mobile.webp' },
    // Where each step starts on the 13 s walkthrough (fraction of the loop), for the step buttons.
    marks: [0.1, 0.3, 0.52, 0.8],
    name: { vi: 'nếp. shop thời trang', en: 'nếp. fashion shop' },
    tagline: {
      vi: 'Shop thời trang mà trợ lý AI nào cũng dùng được: tìm đồ, phối cả bộ, giữ đồ để thử, thiết kế áo lớp.',
      en: 'A clothing shop any AI assistant can use: find clothes, put together outfits, hold items to try on, design class tees.',
    },
    lead: {
      vi: 'Bạn nhắn cho ChatGPT, Claude hay Gemini, kể cả bản miễn phí. AI đọc shop, chọn món còn hàng rồi soạn sẵn một đường link. Bạn mở link, xem lại và tự bấm xác nhận. AI không bấm gì, không cần mật khẩu của bạn.',
      en: 'Message ChatGPT, Claude or Gemini, free tiers included. The AI reads the shop, picks items in stock and prepares one link. You open it, check it and confirm yourself. The AI clicks nothing and never needs your password.',
    },
    steps: [
      { vi: 'Bạn nói điều mình cần', en: 'You say what you need' },
      { vi: 'AI đọc shop, soạn sẵn link', en: 'The AI reads the shop and writes a link' },
      { vi: 'Bạn mở link, shop kiểm tra hàng thật', en: 'You open it; the shop checks real stock' },
      { vi: 'Bạn bấm xác nhận, nhận biên nhận', en: 'You confirm and get a receipt' },
    ],
    // Texts inside the animated phone.
    phone: {
      ask: { vi: 'Phối giúp mình bộ đi sinh nhật dưới 1,5 triệu, size M, giữ ở Quận 3 nhé', en: 'Put together a birthday outfit under 1.5M VND, size M, and hold it at District 3' },
      reply: { vi: 'Mình chọn đầm hoa nhí, túi mini và sandal, đều còn ở Quận 3. Mở link để xem và giữ:', en: 'I picked a floral dress, a mini bag and sandals, all in stock at District 3. Open the link to check and hold:' },
      link: 'shop.linkactionprotocol.com/hold?items=DM03-cream-M,PK03-beige-F,GI02-beige-37&branch=Q3',
      title: { vi: 'Giữ 3 món tại Quận 3', en: 'Hold 3 items at District 3' },
      total: { vi: '1.200.000đ · giữ miễn phí 24 giờ', en: '1,200,000 VND · free 24-hour hold' },
      button: { vi: 'Giữ đồ để thử', en: 'Hold to try on' },
      done: { vi: 'Đang giữ', en: 'Held' },
      receipt: { vi: 'Mã HOLD-7K2M9Q · ghé thử trước 17:00 mai', en: 'Code HOLD-7K2M9Q · try on before 17:00 tomorrow' },
      images: ['/images/demo/DM03-cream.webp', '/images/demo/PK03-beige.webp', '/images/demo/GI02-beige.webp'],
    },
    prompts: [
      {
        title: { vi: 'Phối cả bộ cho một dịp', en: 'A whole outfit for an occasion' },
        prompt: {
          vi: `Đọc ${SHOP} rồi phối cho mình một bộ đi đám cưới ngoài trời dưới 900.000đ, size M, còn hàng ở Quận 3. Mình đi đôi sneaker trắng có sẵn. Cho mình link xem cả bộ.`,
          en: `Read ${SHOP} and put together an outfit for an outdoor wedding under 900,000 VND, size M, in stock at District 3. I will wear my own white sneakers. Give me the link to view the whole outfit.`,
        },
        expect: { vi: 'Link xem cả bộ: ảnh, giá từng món, tổng tiền, chi nhánh còn đủ hàng. Không cần bấm xác nhận.', en: 'A link to the whole outfit: photos, prices, total and which branches have it all. Nothing to confirm.' },
      },
      {
        title: { vi: 'Giữ đồ để thử', en: 'Hold items to try on' },
        prompt: {
          vi: `Đọc ${SHOP} rồi giữ giúp mình đầm hoa nhí màu kem size M và túi đeo chéo mini màu be ở Quận 3 để chiều mai mình ghé thử. Tên mình là Lan, số điện thoại 0901234567.`,
          en: `Read ${SHOP} and hold the cream floral dress in size M and the beige mini crossbody bag at District 3 so I can try them on tomorrow afternoon. My name is Lan, phone 0901234567.`,
        },
        expect: { vi: 'Link giữ đồ, tên và số điện thoại nằm sau dấu # (không gửi lên máy chủ). Bạn mở link, kiểm tra rồi tự bấm giữ.', en: 'A hold link with your name and phone after # (never sent to the server). You open it, check, and press hold yourself.' },
      },
      {
        title: { vi: 'So size bằng số đo', en: 'Compare sizes with a measurement' },
        prompt: {
          vi: `Đọc ${SHOP}. Áo sơ mi mình đang mặc vừa đo ngang ngực 52 cm. Sơ mi linen cổ tàu của shop thì mình nên lấy size nào?`,
          en: `Read ${SHOP}. A shirt that fits me measures 52 cm across the chest. Which size of the shop's linen band-collar shirt should I take?`,
        },
        expect: { vi: 'Link so size: trang tính ngay chênh lệch từng size, số đo của bạn chỉ nằm trên máy bạn.', en: 'A size link: the page computes the difference per size at once; your measurement stays on your device.' },
      },
      {
        title: { vi: 'Thiết kế áo lớp và báo giá', en: 'Design a class tee and get a quote' },
        prompt: {
          vi: `Đọc ${SHOP} rồi thiết kế áo lớp 12A3: áo đen, chữ trắng nhỏ ở ngực trái, số 08 lớn sau lưng. Cho mình link xem thiết kế và báo giá 32 áo.`,
          en: `Read ${SHOP} and design a tee for class 12A3: black shirt, small white text on the left chest, a large number 08 on the back. Give me links to see the design and a quote for 32 tees.`,
        },
        expect: { vi: 'Link thiết kế hiện mặt trước, mặt sau ngay; link báo giá tính theo bậc số lượng.', en: 'A design link that draws front and back at once, and a quote link priced by quantity tier.' },
      },
      {
        title: { vi: 'Hỏi tồn kho theo size', en: 'Ask about stock by size' },
        prompt: {
          vi: `Đọc ${SHOP} rồi xem shop còn đầm nào size M ở Quận 3 dưới 600 nghìn không, kèm link từng món.`,
          en: `Read ${SHOP} and tell me which dresses are in stock in size M at District 3 under 600,000 VND, with a link for each.`,
        },
        expect: { vi: 'AI đọc trang tồn kho cố định của shop rồi liệt kê món còn size, kèm link.', en: 'The AI reads the shop\'s fixed stock pages and lists what is in your size, with links.' },
      },
    ],
  },
];

export const DEMO = Object.fromEntries(DEMOS.map((d) => [d.slug, d]));

/** Open a prompt directly in an assistant that accepts a prefilled question in its URL. */
export const ASSISTANTS = [
  { name: 'ChatGPT', url: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
  { name: 'Claude', url: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}` },
];
