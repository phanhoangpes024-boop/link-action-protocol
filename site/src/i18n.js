// Interface language. Code, comments and machine-facing outputs (lap.json, llms.txt, JSON APIs) stay English;
// only text shown to people is localized. Vietnamese for visitors in Vietnam, English everywhere else.

export const LANGS = ['vi', 'en'];
export const LANG_COOKIE = 'lang';

const pick = (v) => (LANGS.includes(v) ? v : null);

/**
 * Choose the interface language for a request, most explicit signal first:
 * 1. ?lang=vi|en (the language switcher), 2. the lang cookie (a previous choice),
 * 3. a country header from the CDN or reverse proxy (for example CF-IPCountry), VN -> vi,
 * 4. Accept-Language: Vietnamese first in the list -> vi, 5. English.
 */
export function detectLang({ query, cookie, country, acceptLanguage }) {
  const explicit = pick(query) ?? pick(/(?:^|;\s*)lang=([a-z]{2})/.exec(cookie ?? '')?.[1]);
  if (explicit) return explicit;
  if (country) return country.trim().toUpperCase() === 'VN' ? 'vi' : 'en';
  // Vietnamese anywhere in the browser's list wins: many people in Vietnam run an English browser with Vietnamese
  // second, and visitors from elsewhere rarely list Vietnamese at all.
  const listed = String(acceptLanguage ?? '').toLowerCase().split(',').map((x) => x.trim().split(';'));
  return listed.some(([tag, q]) => tag.startsWith('vi') && !/^q=0(\.0*)?$/.test((q ?? '').trim())) ? 'vi' : 'en';
}

export const LOCALE = { vi: 'vi-VN', en: 'en-GB' };
export const TIMEZONE = { vi: 'Asia/Ho_Chi_Minh', en: 'UTC' };

