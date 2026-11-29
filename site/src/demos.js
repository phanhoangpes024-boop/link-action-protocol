// Demo applications shown on /showcase, one source for the cards, the app pages and the ready-made prompts (INV-9).
// Every text has a Vietnamese and an English version; the page shows the visitor's language.

const SHOP = 'https://shop.linkactionprotocol.com';
const CLINIC = 'https://clinic.linkactionprotocol.com';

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
      brand: 'nếp.',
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
  {
    slug: 'clinic',
    origin: CLINIC,
    source: 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/clinic',
    // Screenshots made with site/scripts/shot.mjs from the clinic app.
    preview: { desktop: '/images/demo/clinic-desktop.webp', mobile: '/images/demo/clinic-mobile.webp' },
    marks: [0.1, 0.3, 0.52, 0.8],
    name: { vi: 'Lịch Mộc đặt lịch khám', en: 'Lịch Mộc clinic booking' },
    tagline: {
      vi: 'Phòng khám mô phỏng mà trợ lý AI nào cũng đặt lịch được: xem giờ trống theo chuyên khoa, chuẩn bị lịch hẹn để bạn xác nhận.',
      en: 'A simulated clinic any AI assistant can book: see open times by specialty and prepare an appointment for you to confirm.',
    },
    lead: {
      vi: 'Bạn nhắn cho ChatGPT, Claude hay Gemini. AI đọc lịch còn trống của các phòng khám mẫu rồi soạn sẵn một đường link. Bạn mở link, xem đúng giờ khám và tự bấm xác nhận. Tên bạn chỉ nằm sau dấu #, không gửi lên máy chủ. Các phòng khám và lịch hẹn đều là dữ liệu minh họa.',
      en: 'Message ChatGPT, Claude or Gemini. The AI reads the open times of the sample clinics and prepares one link. You open it, see the exact appointment and confirm yourself. Your name stays after the #, never sent to the server. All clinics and appointments are sample data.',
    },
    steps: [
      { vi: 'Bạn nói cần khám gì, khi nào', en: 'You say what and when' },
      { vi: 'AI đọc lịch trống, soạn sẵn link', en: 'The AI reads open times and writes a link' },
      { vi: 'Bạn mở link, phòng khám kiểm tra lại giờ', en: 'You open it; the clinic checks the time again' },
      { vi: 'Bạn bấm xác nhận, nhận phiếu hẹn', en: 'You confirm and get an appointment slip' },
    ],
    phone: {
      brand: 'Lịch Mộc',
      ask: { vi: 'Đặt giúp mình lịch khám răng sáng thứ Ba, giờ sớm nhất còn trống. Tên mình là Lan', en: 'Book me a dental check-up on Tuesday morning, the earliest open time. My name is Lan' },
      reply: { vi: 'Nha khoa Vườn Sáng còn trống 09:00 thứ Ba 01/12. Mở link để kiểm tra và xác nhận:', en: 'Vườn Sáng Dental has 09:00 open on Tuesday 1 Dec. Open the link to check and confirm:' },
      link: 'clinic.linkactionprotocol.com/book?service=dental&date=2026-12-01&time=09:00#name=Lan',
      title: { vi: 'Răng hàm mặt · Nha khoa Vườn Sáng', en: 'Dental · Vườn Sáng Dental' },
      total: { vi: '09:00 · thứ Ba 01/12 · Quận 7', en: '09:00 · Tuesday 1 Dec · District 7' },
      button: { vi: 'Xác nhận đặt lịch', en: 'Confirm booking' },
      done: { vi: 'Đã giữ lịch', en: 'Booked' },
      receipt: { vi: 'Phiếu hẹn mẫu · 09:00 thứ Ba 01/12', en: 'Sample slip · 09:00 Tuesday 1 Dec' },
      images: ['/images/demo/clinic-photo.webp'],
    },
    prompts: [
      {
        title: { vi: 'Xem giờ còn trống', en: 'See open times' },
        prompt: {
          vi: `Đọc ${CLINIC} rồi xem giúp mình ngày mai khám da liễu còn những giờ nào, cho mình link xem lịch.`,
          en: `Read ${CLINIC} and tell me which dermatology times are open tomorrow, with a link to the schedule.`,
        },
        expect: { vi: 'AI đọc trang lịch cố định của ngày mai, liệt kê giờ trống và đưa link xem lịch. Không cần bấm xác nhận.', en: 'The AI reads tomorrow\'s fixed schedule page, lists open times and links the schedule. Nothing to confirm.' },
      },
      {
        title: { vi: 'Đặt lịch, điền sẵn tên', en: 'Book with your name prefilled' },
        prompt: {
          vi: `Đọc ${CLINIC} rồi đặt giúp mình lịch khám răng sáng thứ Ba tuần này, giờ sớm nhất còn trống. Tên mình là Lan.`,
          en: `Read ${CLINIC} and book me a dental check-up this Tuesday morning, the earliest open time. My name is Lan.`,
        },
        expect: { vi: 'Link đặt lịch, tên nằm sau dấu # (không gửi lên máy chủ). Bạn mở link, kiểm tra giờ rồi tự bấm xác nhận.', en: 'A booking link with your name after # (never sent to the server). You open it, check the time and confirm yourself.' },
      },
      {
        title: { vi: 'Chọn theo khu vực', en: 'Choose by district' },
        prompt: {
          vi: `Đọc ${CLINIC}. Mình ở Bình Thạnh, cuối tuần này cho bé đi khám nhi buổi sáng được không? Cho mình link đặt lịch.`,
          en: `Read ${CLINIC}. I live in Bình Thạnh. Can my child see a pediatrician on a morning this weekend? Give me the booking link.`,
        },
        expect: { vi: 'AI chọn phòng khám nhi ở Bình Thạnh, tìm giờ sáng còn trống cuối tuần và soạn link đặt lịch.', en: 'The AI picks the pediatric clinic in Bình Thạnh, finds an open weekend morning time and writes the booking link.' },
      },
      {
        title: { vi: 'Giờ đã kín thì sao', en: 'When the time is taken' },
        prompt: {
          vi: `Đọc ${CLINIC} rồi đặt giúp mình khám mắt 14:30 ngày mai. Nếu giờ đó hết thì chọn giờ gần nhất còn trống.`,
          en: `Read ${CLINIC} and book an eye exam at 14:30 tomorrow. If that time is taken, pick the nearest open time.`,
        },
        expect: { vi: 'Nếu giờ đã kín, trang báo rõ và gợi ý sẵn link các giờ khác còn trống.', en: 'If the time is taken, the page says so and offers ready links to other open times.' },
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
