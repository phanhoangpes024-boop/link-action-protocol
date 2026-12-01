// Demo applications shown on /showcase, one source for the cards, the app pages and the ready-made prompts (INV-9).
// Every text has a Vietnamese and an English version; the page shows the visitor's language.

import { nextWeekday } from './dates.js';
const SHOP = 'https://shop.linkactionprotocol.com';
const CLINIC = 'https://clinic.linkactionprotocol.com';
const MAZE = 'https://maze.linkactionprotocol.com';
const HOUSE = 'https://house.linkactionprotocol.com';
const BLENDER = 'https://blender.linkactionprotocol.com';
const MOTION = 'https://motion.linkactionprotocol.com';
const KRITA = 'https://krita.linkactionprotocol.com';
const TOYSHOP = 'https://toyshop.linkactionprotocol.com';

export const DEMOS = [
  {
    slug: 'blender',
    // The flagship: first, and a wide card on the home page and the showcase.
    featured: true,
    // The app runs inside Blender on the visitor's computer; this page has the download and the guide.
    origin: BLENDER,
    host: '127.0.0.1:8795',
    source: 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/blender',
    // Screenshots of the add-on's preview page (blender/tests/serve.py) and a Cycles render of the study.
    preview: { desktop: '/images/demo/blender-desktop.webp', mobile: '/images/demo/blender-mobile.webp' },
    marks: [0.1, 0.3, 0.52, 0.8],
    name: { vi: 'LAP cho Blender, cảnh 3D từ một link', en: 'LAP for Blender: 3D scenes from a link' },
    tagline: {
      vi: 'Bất kỳ AI nào cũng dựng và sửa cảnh trong Blender bằng một đường link: xem ảnh render trước và sau, bấm Áp dụng, hoàn tác được. Không có dòng code nào chạy trong Blender.',
      en: 'Any AI builds and changes a Blender scene with one link: rendered before and after, click Apply, undo any time. No code ever runs in Blender.',
    },
    lead: {
      vi: 'Add-on biến Blender thành một website LAP ngay trên máy bạn, ở 127.0.0.1. AI viết link với các bước như thêm bàn, đổi vật liệu, đặt đèn, đặt camera; một Blender chạy nền render bản sao cảnh để bạn xem trước. Cảnh thật chỉ đổi khi bạn bấm Áp dụng, và mỗi lần là một bước Ctrl+Z. Khác Blender MCP: AI nào cũng dùng được, kể cả ChatGPT trên web, và không gửi code Python.',
      en: 'The add-on turns Blender into a LAP website on your own computer, at 127.0.0.1. The AI writes a link with steps such as add a table, change a material, place a light or the camera; a background Blender renders a copy of the scene so you can preview it. The real scene changes only when you click Apply, one Ctrl+Z step each time. Unlike Blender MCP, any AI can use it, even ChatGPT on the web, and it never sends Python code.',
    },
    steps: [
      { vi: 'Chép cảnh trong Blender, nói điều bạn muốn', en: 'Copy the scene in Blender, say what you want' },
      { vi: 'AI viết các bước vào một link', en: 'The AI writes the steps into a link' },
      { vi: 'Xem ảnh render trước và sau', en: 'See the rendered before and after' },
      { vi: 'Bấm Áp dụng, hoàn tác bất cứ lúc nào', en: 'Click Apply, undo any time' },
    ],
    phone: {
      brand: 'LAP · Blender',
      ask: { vi: 'Dựng giúp mình góc làm việc ấm cúng trong Blender, ánh hoàng hôn', en: 'Build me a cozy study in Blender, sunset light' },
      reply: { vi: 'Phòng có bàn gỗ óc chó, laptop, cốc, đèn cây, kệ sách, chậu cây và sofa. Mở link để xem trước:', en: 'A room with a walnut desk, laptop, mug, floor lamp, bookshelf, plant and sofa. Open the link to preview:' },
      link: '127.0.0.1:8795/edit?scene=new&ops=add:room;add:table,material=walnut;add:laptop,at=-1.1/1.6/0.75',
      title: { vi: 'Xem trước: góc làm việc', en: 'Preview: a cozy study' },
      total: { vi: '12 bước · ảnh render trước và sau', en: '12 steps · rendered before and after' },
      button: { vi: 'Áp dụng vào Blender', en: 'Apply to Blender' },
      done: { vi: 'Đã áp dụng', en: 'Applied' },
      receipt: { vi: 'Một bước Ctrl+Z, có nút Hoàn tác', en: 'One Ctrl+Z step, with an Undo button' },
      images: ['/images/demo/blender-photo.webp'],
    },
    prompts: [
      {
        title: { vi: 'Dựng cảnh mới', en: 'Build a new scene' },
        prompt: {
          vi: `Đọc ${BLENDER}/llms.txt rồi cho mình một link dựng trong Blender một góc làm việc ấm cúng: bàn gỗ óc chó có laptop và cốc, ghế, đèn cây, kệ sách, chậu cây, sofa, ánh hoàng hôn.`,
          en: `Read ${BLENDER}/llms.txt and give me a link that builds a cozy study in Blender: a walnut desk with a laptop and a mug, a chair, a floor lamp, a bookshelf, a plant, a sofa and sunset light.`,
        },
        expect: { vi: 'Một link tới 127.0.0.1:8795 với scene=new. Mở khi Blender đang chạy add-on: thấy ảnh render, bấm Áp dụng là cảnh mới hiện ra.', en: 'A link to 127.0.0.1:8795 with scene=new. Open it while Blender runs the add-on: you see a render, and Apply builds the new scene.' },
      },
      {
        title: { vi: 'Sửa cảnh đang có', en: 'Change your own scene' },
        prompt: {
          vi: `Đọc ${BLENDER}/llms.txt. Đây là cảnh Blender của mình (bấm Copy scene for AI trong tab LAP rồi dán vào đây). Đổi mặt bàn sang gỗ sồi, chân bàn thép đen, thêm một đèn mảng chiếu vào bàn và đặt camera nhìn toàn cảnh.`,
          en: `Read ${BLENDER}/llms.txt. Here is my Blender scene (click Copy scene for AI in the LAP tab and paste it here). Make the desk top oak with black steel legs, add an area light aimed at the desk and frame everything with the camera.`,
        },
        expect: { vi: 'Link dùng đúng tên vật thể trong cảnh của bạn. Gõ sai tên thì trang báo và đưa link đã sửa.', en: 'The link uses the exact names from your scene. A wrong name is reported with a corrected link.' },
      },
      {
        title: { vi: 'Cảnh có chuyển động', en: 'Something that moves' },
        prompt: {
          vi: `Đọc ${BLENDER}/llms.txt rồi làm trong Blender một đầu khỉ Suzanne bằng vàng, làm mịn, xoay tròn 6 giây trên bệ đá cẩm thạch, ánh sáng studio.`,
          en: `Read ${BLENDER}/llms.txt and make, in Blender, a smooth gold Suzanne spinning for 6 seconds on a marble stand, with studio light.`,
        },
        expect: { vi: 'Áp dụng xong, bấm Play trong Blender là thấy đầu khỉ xoay. Hoàn tác xóa cả cảnh mới.', en: 'After Apply, press Play in Blender to see it spin. Undo removes the whole new scene.' },
      },
    ],
  },
  {
    slug: 'motion',
    origin: MOTION,
    source: 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/motion',
    // Screenshots made in headless Chrome: the import page after the sample sheet, and the drawn sample on a phone.
    preview: { desktop: '/images/demo/motion-desktop.webp', mobile: '/images/demo/motion-mobile.webp' },
    marks: [0.1, 0.3, 0.52, 0.8],
    name: { vi: 'LAP Motion, bức vẽ thành nhân vật cử động', en: 'LAP Motion: drawings that move' },
    tagline: {
      vi: 'AI vẽ ảnh vẽ một bảng bộ phận; LAP Motion tự tách mảnh, gắn xương tay chân và làm sẵn 10 hoạt ảnh. Sau đó AI nào cũng sửa tiếp bằng một đường link, xem trước rồi mới áp dụng.',
      en: 'An image model draws a sheet of parts; LAP Motion traces them, rigs arms and legs with bones and makes ten animations. Then any AI keeps editing with a link you preview before applying.',
    },
    lead: {
      vi: 'Phần mềm hoạt ảnh làm cho AI agent, ý tưởng từ Rive: nhân vật, hoạt ảnh và state machine viết bằng các bước trong một link. AI vẽ ảnh vẽ đẹp nhưng không biết làm chuyển động, nên LAP Motion đưa nó một prompt có quy ước cứng: 22 bộ phận viền đen tô màu phẳng. Bạn thả ảnh vào, trình duyệt tách từng mảnh thành hình vector giữ nguyên màu, gắn xương và làm sẵn nói, đi, nhảy, vẫy tay. Nhân vật nhúng vào web bằng một thẻ, trang web điều khiển bằng state machine.',
      en: 'An animation tool made for AI agents, inspired by Rive: characters, animations and state machines written as steps in a link. Image models draw well but cannot animate, so LAP Motion hands them a prompt with strict rules: 22 parts with black outlines and flat colours. Drop the picture in, and the browser traces every part into vector shapes in its own colours, adds bones, and makes talking, walking, dancing and waving. The character goes on any website with one tag, driven by its state machine.',
    },
    steps: [
      { vi: 'Lấy prompt, nhờ AI vẽ bảng bộ phận', en: 'Get the prompt, let an image model draw the parts' },
      { vi: 'Thả ảnh: tự tách mảnh, gắn xương', en: 'Drop the picture: parts traced and rigged' },
      { vi: 'AI sửa màu, thêm động tác bằng link', en: 'The AI changes colours and moves with a link' },
      { vi: 'Nhúng lên web, điều khiển bằng state machine', en: 'Put it on a website, drive it with its state machine' },
    ],
    phone: {
      brand: 'LAP Motion',
      ask: { vi: 'Cho Bi mặc áo đỏ, quần đen, bấm vào thì nhảy múa', en: 'Give Bi a red hoodie and black trousers, and make him dance when clicked' },
      reply: { vi: 'Đổi màu áo, quần và nối cú bấm với hoạt ảnh Dance. Mở link để xem trước:', en: 'New colours for the hoodie and trousers, and a click now starts Dance. Open the link to preview:' },
      link: 'motion.linkactionprotocol.com/p/samplebi2222/edit?ops=set:Torso_2,fill=e5484d;set:LegL_2,fill=2f3542;set:LegR_2,fill=2f3542',
      title: { vi: 'Xem trước: Bi áo đỏ', en: 'Preview: Bi in red' },
      total: { vi: '4 bước · trước và sau chạy cạnh nhau', en: '4 steps · before and after play side by side' },
      button: { vi: 'Áp dụng', en: 'Apply' },
      done: { vi: 'Đã áp dụng', en: 'Applied' },
      receipt: { vi: 'Phiên bản mới, có nút hoàn tác', en: 'A new version, with an Undo button' },
      images: ['/images/demo/motion-photo.webp'],
    },
    prompts: [
      {
        title: { vi: 'Nhân vật từ một bức vẽ', en: 'A character from a drawing' },
        prompt: {
          vi: `Đọc ${MOTION}/llms.txt. Mình muốn một nhân vật cô bé tóc hai bím, áo len đỏ, váy xanh để đặt lên website. Đưa mình link trang prompt vẽ rồi chỉ mình làm tiếp.`,
          en: `Read ${MOTION}/llms.txt. I want a character for my website: a girl with two braids, a red sweater and a blue skirt. Give me the link to the drawing prompt and walk me through the rest.`,
        },
        expect: { vi: 'Một link /draw?look=... có sẵn prompt. Dán prompt vào ChatGPT, thả ảnh nó vẽ vào trang /import là có nhân vật cử động được.', en: 'A /draw?look=... link with the prompt ready. Paste it into ChatGPT, drop its picture on /import and the character moves.' },
      },
      {
        title: { vi: 'Sửa nhân vật có sẵn', en: 'Change a character' },
        prompt: {
          vi: `Đọc ${MOTION}/llms.txt rồi đọc ${MOTION}/p/samplebi2222/file.txt. Đổi áo của Bi thành màu đỏ, quần màu đen, và cho Bi nhảy múa khi được bấm.`,
          en: `Read ${MOTION}/llms.txt, then ${MOTION}/p/samplebi2222/file.txt. Make Bi's hoodie red and his trousers black, and make him dance when clicked.`,
        },
        expect: { vi: 'Link sửa với trước và sau chạy cạnh nhau. Bi là dự án mẫu nên bấm sẽ tạo bản sao riêng cho bạn.', en: 'An edit link with before and after side by side. Bi is a sample, so clicking makes your own copy.' },
      },
      {
        title: { vi: 'Hoạt ảnh từ đầu', en: 'An animation from scratch' },
        prompt: {
          vi: `Đọc ${MOTION}/llms.txt rồi làm cho mình một chú mèo hoạt hình: thở, vẫy đuôi, chớp mắt, bấm vào thì kêu meo (miệng mở). Có state machine để mình bật tắt.`,
          en: `Read ${MOTION}/llms.txt and make me a cartoon cat: breathing, a wagging tail, blinking, and a meow (mouth open) when clicked. Add a state machine I can switch.`,
        },
        expect: { vi: 'Một link /new?ops=... Mở ra là mèo chạy; bấm Tạo dự án để lưu, rồi chép mã nhúng lên web.', en: 'A /new?ops=... link. It plays as soon as it opens; click Create to keep it, then copy the embed code to your website.' },
      },
    ],
  },
  {
    slug: 'krita',
    // A plugin on the visitor's computer, like Blender: this page has the download and the guide.
    origin: KRITA,
    host: '127.0.0.1:8796',
    source: 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/krita',
    // Screenshots from krita/tests/browser.mjs (the plugin's preview page) and a picture made in Krita through LAP.
    preview: { desktop: '/images/demo/krita-desktop.webp', mobile: '/images/demo/krita-mobile.webp' },
    marks: [0.1, 0.3, 0.52, 0.8],
    name: { vi: 'LAP Krita, vẽ trong Krita bằng một link', en: 'LAP Krita: paint in Krita from a link' },
    tagline: {
      vi: 'Bất kỳ AI nào cũng vẽ được trong Krita: layer, hình, gradient, nét, chữ. Xem trước và sau, bấm áp dụng thì Krita mở tài liệu mới có đủ layer; bản gốc giữ nguyên.',
      en: 'Any AI paints in Krita: layers, shapes, gradients, strokes, text. See before and after; confirming opens a new layered document in Krita, and the original stays as it was.',
    },
    lead: {
      vi: 'Plugin biến Krita thành một website LAP ngay trên máy bạn, ở 127.0.0.1. AI viết link với các bước vẽ; trang xem trước vẽ thử trong trình duyệt để bạn so trước và sau. Bấm áp dụng thì Krita mở kết quả thành tài liệu mới, mỗi bước một layer để bạn vẽ tiếp bằng tay. Không chạy code, không ghi đè file, chữ trong tranh không đi vào nhật ký máy chủ.',
      en: 'The plugin turns Krita into a LAP website on your own computer, at 127.0.0.1. The AI writes a link with drawing steps; the preview page draws it in the browser so you can compare before and after. Confirming opens the result in Krita as a new document, one layer per step, ready for your own brush. No code runs, no file is overwritten, and words in the picture stay out of server logs.',
    },
    steps: [
      { vi: 'Nói điều bạn muốn vẽ', en: 'Say what you want painted' },
      { vi: 'AI viết các bước vẽ vào link', en: 'The AI writes the drawing steps into a link' },
      { vi: 'Xem trước và sau ngay trên máy', en: 'See before and after on your computer' },
      { vi: 'Áp dụng: tài liệu mới có layer', en: 'Confirm: a new layered document' },
    ],
    phone: {
      brand: 'LAP · Krita',
      ask: { vi: 'Vẽ giúp mình tranh hoàng hôn trên núi trong Krita, có mặt trời', en: 'Paint me a mountain sunset with the sun in Krita' },
      reply: { vi: 'Bầu trời chuyển màu, mặt trời và hai lớp núi, mỗi thứ một layer. Mở link để xem trước:', en: 'A gradient sky, the sun and two mountain ridges, each on its own layer. Open the link to preview:' },
      link: '127.0.0.1:8796/create?ops=layer:sky;gradient:navy/teal;layer:sun;ellipse:440/100/180/180,color=coral;layer:hills',
      title: { vi: 'Xem trước: hoàng hôn', en: 'Preview: sunset' },
      total: { vi: '768 × 768 px · 7 layer', en: '768 × 768 px · 7 layers' },
      button: { vi: 'Áp dụng vào Krita', en: 'Open in Krita' },
      done: { vi: 'Đã mở trong Krita', en: 'Opened in Krita' },
      receipt: { vi: 'Tài liệu mới, bản gốc giữ nguyên', en: 'A new document; the original is unchanged' },
      images: ['/images/demo/krita-photo.webp'],
    },
    prompts: [
      {
        title: { vi: 'Vẽ tranh mới', en: 'Paint a new picture' },
        prompt: {
          vi: `Đọc ${KRITA}/llms.txt rồi cho mình một link vẽ trong Krita tranh hoàng hôn trên núi: trời chuyển từ xanh đậm sang xanh ngọc, mặt trời màu san hô, hai lớp núi, mỗi thứ một layer.`,
          en: `Read ${KRITA}/llms.txt and give me a link that paints a mountain sunset in Krita: a sky from navy to teal, a coral sun and two ridges, each on its own layer.`,
        },
        expect: { vi: 'Một link tới 127.0.0.1:8796/create. Mở khi Krita đang chạy plugin: thấy trước và sau, bấm áp dụng là Krita mở tài liệu mới.', en: 'A link to 127.0.0.1:8796/create. Open it while Krita runs the plugin: before and after, and confirming opens a new document.' },
      },
      {
        title: { vi: 'Sửa tranh đang mở', en: 'Change your open picture' },
        prompt: {
          vi: `Đọc ${KRITA}/llms.txt. Mình đã chia sẻ tài liệu đang mở trong Krita. Đọc http://127.0.0.1:8796/documents.txt rồi thêm một layer viền khung màu vàng và làm mờ layer nền còn 60%.`,
          en: `Read ${KRITA}/llms.txt. I shared my open Krita document. Read http://127.0.0.1:8796/documents.txt, then add a gold frame layer and fade the background layer to 60%.`,
        },
        expect: { vi: 'Một link /edit?id=...: Krita mở bản sao có thêm layer, tài liệu gốc không đổi.', en: 'An /edit?id=... link: Krita opens a copy with the new layer; the original document stays.' },
      },
    ],
  },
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
      // The sample Tuesday is the next one after today, worked out on every page view, so the link never expires.
      get reply() { const d = nextWeekday(2); return { vi: `Nha khoa Vườn Sáng còn trống 09:00 ${d.vi}. Mở link để kiểm tra và xác nhận:`, en: `Vườn Sáng Dental has 09:00 open on ${d.en}. Open the link to check and confirm:` }; },
      get link() { return `clinic.linkactionprotocol.com/book?service=dental&date=${nextWeekday(2).iso}&time=09:00#name=Lan`; },
      title: { vi: 'Răng hàm mặt · Nha khoa Vườn Sáng', en: 'Dental · Vườn Sáng Dental' },
      get total() { const d = nextWeekday(2); return { vi: `09:00 · ${d.vi} · Quận 7`, en: `09:00 · ${d.en} · District 7` }; },
      button: { vi: 'Xác nhận đặt lịch', en: 'Confirm booking' },
      done: { vi: 'Đã giữ lịch', en: 'Booked' },
      get receipt() { const d = nextWeekday(2); return { vi: `Phiếu hẹn mẫu · 09:00 ${d.vi}`, en: `Sample slip · 09:00 ${d.en}` }; },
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
  {
    slug: 'maze',
    origin: MAZE,
    source: 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/maze',
    // Screenshots made in headless Chrome with WebGL (the game is 3D).
    preview: { desktop: '/images/demo/maze-desktop.webp', mobile: '/images/demo/maze-mobile.webp' },
    marks: [0.1, 0.3, 0.52, 0.8],
    name: { vi: 'Mê Lộ, mê cung 3D', en: 'Mê Lộ 3D maze' },
    tagline: {
      vi: 'Mê cung 3D góc nhìn thứ nhất: chìa khóa, tấm nén, cổng dịch chuyển, tường bí mật, sao và huy chương, chuỗi 50 màn. AI tạo màn bằng một link ngắn, gửi link là gửi thử thách.',
      en: 'A first-person 3D maze with keys, floor plates, teleports, secret walls, stars, medals and a 50-level chain. The AI makes a level with one short link; sending the link sends the challenge.',
    },
    lead: {
      vi: 'Bạn nhờ ChatGPT, Claude hay Gemini tạo một mê cung. AI chỉ viết một link ngắn cỡ 15 token: seed, kích thước, chủ đề, số cửa khóa. Mở link là vào mê cung 3D, không cần xác nhận gì. Gửi link cho bạn bè là gửi luôn màn chơi. Không có tài khoản, không lưu gì: link chính là màn chơi.',
      en: 'Ask ChatGPT, Claude or Gemini for a maze. The AI writes one short link, about 15 tokens: seed, size, theme, locked doors. Open it and you are in a 3D maze, nothing to confirm. Send the link to a friend and you send the level. No account, nothing stored: the link is the level.',
    },
    steps: [
      { vi: 'Bạn xin một màn chơi', en: 'You ask for a level' },
      { vi: 'AI viết một link ngắn', en: 'The AI writes a short link' },
      { vi: 'Bạn mở link, mê cung 3D hiện ra', en: 'You open it; the 3D maze appears' },
      { vi: 'Thoát ra, gửi link thách bạn bè', en: 'Escape, then send the link to a friend' },
    ],
    phone: {
      brand: 'Mê Lộ',
      ask: { vi: 'Tạo cho mình một mê cung neon khó, có 2 cửa khóa, đặt tên Thành phố neon', en: 'Make me a hard neon maze with 2 locked doors, called Neon City' },
      reply: { vi: 'Màn của bạn đây, 25x25 ô, 2 chìa khóa. Mở là chơi:', en: 'Here is your level, 25x25 cells, 2 keys. Open it to play:' },
      link: 'maze.linkactionprotocol.com/play?seed=neon-dem&size=12&theme=neon&keys=2',
      title: { vi: 'Thành phố neon', en: 'Neon City' },
      total: { vi: '25x25 · 2 cửa khóa · ngắn nhất 272 bước', en: '25x25 · 2 locked doors · shortest 272 steps' },
      button: { vi: 'Bắt đầu', en: 'Start' },
      done: { vi: 'Thoát rồi!', en: 'You escaped!' },
      receipt: { vi: '286 bước · 4:12 · gửi link thách bạn bè', en: '286 steps · 4:12 · send the link to a friend' },
      images: ['/images/demo/maze-photo.webp'],
    },
    prompts: [
      {
        title: { vi: 'Tạo một màn chơi', en: 'Make a level' },
        prompt: {
          vi: `Đọc ${MAZE} rồi tạo cho mình một mê cung lâu đài cỡ vừa, có 2 cửa khóa, đặt tên "Hầm ngục của Minh". Cho mình link chơi.`,
          en: `Read ${MAZE} and make me a medium castle maze with 2 locked doors, called "Minh's Dungeon". Give me the link to play.`,
        },
        expect: { vi: 'Một link ngắn có seed, size, theme, keys và title. Mở là chơi ngay, không cần xác nhận.', en: 'A short link with seed, size, theme, keys and title. Open it and play at once, nothing to confirm.' },
      },
      {
        title: { vi: 'Chơi chuỗi màn khó dần', en: 'Play a chain of harder levels' },
        prompt: {
          vi: `Đọc ${MAZE} rồi cho mình chơi chuỗi màn từ dễ tới khó, bắt đầu từ màn 1, chủ đề rừng.`,
          en: `Read ${MAZE} and give me a chain of levels from easy to hard, starting at level 1, forest theme.`,
        },
        expect: { vi: 'Link có seed và level=1. Thoát xong có nút sang màn tiếp; càng lên cao càng có phòng rộng, chìa khóa, tấm nén, cổng dịch chuyển, tường bí mật.', en: 'A link with seed and level=1. After each escape a button opens the next level; higher levels add halls, keys, plates, teleports and secret walls.' },
      },
      {
        title: { vi: 'Để AI tự vẽ mê cung', en: 'Let the AI draw a maze' },
        prompt: {
          vi: `Đọc ${MAZE} rồi tự vẽ tay một mê cung 9x9 hình chữ S cho mình chơi.`,
          en: `Read ${MAZE} and hand-draw a 9x9 S-shaped maze for me to play.`,
        },
        expect: { vi: 'Link có grid=... do AI vẽ. Nếu AI vẽ hỏng (hàng lệch, không có đường ra), trang tự sửa và báo rõ đã sửa gì.', en: 'A link with grid=... drawn by the AI. If the drawing is broken (uneven rows, no way out), the page repairs it and says what changed.' },
      },
      {
        title: { vi: 'Thách AI giải đố', en: 'Challenge the AI to solve it' },
        prompt: {
          vi: `Giải giúp mình màn này rồi gửi link lời giải để mình xem lại: ${MAZE}/play?seed=rung-xanh&size=9&theme=forest&keys=1`,
          en: `Solve this level and send me the solution link so I can watch it: ${MAZE}/play?seed=rung-xanh&size=9&theme=forest&keys=1`,
        },
        expect: { vi: 'AI đọc bản đồ dạng chữ trên trang rồi trả link có moves=... Trang tự chạy lại để chấm đúng sai, rồi cho xem lại cả đường đi trong 3D.', en: 'The AI reads the text map on the page and returns a link with moves=... The page replays it, says right or wrong, and shows the run in 3D.' },
      },
    ],
  },
  {
    slug: 'house',
    origin: HOUSE,
    source: 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/house',
    // Screenshots made in headless Chrome with WebGL (the house is 3D).
    preview: { desktop: '/images/demo/house-desktop.webp', mobile: '/images/demo/house-mobile.webp' },
    marks: [0.1, 0.3, 0.52, 0.8],
    name: { vi: 'Nhà Mơ, bản vẽ thành nhà 3D', en: 'Nhà Mơ: drawings to a 3D house' },
    tagline: {
      vi: 'Gửi ảnh bản vẽ mặt bằng hoặc tả ngôi nhà cho AI; AI viết một link, mở ra là có mặt bằng từng tầng, mặt đứng và nhà 3D để xoay xem.',
      en: 'Send the AI a photo of a floor plan or describe the house; it writes one link that opens floor plans, a front elevation and a 3D house you can turn around.',
    },
    lead: {
      vi: 'AI đọc bản vẽ hoặc lời tả, ghi từng phòng và kích thước vào một đường link. Trang tự xếp phòng nếu chưa có tọa độ, kiểm tra phòng chồng nhau, cầu thang lệch tầng, rồi vẽ mặt bằng có kích thước, mặt đứng và dựng nhà 3D. Bản thiết kế quá dài thì dán vào trang, chỉ lưu trong trình duyệt của bạn. Bản vẽ chỉ để tham khảo ý tưởng, không dùng để thi công.',
      en: 'The AI reads the drawing or the description and puts each room and its size in one link. The page lays rooms out when no coordinates are given, checks overlaps and stairs that do not line up, then draws dimensioned floor plans, a front elevation and the 3D house. Long plans are pasted into the page and stay in your browser. Drawings are for ideas only, not for construction.',
    },
    steps: [
      { vi: 'Bạn gửi bản vẽ hoặc tả ngôi nhà', en: 'You send a drawing or describe the house' },
      { vi: 'AI viết bản thiết kế vào link', en: 'The AI writes the plan into a link' },
      { vi: 'Trang kiểm tra và vẽ mặt bằng', en: 'The page checks it and draws the plans' },
      { vi: 'Xoay xem nhà 3D, tải về', en: 'Turn the 3D house, download it' },
    ],
    phone: {
      brand: 'Nhà Mơ',
      ask: { vi: 'Đây là bản vẽ nhà mình (ảnh kèm theo). Dựng 3D giúp mình nhé', en: 'Here is my floor plan (photo attached). Build it in 3D for me' },
      reply: { vi: 'Nhà 2 tầng trên lô 6x15: gara, phòng khách, bếp; tầng 2 hai phòng ngủ và ban công. Mở link để xem:', en: 'Two floors on a 6x15 lot: garage, living room, kitchen; two bedrooms and a balcony upstairs. Open the link:' },
      link: 'house.linkactionprotocol.com/plan?lot=6x15&f1=garage:0,0,6,4;living:0,4,6,5;stairs:0,9,2,4;kitchen:2,9,4,4',
      title: { vi: 'Nhà phố theo bản vẽ', en: 'Town house from the drawing' },
      total: { vi: '2 tầng · 172,8 m² sàn · mái bằng', en: '2 floors · 172.8 m² floor area · flat roof' },
      button: { vi: 'Xem nhà 3D', en: 'View in 3D' },
      done: { vi: 'Đã dựng xong', en: 'Built' },
      receipt: { vi: 'Mặt bằng, mặt đứng, tải .glb cho Blender', en: 'Plans, elevation, .glb download for Blender' },
      images: ['/images/demo/house-photo.webp'],
    },
    prompts: [
      {
        title: { vi: 'Dựng nhà từ bản vẽ', en: 'Build a house from a drawing' },
        prompt: {
          vi: `Đọc ${HOUSE}. Đây là bản vẽ mặt bằng nhà mình (gửi kèm ảnh). Đọc kích thước từng phòng rồi dựng thành nhà 3D cho mình xem.`,
          en: `Read ${HOUSE}. Here is the floor plan of my house (photo attached). Read each room's size and build it in 3D for me.`,
        },
        expect: { vi: 'Link có tọa độ từng phòng. Trang vẽ lại mặt bằng để bạn so với bản gốc; sai chỗ nào thì nói AI sửa.', en: 'A link with each room\'s position. The page redraws the plan so you can compare it with the original; tell the AI what to fix.' },
      },
      {
        title: { vi: 'Thiết kế nhà ống', en: 'Design a tube house' },
        prompt: {
          vi: `Đọc ${HOUSE} rồi dựng giúp mình nhà ống 3 tầng trên lô 5x20: tầng 1 gara, phòng khách, bếp; tầng 2 hai phòng ngủ có ban công; tầng 3 phòng thờ và sân thượng.`,
          en: `Read ${HOUSE} and build a 3-storey tube house on a 5x20 lot: garage, living room and kitchen downstairs; two bedrooms with a balcony on the second floor; an altar room and a roof terrace on top.`,
        },
        expect: { vi: 'Link chỉ cần liệt kê phòng; trang tự xếp, đặt cầu thang thẳng hàng các tầng, thêm cửa và cửa sổ.', en: 'The link only lists rooms; the page lays them out, lines the stairs up and adds doors and windows.' },
      },
      {
        title: { vi: 'Sửa qua hội thoại', en: 'Change it by chatting' },
        prompt: {
          vi: `Đọc ${HOUSE} rồi thiết kế nhà vườn cấp 4 mái ngói trên lô 10x14, có 2 phòng ngủ và sân trước. Sau đó đổi mái thành bốn mái và thêm phòng làm việc.`,
          en: `Read ${HOUSE} and design a one-storey garden house with a tiled roof on a 10x14 lot, two bedrooms and a front yard. Then change it to a hipped roof and add a study.`,
        },
        expect: { vi: 'Hai link: bản đầu và bản đã sửa. Tab Bản thiết kế có nút chép cho AI để sửa tiếp.', en: 'Two links: the first version and the changed one. The plan tab has a button to copy the plan for the AI.' },
      },
    ],
  },
  {
    slug: 'toyshop',
    origin: TOYSHOP,
    source: 'https://github.com/phanhoangpes024-boop/link-action-protocol/tree/main/toyshop',
    preview: { desktop: '/images/demo/toyshop-desktop.webp', mobile: '/images/demo/toyshop-mobile.webp' },
    marks: [0.1, 0.3, 0.52, 0.8],
    name: { vi: 'Toyshop, AI chuẩn bị đơn đồ chơi', en: 'Toyshop: AI prepares a toy order' },
    tagline: {
      vi: 'Chọn đồ chơi giáo dục, điều khiển từ xa, STEM và xếp hình. AI điền sẵn đơn qua link LAP; bạn kiểm tra, chọn COD hoặc QR giả lập, xác nhận và nhận mã tra cứu.',
      en: 'Educational toys, remote-control cars, STEM and building sets. AI prepares an LAP link; you review, choose demo COD or simulated QR, confirm and receive an order code.',
    },
    lead: {
      vi: 'Một cửa hàng đồ chơi có đủ luồng mua sắm và máy chủ lưu đơn. AI đọc danh mục ở URL cố định, tạo link đặt hàng và chỉ đặt tên, số điện thoại, địa chỉ sau dấu #. Khi bạn mở, trang điền sẵn rồi xóa thông tin khỏi thanh địa chỉ. COD có CAPTCHA toán mô phỏng; QR có nút giả lập thanh toán. Chỉ khi bạn xác nhận thì máy chủ mới ghi đơn và cấp mã để tra cứu ngay trên trang chủ. Toàn bộ thanh toán và giao hàng là demo.',
      en: 'A toy storefront with a complete order journey and persistent server storage. AI reads fixed catalog URLs, prepares a checkout link and places name, phone and address only after #. Opening it prefills the form and removes the fragment. COD has a demo arithmetic CAPTCHA; QR has a simulated-payment button. Only your confirmation records the order and returns a code for the homepage lookup. All payment and shipping are demonstrations.',
    },
    steps: [
      { vi: 'Nói món đồ chơi bạn muốn với AI', en: 'Tell the AI which toy you want' },
      { vi: 'AI viết link, bạn mở và kiểm tra', en: 'AI writes a link; open and review it' },
      { vi: 'Chọn COD hoặc QR và xác nhận demo', en: 'Choose COD or QR and confirm the demo' },
      { vi: 'Nhận mã đơn và tra cứu trên trang chủ', en: 'Receive an order code and look it up' },
    ],
    phone: {
      brand: 'Toyshop Demo',
      ask: { vi: 'Mua cho bé một robot STEM, chọn COD', en: 'Get a STEM robot for my child, with COD' },
      reply: { vi: 'Một robot STEM Explorer. Mở link để điền thông tin, kiểm tra và gửi đơn demo:', en: 'One STEM Explorer robot. Open the link to enter your details, review and submit a demo order:' },
      link: 'toyshop.linkactionprotocol.com/checkout?item=robot&qty=1&payment=cod',
      title: { vi: 'Robot lắp ráp STEM Explorer', en: 'STEM Explorer robot kit' },
      total: { vi: '629.000đ · Không thu tiền thật', en: '629,000 VND · No real payment' },
      button: { vi: 'Gửi đơn hàng demo', en: 'Submit demo order' },
      done: { vi: 'Đơn hàng đã được ghi nhận', en: 'Your order has been recorded' },
      receipt: { vi: 'Có mã đơn để kiểm tra trên trang chủ', en: 'An order code for the homepage lookup' },
      images: ['/images/demo/toyshop-photo.webp'],
    },
    prompts: [
      {
        title: { vi: 'Chọn đồ chơi theo ngân sách', en: 'Find a toy within budget' },
        prompt: {
          vi: `Đọc ${TOYSHOP}/llms.txt rồi chọn giúp mình một món đồ chơi cho bé từ 6 tuổi, tổng tiền gồm phí vận chuyển không quá 700.000đ. Cho mình link đặt hàng COD để tự kiểm tra và xác nhận.`,
          en: `Read ${TOYSHOP}/llms.txt and choose a toy for a child aged 6+, with a total including shipping no higher than 700,000 VND. Give me a COD checkout link to review and confirm myself.`,
        },
        expect: { vi: 'AI đọc giá và mã ở các URL cố định rồi viết link /checkout. Mở link không tạo đơn; bạn kiểm tra và hoàn thành CAPTCHA demo trước khi gửi.', en: 'AI reads codes and prices from fixed URLs and writes a /checkout link. Opening it creates no order; review and complete the demo CAPTCHA before submitting.' },
      },
      {
        title: { vi: 'Thử đơn bằng QR giả lập', en: 'Try simulated QR checkout' },
        prompt: {
          vi: `Đọc ${TOYSHOP}/llms.txt rồi chuẩn bị cho mình một bộ xếp hình nam châm, số lượng 2, chọn QR giả lập. Cho mình link để kiểm tra và bấm nút mô phỏng đã thanh toán.`,
          en: `Read ${TOYSHOP}/llms.txt and prepare two magnetic building sets with simulated QR payment. Give me the link to review and press the simulated-payment confirmation button.`,
        },
        expect: { vi: 'Link dùng item=magnet, qty=2, payment=qr. Bấm giả lập mới POST đơn lên máy chủ; trang xác nhận có mã để tra cứu.', en: 'The link uses item=magnet, qty=2, payment=qr. Only the simulation button POSTs the order; the receipt contains a lookup code.' },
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