// Human-facing strings. Keys are English identifiers; values are per language.
const STRINGS = {
  'nav.directory': { vi: 'Danh bạ', en: 'Directory' },
  'nav.protocol': { vi: 'Giao thức', en: 'Protocol' },
  'nav.showcase': { vi: 'Ứng dụng mẫu', en: 'Showcase' },
  'nav.submit': { vi: 'Nộp website', en: 'Submit a website' },
  'nav.blog': { vi: 'Blog', en: 'Blog' },
  'nav.mcp': { vi: 'MCP', en: 'MCP' },
  'foot.about': { vi: 'Giới thiệu', en: 'About' },
  'blog.feed': { vi: 'Blog LAP (RSS)', en: 'LAP blog (RSS)' },
  'nav.main': { vi: 'Điều hướng chính', en: 'Main navigation' },
  'nav.home': { vi: 'Trang chủ', en: 'home' },
  'nav.language': { vi: 'Ngôn ngữ', en: 'Language' },
  'foot.spec': { vi: 'Đặc tả', en: 'Specification' },
  'foot.ai': { vi: 'Dành cho AI', en: 'For AI' },
  'foot.data': { vi: 'Dữ liệu mở', en: 'Open data' },
  'head.llms': { vi: 'Hướng dẫn cho trợ lý AI', en: 'Guide for AI assistants' },

  'kind.read': { vi: 'Tra cứu', en: 'Lookup' },
  'kind.render': { vi: 'Công cụ', en: 'Tool' },
  'kind.propose': { vi: 'Đề xuất, người dùng xác nhận', en: 'Proposal, user confirms' },
  'kind.execute': { vi: 'Tự chạy theo quyền đã cấp', en: 'Runs under a grant' },

  'cat.tools': { vi: 'Công cụ', en: 'Tools' },
  'cat.lookup': { vi: 'Tra cứu', en: 'Lookup' },
  'cat.bookings': { vi: 'Đặt lịch & yêu cầu', en: 'Bookings & requests' },
  'cat.publishing': { vi: 'Đăng tải & liên lạc', en: 'Publishing & messaging' },
  'cat.devices': { vi: 'Điều khiển thiết bị', en: 'Device control' },
  'cat.other': { vi: 'Khác', en: 'Other' },

  'action.booking.create': { vi: 'Đặt lịch', en: 'Book' },
  'action.availability.read': { vi: 'Xem lịch trống', en: 'Check availability' },
  'action.post.publish': { vi: 'Đăng bài', en: 'Publish' },
  'action.post.draft': { vi: 'Lưu bản nháp', en: 'Save draft' },

  'status.checking': { vi: 'Đang kiểm tra', en: 'Checking' },
  'status.pending': { vi: 'Chờ duyệt', en: 'Pending review' },
  'status.approved': { vi: 'Đã duyệt', en: 'Approved' },
  'status.rejected': { vi: 'Từ chối', en: 'Rejected' },
  'status.hidden': { vi: 'Tạm ẩn (kiểm tra lại không đạt)', en: 'Hidden (recheck failed)' },

  'home.title': { vi: 'Danh bạ website', en: 'Website directory' },
  'home.h1': { vi: 'Danh bạ <em>website</em>', en: 'Website <em>directory</em>' },
  'home.addLap': { vi: 'Cách thêm LAP vào website', en: 'How to add LAP to a website' },
  'home.globe': { vi: 'Địa cầu LAP', en: 'LAP globe' },
  'home.search': { vi: 'Tìm website hoặc hành động', en: 'Search websites or actions' },
  'home.searchButton': { vi: 'Tìm kiếm', en: 'Search' },
  'home.filters': { vi: 'Lọc theo danh mục', en: 'Filter by category' },
  'home.all': { vi: 'Tất cả', en: 'All' },
  'home.results': { vi: '{n} kết quả', en: '{n} results' },
  'home.result': { vi: '{n} kết quả', en: '{n} result' },
  'home.total': { vi: '{n} website trong danh bạ', en: '{n} websites in the directory' },
  'home.totalOne': { vi: '{n} website trong danh bạ', en: '{n} website in the directory' },
  'home.clear': { vi: 'Xóa bộ lọc', en: 'Clear filters' },
  'home.noMatch': { vi: 'Chưa tìm thấy website phù hợp', en: 'No matching websites yet' },
  'home.empty': { vi: 'Danh bạ đang chờ website đầu tiên', en: 'The directory is waiting for its first website' },
  'home.noMatchHint': { vi: 'Thử từ khóa khác hoặc <a href="/directory">xem tất cả website</a>.', en: 'Try other keywords or <a href="/directory">see all websites</a>.' },
  'home.emptyHint': { vi: '<a href="/submit">Nộp website của bạn</a> để được kiểm tra.', en: '<a href="/submit">Submit your website</a> to have it checked.' },
  'home.profile': { vi: 'Hồ sơ LAP', en: 'LAP profile' },
  'home.profileOf': { vi: 'Hồ sơ LAP của {name}', en: 'LAP profile of {name}' },
  'card.sample': { vi: 'Link mẫu, mở ra chỉ xem trước', en: 'Sample link, opening it only shows a preview' },

  'site.status': { vi: 'Trạng thái', en: 'Status' },
  'site.reason': { vi: 'Lý do', en: 'Reason' },
  'site.notListed': { vi: 'Website chưa hiện trong danh bạ.', en: 'This website is not listed yet.' },
  'site.actions': { vi: 'Hành động AI dùng được', en: 'Actions AI can use' },
  'site.colAction': { vi: 'Hành động', en: 'Action' },
  'site.colKind': { vi: 'Loại', en: 'Kind' },
  'site.colRisk': { vi: 'Rủi ro', en: 'Risk' },
  'site.colSample': { vi: 'Link mẫu', en: 'Sample link' },
  'site.noActions': { vi: 'Chưa đọc được hành động nào.', en: 'No actions could be read yet.' },
  'site.checks': { vi: 'Kết quả kiểm tra tự động', en: 'Automated check results' },
  'site.checkedAt': { vi: 'Kiểm tra lúc {time}.', en: 'Checked on {time}.' },
  'site.notChecked': { vi: 'Chưa kiểm tra.', en: 'Not checked yet.' },
  'site.hasLlms': { vi: 'Có /llms.txt.', en: 'Has /llms.txt.' },
  'site.noLlms': { vi: 'Chưa có /llms.txt.', en: 'No /llms.txt yet.' },
  'site.failing': { vi: 'Chưa đạt:', en: 'Not passing:' },
  'site.passing': { vi: 'Đạt các kiểm tra tự động.', en: 'Passes the automated checks.' },
  'site.improve': { vi: 'Nên cải thiện:', en: 'Suggested improvements:' },
  'site.recheck': { vi: 'Kiểm tra lại', en: 'Check again' },
  'site.report': { vi: 'Báo cáo website này', en: 'Report this website' },
  'site.reportCount': { vi: '{n} báo cáo', en: '{n} reports' },
  'site.reportReason': { vi: 'Lý do (lừa đảo, giả mạo, nội dung xấu...)', en: 'Reason (scam, impersonation, harmful content...)' },
  'site.reportSend': { vi: 'Gửi báo cáo', en: 'Send report' },
  'site.showcase': { vi: 'Ứng dụng mẫu', en: 'Showcase' },
  'site.crumb': { vi: 'Danh bạ', en: 'Directory' },

  'submit.title': { vi: 'Nộp website', en: 'Submit a website' },
  'submit.eyebrow': { vi: 'Nộp website', en: 'Submit' },
  'submit.h1': { vi: 'Đưa website của bạn vào danh bạ', en: 'Add your website to the directory' },
  'submit.lead': {
    vi: 'Miễn phí. Website được kiểm tra theo LAP ngay sau khi nộp, rồi người duyệt xem lại. Website cần có <code>/.well-known/lap.json</code>. Chưa có? Đưa file <a href="/AGENTS.md">AGENTS.md</a> cho trợ lý lập trình AI của bạn.',
    en: 'Free. Your website is checked against LAP right after you submit, then a reviewer takes a look. It needs a <code>/.well-known/lap.json</code>. Not there yet? Give <a href="/AGENTS.md">AGENTS.md</a> to your AI coding assistant.',
  },
  'submit.url': { vi: 'Địa chỉ website (https)', en: 'Website address (https)' },
  'submit.urlPlaceholder': { vi: 'https://website-cua-ban.vn', en: 'https://your-site.example' },
  'submit.name': { vi: 'Tên website', en: 'Website name' },
  'submit.desc': { vi: 'Mô tả ngắn', en: 'Short description' },
  'submit.descHint': { vi: '(tối đa 280 ký tự)', en: '(up to 280 characters)' },
  'submit.category': { vi: 'Danh mục', en: 'Category' },
  'submit.contact': { vi: 'Liên hệ', en: 'Contact' },
  'submit.contactHint': { vi: '(không bắt buộc, không hiển thị công khai)', en: '(optional, never shown publicly)' },
  'submit.contactPlaceholder': { vi: 'email hoặc số điện thoại', en: 'email or phone' },
  'submit.robot': { vi: 'Tôi không phải robot', en: 'I am not a robot' },
  'submit.robotHint': { vi: 'Kiểm tra nhẹ trên máy bạn, không theo dõi.', en: 'A light check on your device, no tracking.' },
  'submit.button': { vi: 'Nộp và kiểm tra', en: 'Submit and check' },
  'submit.checksTitle': { vi: 'Máy kiểm tra những gì', en: 'What the checker looks at' },
  'submit.check1': { vi: '<code>/.well-known/lap.json</code> tồn tại và đúng <a href="/spec/lap.schema.json">schema LAP 1.0</a>', en: '<code>/.well-known/lap.json</code> exists and matches the <a href="/spec/lap.schema.json">LAP 1.0 schema</a>' },
  'submit.check2': { vi: 'Mọi link mẫu thuộc đúng tên miền của bạn và mở được (chỉ đọc, không gây hành động)', en: 'Every sample link belongs to your domain and opens (read-only, no action is triggered)' },
  'submit.check3': { vi: 'Không có tham số nhạy cảm (mật khẩu, OTP, số thẻ, giấy tờ) và không có thông tin cá nhân trong query', en: 'No sensitive parameters (passwords, OTP codes, card numbers, ID numbers) and no personal data in the query' },
  'submit.check4': { vi: 'Có <code>/llms.txt</code> cho trợ lý AI phổ thông (khuyến khích)', en: 'A <code>/llms.txt</code> for general AI assistants (recommended)' },

  'showcase.title': { vi: 'Ứng dụng mẫu', en: 'Showcase' },
  'showcase.h1': { vi: 'LAP chạy thật trông thế nào.', en: 'What LAP looks like in practice.' },
  'showcase.lead': {
    vi: 'Các dự án dựng trên Link Action Protocol: mở link mẫu, hoặc đưa địa chỉ website cho trợ lý AI của bạn và nhờ nó làm việc ở đó.',
    en: 'Projects built on the Link Action Protocol: open a sample link, or give the address to your AI assistant and ask it to get something done there.',
  },
  'showcase.soon': { vi: 'Sắp có.', en: 'Coming soon.' },
  'showcase.demos': { vi: 'Ứng dụng demo', en: 'Demo apps' },
  'showcase.listed': { vi: 'Web cộng đồng nổi bật', en: 'Featured community websites' },
  'showcase.openDemo': { vi: 'Xem cách dùng và thử ngay', en: 'See how it works and try it' },

  'demo.label': { vi: 'Ứng dụng demo', en: 'Demo app' },
  'demo.open': { vi: 'Mở ứng dụng', en: 'Open the app' },
  'demo.directory': { vi: 'Hồ sơ trong danh bạ', en: 'Directory profile' },
  'demo.howTitle': { vi: 'Chạy thế nào', en: 'How it works' },
  'demo.you': { vi: 'Bạn', en: 'You' },
  'demo.ai': { vi: 'Trợ lý AI', en: 'AI assistant' },
  'demo.tryTitle': { vi: 'Thử ngay với trợ lý AI của bạn', en: 'Try it with your AI assistant' },
  'demo.tryLead': {
    vi: 'Chép một câu dưới đây dán vào trợ lý AI bất kỳ, hoặc bấm để mở sẵn trong ChatGPT hay Claude. Nên mở cuộc trò chuyện mới để AI đọc bản mới nhất của ứng dụng.',
    en: 'Copy a prompt into any AI assistant, or open it ready-made in ChatGPT or Claude. Start a new conversation so the AI reads the latest version of the app.',
  },
  'demo.copy': { vi: 'Chép câu này', en: 'Copy prompt' },
  'demo.copied': { vi: 'Đã sao chép', en: 'Copied' },
  'demo.copyHint': { vi: 'Đã chọn sẵn câu, bấm Ctrl+C để chép', en: 'Text selected, press Ctrl+C to copy' },
  'demo.prev': { vi: 'Bước trước', en: 'Previous step' },
  'demo.next': { vi: 'Bước sau', en: 'Next step' },
  'demo.play': { vi: 'Phát', en: 'Play' },
  'demo.pause': { vi: 'Dừng', en: 'Pause' },
  'demo.stepsHint': { vi: 'Bấm vào một bước để xem lại đúng đoạn đó.', en: 'Click a step to replay that moment.' },
  'demo.openIn': { vi: 'Mở trong {name}', en: 'Open in {name}' },
  'demo.expect': { vi: 'AI sẽ trả về', en: 'What you get' },
  'demo.notesTitle': { vi: 'Điều đáng chú ý', en: 'Worth noticing' },
  'demo.note1': { vi: 'AI nào cũng dùng được, kể cả bản miễn phí không có công cụ gì: nó chỉ cần viết ra một đường link.', en: 'Any AI works, even a free one with no tools: it only has to write a link.' },
  'demo.note2': { vi: 'Mở link không làm gì cả. Chỉ khi bạn bấm xác nhận trên chính trang của ứng dụng thì việc mới được thực hiện.', en: 'Opening a link does nothing by itself. Something happens only when you confirm on the app\'s own page.' },
  'demo.note3': { vi: 'Tên và số điện thoại nằm sau dấu #, trình duyệt không gửi phần đó lên máy chủ. Ứng dụng luôn tự kiểm tra lại giá, tồn kho hay giờ trống.', en: 'Your name and phone go after #, which browsers never send to servers. The app always rechecks prices, stock or open times itself.' },
  'demo.devTitle': { vi: 'Cho người làm web', en: 'For website builders' },
  'demo.devText': {
    vi: 'Ứng dụng này là mã nguồn mở, tải về đổi dữ liệu là thành của bạn. Muốn gắn LAP cho web có sẵn, đưa file hướng dẫn cho trợ lý lập trình (Claude Code, Cursor, Codex) và nhờ nó làm.',
    en: 'This app is open source: download it, replace the data and it is yours. To add LAP to an existing website, give the guide to your coding assistant (Claude Code, Cursor, Codex) and ask it to do it.',
  },
  'demo.source': { vi: 'Mã nguồn', en: 'Source code' },
  'demo.agents': { vi: 'Hướng dẫn gắn LAP (AGENTS.md)', en: 'Guide to add LAP (AGENTS.md)' },

  'admin.title': { vi: 'Quản trị', en: 'Admin' },
  'admin.signIn': { vi: 'Đăng nhập quản trị', en: 'Admin sign-in' },
  'admin.password': { vi: 'Mật khẩu', en: 'Password' },
  'admin.enter': { vi: 'Vào', en: 'Sign in' },
  'admin.review': { vi: 'Duyệt website', en: 'Review websites' },
  'admin.signOut': { vi: 'Đăng xuất', en: 'Sign out' },

  'notFound.title': { vi: 'Không có trang này', en: 'Page not found' },
  'notFound.back': { vi: 'Về trang chủ', en: 'Back to the home page' },

  'api.bad_body': { vi: 'Dữ liệu không hợp lệ.', en: 'Invalid request body.' },
  'api.captcha_required': { vi: 'Bấm "Tôi không phải robot" trước khi nộp.', en: 'Click "I am not a robot" before submitting.' },
  'api.rate_limited_submit': { vi: 'Bạn nộp quá nhiều, thử lại sau một giờ.', en: 'Too many submissions, try again in an hour.' },
  'api.bad_url': { vi: 'Địa chỉ website phải bắt đầu bằng https://', en: 'The website address must start with https://' },
  'api.bad_name': { vi: 'Tên website từ 2 đến 80 ký tự.', en: 'The name must be 2 to 80 characters.' },
  'api.bad_description': { vi: 'Mô tả từ 10 đến 280 ký tự.', en: 'The description must be 10 to 280 characters.' },
  'api.exists': { vi: 'Website này đã có trong danh bạ.', en: 'This website is already in the directory.' },
  'api.rate_limited_recheck': { vi: 'Mỗi website chỉ kiểm tra lại được 10 phút một lần.', en: 'Each website can be rechecked once every 10 minutes.' },
  'api.rechecking': { vi: 'Đang kiểm tra lại, tải lại trang sau ít giây.', en: 'Rechecking, reload the page in a few seconds.' },
  'api.bad_reason': { vi: 'Ghi rõ lý do.', en: 'Please describe the reason.' },
  'api.rate_limited_report': { vi: 'Bạn gửi quá nhiều báo cáo.', en: 'Too many reports.' },
  'api.reported': { vi: 'Đã nhận báo cáo, cảm ơn bạn.', en: 'Report received, thank you.' },
  'api.not_passing': { vi: 'Website chưa đạt kiểm tra tự động.', en: 'The website has not passed the automated check.' },
  'api.server_error': { vi: 'Có lỗi, thử lại sau.', en: 'Something went wrong, try again later.' },
};

/** Friendly name of an action id in the given language, or the id itself. */
export function actionName(lang, id) {
  return STRINGS[`action.${id}`]?.[lang] ?? id;
}

/** Translate a key, filling {placeholders} from params. Falls back to English, then to the key. */
export function t(lang, key, params = {}) {
  const entry = STRINGS[key];
  const text = entry?.[lang] ?? entry?.en ?? key;
  return text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''));
}
