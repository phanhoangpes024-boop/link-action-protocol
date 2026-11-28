// "Where LAP comes from": the history behind the protocol, as a chapter of the protocol docs.
// Quotes are verbatim, short, attributed and linked to their source. Photos are freely licensed files
// from Wikimedia Commons, stored in site/public/images/origins/ and credited below; a figure is only
// rendered when its file is present, so the page never shows a broken image.
import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_DIR } from './config.js';
import { e } from './render.js';

const SRC = {
  semweb: { href: 'https://lassila.org/publications/2001/SciAm.html', text: 'T. Berners-Lee, J. Hendler, O. Lassila, "The Semantic Web", Scientific American 284(5), May 2001' },
  bush: { href: 'https://www.theatlantic.com/magazine/archive/1945/07/as-we-may-think/303881/', text: 'V. Bush, "As We May Think", The Atlantic, July 1945' },
  licklider: { href: 'https://groups.csail.mit.edu/medg/people/psz/Licklider.html', text: 'J. C. R. Licklider, "Man-Computer Symbiosis", IRE Transactions on Human Factors in Electronics, March 1960' },
  worldGame: { href: 'https://www.bfi.org/wp-content/uploads/2014/02/world_game_series_document1.pdf', text: 'R. Buckminster Fuller, "The World Game: Integrative Resource Utilization Planning Tool", World Game Series: Document One, Southern Illinois University, 1971' },
  saltzer: { href: 'https://www.cs.virginia.edu/~evans/cs551/saltzer/', text: 'J. H. Saltzer, M. D. Schroeder, "The Protection of Information in Computer Systems", 1975' },
  postel: { href: 'https://www.rfc-editor.org/rfc/rfc761', text: 'J. Postel, RFC 761, "DoD Standard Transmission Control Protocol", January 1980' },
  rfc9413: { href: 'https://www.rfc-editor.org/rfc/rfc9413', text: 'M. Thomson, D. Schinazi, RFC 9413, "Maintaining Robust Protocols", June 2023' },
  sagas: { href: 'https://dl.acm.org/doi/10.1145/38713.38742', text: 'H. Garcia-Molina, K. Salem, "Sagas", ACM SIGMOD, 1987' },
  hardy: { href: 'https://dl.acm.org/doi/10.1145/54289.871709', text: 'N. Hardy, "The Confused Deputy (or why capabilities might have been invented)", ACM SIGOPS Operating Systems Review, 1988' },
  debate: { href: 'https://dl.acm.org/doi/10.1145/267505.267514', text: 'B. Shneiderman, P. Maes, "Direct manipulation vs. interface agents", ACM interactions, 1997' },
  horvitz: { href: 'https://erichorvitz.com/chi99horvitz.pdf', text: 'E. Horvitz, "Principles of Mixed-Initiative User Interfaces", ACM CHI, 1999' },
  http: { href: 'https://www.rfc-editor.org/rfc/rfc2616#section-9.1.1', text: 'R. Fielding et al., RFC 2616, "Hypertext Transfer Protocol: HTTP/1.1", section 9.1.1, June 1999' },
  fielding: { href: 'https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm', text: 'R. T. Fielding, "Architectural Styles and the Design of Network-based Software Architectures", doctoral dissertation, chapter 5, 2000' },
  uddi: { href: 'https://en.wikipedia.org/wiki/Web_Services_Discovery', text: 'Web Services Discovery and the public UDDI registry (Wikipedia)' },
  leastPower: { href: 'https://www.w3.org/2001/tag/doc/leastPower.html', text: 'T. Berners-Lee, N. Mendelsohn, "The Rule of Least Power", W3C TAG Finding, February 2006' },
  intents: { href: 'https://en.wikipedia.org/wiki/Web_Intents', text: 'Web Intents (Wikipedia)' },
  macaroons: { href: 'https://research.google/pubs/macaroons-cookies-with-contextual-caveats-for-decentralized-authorization-in-the-cloud/', text: 'A. Birgisson, J. G. Politz, Ú. Erlingsson, A. Taly, M. Vrable, M. Lentczner, "Macaroons", NDSS, 2014' },
  mcp: { href: 'https://modelcontextprotocol.io/', text: 'Model Context Protocol, documentation' },
};

// Freely licensed images (Wikimedia Commons). file: name under /images/origins/.
const IMAGES = {
  bernersLee: { file: 'berners-lee.jpg', credit: 'Paul Clarke, CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Sir_Tim_Berners-Lee_(cropped).jpg' },
  bush: { file: 'bush.jpg', credit: 'Harris & Ewing, 1938, public domain', page: 'https://commons.wikimedia.org/wiki/File:Vannevar_Bush,_1938,_Harris_%26_Ewing_(cropped).jpg' },
  licklider: { file: 'licklider.jpg', credit: 'Unknown author, public domain', page: 'https://commons.wikimedia.org/wiki/File:Portrait_of_J._C._R._Licklider.jpg' },
  fuller: { file: 'fuller.jpg', credit: 'Spartan Daily, 1972, public domain', page: 'https://commons.wikimedia.org/wiki/File:R._Buckminster_Fuller_1972.jpg' },
  dymaxion: { file: 'dymaxion-map.png', credit: 'DecafPotato, CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Dymaxion_Map_of_the_World.png' },
  postel: { file: 'postel.jpg', credit: 'Carl Malamud, CC BY 2.0', page: 'https://commons.wikimedia.org/wiki/File:Jon_Postel_sitting_in_office_(cropped).jpg' },
  shneiderman: { file: 'shneiderman.jpg', credit: 'Robert Kosara, CC0', page: 'https://commons.wikimedia.org/wiki/File:Ben_Shneiderman_at_UNCC_(3x4_cropped).jpg' },
  maes: { file: 'maes.jpg', credit: 'Andrew Lih, CC0', page: 'https://commons.wikimedia.org/wiki/File:Dubai_Future_Forum_2024_-_Pattie_Maes.jpg' },
  fielding: { file: 'fielding.jpg', credit: 'Phil Whitehouse, CC BY 2.0', page: 'https://commons.wikimedia.org/wiki/File:Roy_Fielding_(cropped).jpg' },
  nextServer: { file: 'first-web-server.jpg', credit: 'Coolcaesar, CC BY-SA 3.0', page: 'https://commons.wikimedia.org/wiki/File:First_Web_Server.jpg' },
};
const hasImage = (key) => fs.existsSync(path.join(PUBLIC_DIR, 'images', 'origins', IMAGES[key].file));

const cite = (key) => `<a class="doc-cite" href="${SRC[key].href}" rel="noopener">${e(SRC[key].text)} ↗</a>`;
const fig = (key, caption, wide = false) => hasImage(key)
  ? `<figure class="doc-figure${wide ? ' wide' : ''}"><img src="/images/origins/${IMAGES[key].file}" alt="${e(caption)}" loading="lazy"><figcaption>${e(caption)} <small><a href="${IMAGES[key].page}" rel="noopener">${e(IMAGES[key].credit)}</a></small></figcaption></figure>`
  : '';
/** A verbatim quote in its original English; Vietnamese pages add a translation under it. */
const quote = (lang, text, who, src, vi) => `<blockquote class="doc-quote"><p lang="en">“${e(text)}”</p>${lang === 'vi' && vi ? `<p class="doc-quote-tr">${e(vi)}</p>` : ''}<footer>${e(who)} · ${cite(src)}</footer></blockquote>`;
const era = (year, html, id = `y${year.slice(0, 4)}`) => `<div class="doc-era" id="${id}"><span class="doc-year">${year}</span><div>${html}</div></div>`;


// Milestones for the timeline strip, in chronological order; anchor points into the page.
const MILESTONES = [
  { year: '1945', who: 'Vannevar Bush', img: 'bush', anchor: 'y1945' },
  { year: '1960', who: 'J. C. R. Licklider', img: 'licklider', anchor: 'y1960' },
  { year: '1961', who: 'Buckminster Fuller', img: 'fuller', anchor: 'y1961' },
  { year: '1975', who: 'Saltzer · Schroeder', anchor: 'y1975' },
  { year: '1980', who: 'Jon Postel', img: 'postel', anchor: 'y1980' },
  { year: '1987', who: 'Sagas', anchor: 'y1987' },
  { year: '1988', who: 'Norm Hardy', anchor: 'y1988' },
  { year: '1997', who: 'Shneiderman · Maes', img: 'maes', anchor: 'y1997' },
  { year: '1999', who: 'HTTP/1.1', img: 'nextServer', anchor: 'y1999' },
  { year: '2000', who: 'Roy Fielding', img: 'fielding', anchor: 'y2000' },
  { year: '2001', who: 'Tim Berners-Lee', img: 'bernersLee', anchor: 'prologue' },
  { year: '2006', who: 'Rule of Least Power', anchor: 'y2006' },
  { year: '2010', who: 'Web Intents', anchor: 'y2010' },
  { year: '2014', who: 'Macaroons', anchor: 'y2014' },
  { year: '2024', who: 'MCP', anchor: 'vs-mcp' },
  { year: '2026', who: 'LAP', anchor: 'reasoning' },
];
const initials = (name) => name.split(/[\s·]+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');

function intro(lang, sections) {
  const words = sections.map((s) => s.html.replace(/<[^>]+>/g, ' ')).join(' ').split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));
  const items = MILESTONES.map((m) => {
    const face = m.img && hasImage(m.img)
      ? `<img src="/images/origins/${IMAGES[m.img].file}" alt="" loading="lazy">`
      : `<span aria-hidden="true">${e(initials(m.who) || m.who.slice(0, 2))}</span>`;
    return `<li><a href="#${m.anchor}" data-anchor="${m.anchor}"><span class="doc-face">${face}</span><b>${m.year}</b><small>${e(m.who)}</small></a></li>`;
  }).join('');
  return `<p class="doc-meta">${lang === 'vi' ? `Khoảng ${minutes} phút đọc · ${MILESTONES.length} mốc · 80 năm ý tưởng` : `About ${minutes} min read · ${MILESTONES.length} milestones · 80 years of ideas`}</p>
    <nav class="doc-timeline" aria-label="${lang === 'vi' ? 'Dòng thời gian' : 'Timeline'}"><ol>${items}</ol><div class="doc-progress" aria-hidden="true"><span></span></div></nav>`;
}

function sections(lang) {
  const v = lang === 'vi';
  const q = (...args) => quote(lang, ...args);
  return [
    { id: 'prologue', kicker: '2001', thesis: v ? 'Một giấc mơ rất cụ thể: trợ lý tự đặt lịch khám cho mẹ.' : 'A very concrete dream: an assistant that books Mom\'s appointments.', title: v ? 'Mở đầu: Pete và Lucy, 2001' : 'Prologue: Pete and Lucy, 2001', html: `
      ${fig('bernersLee', v ? 'Tim Berners-Lee, người phát minh ra World Wide Web' : 'Tim Berners-Lee, inventor of the World Wide Web')}
      <p>${v
        ? 'Tháng 5 năm 2001, Tim Berners-Lee cùng James Hendler và Ora Lassila đăng bài "The Semantic Web" trên Scientific American. Bài mở đầu bằng một cảnh đời thường: Lucy gọi cho anh trai Pete từ phòng khám, mẹ họ cần đi gặp bác sĩ chuyên khoa rồi trị liệu nhiều buổi. Lucy giao việc cho "trợ lý" trên máy cầm tay. Trợ lý lấy chỉ định điều trị từ trợ lý của bác sĩ, lọc những nơi gần nhà mẹ, nằm trong bảo hiểm, được đánh giá tốt, rồi khớp giờ trống của các nơi đó với lịch bận của hai anh em.'
        : 'In May 2001, Tim Berners-Lee, James Hendler and Ora Lassila published "The Semantic Web" in Scientific American. It opens with an everyday scene: Lucy calls her brother Pete from the doctor\'s office; their mother needs a specialist and a series of physical therapy sessions. Lucy hands the job to a software agent on her handheld. The agent fetches the prescribed treatment from the doctor\'s agent, filters providers near Mom\'s home that her insurance covers and that are well rated, then matches their free appointment times with Pete\'s and Lucy\'s busy schedules.'}</p>
      ${q('better enabling computers and people to work in cooperation', 'Berners-Lee, Hendler, Lassila', 'semweb', 'giúp máy tính và con người làm việc cùng nhau tốt hơn')}
      <p>${v
        ? 'Hai mươi lăm năm sau, người ta vẫn chưa nhờ được trợ lý làm đúng việc đó trên web thật. Trang này kể vì sao, và LAP đã mượn những ý tưởng nào từ những người đi trước để thử làm nốt.'
        : 'Twenty-five years later, people still cannot ask an assistant to do exactly that on the real web. This page tells why, and which ideas LAP borrowed from those who came before in order to finish the job.'}</p>` },

    { id: 'dream', kicker: '1945 · 1971', thesis: v ? 'Máy chuẩn bị, người quyết định; và nhiều người cùng nhìn một bản đồ.' : 'Machines prepare, people decide; and many people look at one map.', title: v ? 'Giấc mơ có từ trước cả web' : 'A dream older than the web', html: `
      ${era('1945', `${fig('bush', v ? 'Vannevar Bush năm 1938' : 'Vannevar Bush in 1938')}<p>${v
        ? 'Vannevar Bush viết "As We May Think", hình dung chiếc máy Memex giúp con người lưu và lần theo tri thức. Ý tưởng cốt lõi: máy là phần nối dài của trí nhớ con người, không thay con người quyết định.'
        : 'Vannevar Bush writes "As We May Think", imagining the Memex, a machine that helps people store and follow knowledge. The core idea: the machine extends human memory; it does not decide for people.'} ${cite('bush')}</p>`)}
      ${era('1960', `${fig('licklider', 'J. C. R. Licklider')}<p>${v
        ? 'J. C. R. Licklider, sau này là người cấp vốn cho mạng ARPANET, viết "Man-Computer Symbiosis". Ông chia vai rõ: máy làm phần chuẩn bị lặp đi lặp lại, con người đặt mục tiêu và đưa ra quyết định.'
        : 'J. C. R. Licklider, who later funded the ARPANET, writes "Man-Computer Symbiosis". He splits the roles: machines do the routine preparation, people set the goals and make the decisions.'}</p>
      ${q('human brains and computing machines will be coupled together very tightly', 'J. C. R. Licklider', 'licklider', 'bộ óc con người và máy tính sẽ gắn kết với nhau rất chặt chẽ')}`)}
      ${era('1961 · 1971', `${fig('fuller', 'R. Buckminster Fuller, 1972')}<p>${v
        ? 'Kiến trúc sư và nhà phát minh Buckminster Fuller đề xuất World Game: một trò chơi hợp tác trên bản đồ thế giới, nơi người chơi cùng nhìn thấy tài nguyên, nhu cầu và ràng buộc của cả hành tinh, rồi thử các phương án phân bổ. Năm 1969 ông trình bày ý tưởng trước Quốc hội Mỹ; năm 1971 nhóm của ông xuất bản bộ tài liệu hướng dẫn chơi tại Đại học Southern Illinois.'
        : 'Architect and inventor Buckminster Fuller proposes the World Game: a cooperative game on a world map where players see the planet\'s resources, needs and constraints together, then try ways to allocate them. In 1969 he presents it to the US Congress; in 1971 his team publishes the playing guide at Southern Illinois University.'}</p>
      ${q('To win the World Game everybody must be made physically successful', 'R. Buckminster Fuller, 1971', 'worldGame', 'muốn thắng World Game, mọi người đều phải được bảo đảm đời sống vật chất')}
      ${fig('dymaxion', v ? 'Bản đồ Dymaxion của Fuller, mặt bàn của World Game' : 'Fuller\'s Dymaxion map, the board of the World Game', true)}
      <p>${v
        ? 'Trò chơi đã có thật. Phần còn là viễn tưởng: một nước đi trên bản đồ không thể hỏi ngược thế giới thật rằng phương án này có làm được ngay bây giờ không. Khi mỗi nơi tự công bố mình làm được gì qua một manifest, và mỗi đề nghị là một link mở ra bản xem trước có thật, bản đồ của Fuller bắt đầu trả lời được câu hỏi đó.'
        : 'The game was real. What stayed fiction was a move on the map asking the real world whether the plan could be done right now. When every place publishes what it can do in a manifest, and every proposal is a link that opens a real preview, Fuller\'s map starts to answer that question.'}</p>`)}
      <p>${v
        ? 'LAP giữ cả hai ý: như Licklider, trợ lý soạn sẵn đường link còn con người quyết định; như Fuller, mỗi nơi tự nói mình làm được gì để nhiều bên cùng phối hợp trên một bản đồ chung.'
        : 'LAP keeps both ideas: as with Licklider, the assistant prepares the link and the person decides; as with Fuller, every place says what it can do, so many parties can plan together on one shared map.'}</p>` },

    { id: 'web-rules', kicker: '1980 · 2006', thesis: v ? 'Những luật chơi khiến web vừa an toàn vừa đơn giản.' : 'The rules that keep the web both safe and simple.', title: v ? 'Những quy tắc làm nên web' : 'The rules that made the web work', html: `
      ${era('1980', `${fig('postel', 'Jon Postel')}<p>${v
        ? 'Jon Postel, người biên tập các chuẩn Internet suốt nhiều thập kỷ, viết vào đặc tả TCP một nguyên tắc về sau mang tên ông.'
        : 'Jon Postel, editor of Internet standards for decades, writes into the TCP specification a principle that later bears his name.'}</p>
      ${q('be conservative in what you do, be liberal in what you accept from others', 'Jon Postel', 'postel', 'khắt khe với những gì mình làm, rộng rãi với những gì nhận từ người khác')}
      <p>${v
        ? 'Bốn mươi năm sau, RFC 9413 nhắc rằng rộng rãi quá đà sinh lỗ hổng. LAP lấy cả hai bài học: dễ dãi với cách AI viết link (mã hóa ký tự, dấu cộng, dấu phẩy), nhưng không nhân nhượng chút nào về quyền và dữ liệu cá nhân.'
        : 'Forty years later, RFC 9413 warns that too much tolerance breeds vulnerabilities. LAP takes both lessons: tolerant about how an AI writes a link (encoding, plus signs, commas), uncompromising about authority and personal data.'} ${cite('rfc9413')}</p>`)}
      ${era('1999', `${fig('nextServer', v ? 'Chiếc NeXT mà Tim Berners-Lee dùng làm máy chủ web đầu tiên ở CERN' : 'The NeXT computer Tim Berners-Lee used as the first web server at CERN', true)}<p>${v
        ? 'Đặc tả HTTP/1.1 ghi rõ: mở một địa chỉ bằng GET chỉ để lấy về, không được gây ra hành động. Nhờ vậy trình duyệt, máy tìm kiếm và bản xem trước link trong app chat mới dám tự mở mọi đường dẫn.'
        : 'The HTTP/1.1 specification states that fetching an address with GET is for retrieval only and must not cause an action. That is why browsers, search engines and chat link previews dare to open any link on their own.'}</p>
      ${q('SHOULD NOT have the significance of taking an action other than retrieval', 'RFC 2616, section 9.1.1', 'http', 'KHÔNG NÊN mang ý nghĩa thực hiện hành động nào khác ngoài việc lấy về')}
      <p>${v ? 'Đây chính là quy tắc INV-1 của LAP: mở một Intent Link không bao giờ gây hậu quả.' : 'This is LAP\'s INV-1: opening an Intent Link never causes an effect.'}</p>`)}
      ${era('2000', `${fig('fielding', 'Roy Fielding')}<p>${v
        ? 'Roy Fielding mô tả kiến trúc REST trong luận án tiến sĩ. Một ràng buộc quan trọng: máy chủ gửi kèm đường link cho biết bước tiếp theo làm được gì, máy khách cứ thế đi theo.'
        : 'Roy Fielding describes the REST architecture in his doctoral dissertation. One key constraint: the server sends links that say what can be done next, and the client follows them.'}</p>
      ${q('hypermedia as the engine of application state', 'Roy T. Fielding', 'fielding', 'siêu liên kết là động cơ dẫn dắt trạng thái của ứng dụng')}
      <p>${v
        ? 'Ý này ít khi thành hiện thực vì máy khách không đủ thông minh để tự chọn link. Trong LAP, các trường <code>suggestions</code> và <code>next</code> làm đúng việc đó, và giờ AI đủ khôn để đi theo.'
        : 'It rarely came true because clients were not smart enough to choose links themselves. In LAP, the <code>suggestions</code> and <code>next</code> fields do exactly this, and AI is now smart enough to follow them.'}</p>`)}
      ${era('2006', `<p>${v
        ? 'Tim Berners-Lee và Noah Mendelsohn viết nguyên tắc "Quyền năng tối thiểu" cho nhóm kiến trúc kỹ thuật của W3C: thứ càng đơn giản thì càng nhiều máy đọc được và càng dễ kiểm soát.'
        : 'Tim Berners-Lee and Noah Mendelsohn write "The Rule of Least Power" for the W3C Technical Architecture Group: the simpler the language, the more machines can read it and the easier it is to control.'}</p>
      ${q('Use the least powerful language suitable for expressing information, constraints or programs', 'Berners-Lee, Mendelsohn', 'leastPower', 'hãy dùng ngôn ngữ ít quyền năng nhất mà vẫn đủ để diễn đạt thông tin, ràng buộc hay chương trình')}
      <p>${v ? 'Vì thế, trong LAP một hành động là một đường link, không phải một đoạn code.' : 'That is why, in LAP, an action is a link, not a piece of code.'}</p>`)}` },

    { id: 'security', kicker: '1975 · 2014', thesis: v ? 'Ai cầm quyền thì phải biết mình đang làm cho ai.' : 'Whoever holds authority must know on whose behalf it acts.', title: v ? 'Những bài học về quyền' : 'Lessons about authority', html: `
      ${era('1975', `<p>${v
        ? 'Jerome Saltzer và Michael Schroeder tổng kết các nguyên tắc bảo vệ thông tin, trong đó nổi tiếng nhất là quyền tối thiểu.'
        : 'Jerome Saltzer and Michael Schroeder set out the principles of information protection, the best known being least privilege.'}</p>
      ${q('the least set of privileges necessary to complete the job', 'Saltzer, Schroeder', 'saltzer', 'tập quyền nhỏ nhất cần để hoàn thành công việc')}`)}
      ${era('1987', `<p>${v
        ? 'Hector Garcia-Molina và Kenneth Salem đề xuất "saga" cho những giao dịch kéo dài: chia nhỏ thành nhiều bước, bước nào cũng có bước bù trừ đi kèm.'
        : 'Hector Garcia-Molina and Kenneth Salem propose "sagas" for long-lived transactions: split the work into steps, each with a compensating step.'}</p>
      ${q('compensating transactions are run to amend a partial execution', 'Garcia-Molina, Salem', 'sagas', 'các giao dịch bù trừ được chạy để sửa lại phần đã làm dở')}
      <p>${v ? 'LAP 1.0 bản nháp 2 thêm trường <code>undo</code> và quy tắc cho chuỗi hành động dựa đúng trên ý này.' : 'LAP 1.0 draft 2 adds the <code>undo</code> field and the rules for chains of actions on exactly this idea.'}</p>`)}
      ${era('1988', `<p>${v
        ? 'Norm Hardy kể câu chuyện "người phó bị lừa" (Confused Deputy): một chương trình chạy bằng quyền mượn của người khác bị dụ ghi đè lên file quan trọng. Lỗi không nằm ở chương trình mà ở chỗ nó cầm quyền thay người khác và không phân biệt được mình đang làm cho ai. Đó chính là bản chất của tấn công prompt injection vào AI ngày nay.'
        : 'Norm Hardy tells the story of the Confused Deputy: a program running with authority borrowed from someone else is tricked into overwriting an important file. The fault is not in the program but in holding authority for others without knowing on whose behalf it acts. That is exactly the nature of prompt injection against today\'s AI.'} ${cite('hardy')}</p>
      <p>${v
        ? 'LAP trả lời bằng cách đơn giản nhất: AI không cầm quyền gì cả. Nó chỉ viết đề nghị; quyền nằm ở người dùng, hoặc ở thiết bị người dùng tự đăng ký.'
        : 'LAP answers in the simplest way: the AI holds no authority at all. It only writes proposals; authority stays with the person, or with a device the person registered.'}</p>`)}
      ${era('2014', `<p>${v
        ? 'Nhóm nghiên cứu ở Google công bố Macaroons: một loại "vé" mà người cầm có thể tự gắn thêm điều kiện để thu hẹp, rồi chuyển cho người khác, mà không cần hỏi máy chủ.'
        : 'Researchers at Google publish Macaroons: a kind of token whose holder can add conditions that narrow it, then pass it on, without asking the server.'}</p>
      ${q('Although macaroons are bearer credentials, like Web cookies, macaroons embed caveats', 'Birgisson et al.', 'macaroons', 'tuy macaroon là thứ ai cầm cũng dùng được như cookie, chúng mang theo các điều kiện giới hạn')}
      <p>${v ? 'Đây là nền cho "ủy quyền thu hẹp" (mục 6.4 mới của đặc tả): quyền chỉ có thể hẹp lại, không bao giờ rộng ra.' : 'This is the basis of delegated grants (new section 6.4 of the specification): authority can only narrow, never widen.'}</p>`)}` },

    { id: 'stalled', kicker: '1997 · 2012', thesis: v ? 'Kỹ thuật đúng, nhưng máy chưa hiểu được người.' : 'Sound engineering, but machines did not yet understand people.', title: v ? 'Những nỗ lực dừng giữa đường' : 'Attempts that stalled', html: `
      ${era('1997', `<div class="doc-pair">${fig('shneiderman', 'Ben Shneiderman')}${fig('maes', 'Pattie Maes')}</div><p>${v
        ? 'Ben Shneiderman và Pattie Maes tranh luận công khai: người dùng nên tự thao tác trực tiếp, hay nên giao việc cho trợ lý? Hai năm sau, Eric Horvitz đề xuất cách dung hòa: trợ lý tự làm khi chắc chắn và cái giá của sai lầm thấp, còn lại thì hỏi.'
        : 'Ben Shneiderman and Pattie Maes debate in public: should people manipulate things directly, or delegate to agents? Two years later, Eric Horvitz proposes a middle way: the assistant acts when it is confident and mistakes are cheap, and asks otherwise.'} ${cite('debate')}</p>
      ${q('an elegant coupling of automated services with direct manipulation', 'Eric Horvitz, 1999', 'horvitz', 'sự kết hợp tinh tế giữa dịch vụ tự động và thao tác trực tiếp')}
      <p>${v ? 'Bốn mức rủi ro R0 đến R3 của LAP là cách áp nguyên tắc đó vào web: giải toán thì không hỏi, đăng bài thì hỏi, mở cửa thì xác minh.' : 'LAP\'s four risk levels R0 to R3 apply that principle to the web: solving a sum asks nothing, publishing asks, unlocking a door verifies.'}</p>`)}
      ${era('2000 · 2006', `<p>${v
        ? 'IBM, Microsoft và SAP dựng danh bạ UDDI công cộng, mơ về một "trang vàng" mọi dịch vụ doanh nghiệp để máy tự tìm và tự gọi nhau. Đặc tả quá nặng, máy vẫn không hiểu dịch vụ nào hợp nhu cầu nào. Tháng 1 năm 2006 họ thông báo đóng các nút công cộng.'
        : 'IBM, Microsoft and SAP run a public UDDI registry, dreaming of a "yellow pages" of every business service that machines would find and call on their own. The specifications were too heavy and machines still could not tell which service fit which need. In January 2006 they announced the closing of the public nodes.'} ${cite('uddi')}</p>`, 'y2000-uddi')}
      ${era('2010 · 2012', `<p>${v
        ? 'Google và Mozilla thử Web Intents để chuyển hành động giữa các website, như "chia sẻ" hay "chỉnh ảnh". Chrome hỗ trợ từ phiên bản 18 đến 23, rồi gỡ bỏ cuối năm 2012. Thiếu một bên trung gian hiểu được ý người dùng.'
        : 'Google and Mozilla try Web Intents to hand actions between websites, such as "share" or "edit photo". Chrome supports it in versions 18 to 23, then removes it at the end of 2012. What was missing was a resolver that understood what the user meant.'} ${cite('intents')}</p>`)}
      <p>${v
        ? 'Điểm chung của các lần dừng giữa đường: kỹ thuật không tệ, nhưng máy chưa hiểu được con người, nên mọi thứ phải mô tả cứng nhắc và quá chi tiết.'
        : 'What these attempts share: the engineering was sound, but machines did not yet understand people, so everything had to be described rigidly and in too much detail.'}</p>` },

    { id: 'what-changed', kicker: '2020s', thesis: v ? 'AI đã hiểu người, nhưng cũng dễ bị dắt mũi.' : 'AI understands people now, and is easily led too.', title: v ? 'Điều gì đã thay đổi' : 'What changed', html: `
      <p>${v
        ? 'Mô hình ngôn ngữ lớn lấp đúng chỗ trống mà Semantic Web, UDDI và Web Intents đều thiếu: hiểu được câu người ta nói. Nhưng chúng mang theo một rủi ro mới: dễ bị nội dung đọc được dắt mũi, đúng kiểu "người phó bị lừa" của Hardy.'
        : 'Large language models fill exactly the gap that the Semantic Web, UDDI and Web Intents all had: understanding what people say. But they bring a new risk: they are easily led by what they read, Hardy\'s confused deputy all over again.'}</p>
      <p>${v
        ? 'Vậy phần còn thiếu không phải là thêm sức mạnh cho AI, mà là một cách đơn giản và an toàn để AI đề nghị hành động, còn quyết định vẫn thuộc về con người. LAP chỉ làm đúng phần đó.'
        : 'So the missing piece is not more power for AI, but a simple, safe way for AI to propose actions while the decision stays with people. LAP does only that.'}</p>` },

    { id: 'reasoning', kicker: 'LAP', thesis: v ? 'Mỗi câu hỏi thiết kế được trả lời bằng một ý tưởng đã được kiểm chứng.' : 'Each design question is answered with an idea that has been tested.', title: v ? 'Chúng tôi đã tư duy thế nào' : 'How we reasoned', html: `
      <p>${v
        ? 'Bài toán: một người nói với bất kỳ AI nào "làm việc X trên website Y", và việc đó phải xong, an toàn, kể cả khi AI chỉ biết viết chữ. Mỗi câu hỏi thiết kế dưới đây đều được trả lời bằng một ý tưởng đã được kiểm chứng.'
        : 'The problem: a person tells any AI "do X on website Y", and it must get done, safely, even when the AI can only write text. Each design question below is answered with an idea that has already been tested.'}</p>
      <ol class="doc-lineage">${(v ? [
        ['AI yếu nhất làm được gì?', 'Viết một chuỗi chữ. Vậy hành động phải là một URL.', 'Rule of Least Power, 2006'],
        ['Lỡ link bị mở nhầm thì sao?', 'Mở link không bao giờ gây hậu quả (INV-1).', 'HTTP, GET an toàn, 1999'],
        ['Có tin AI được không?', 'Không cần tin: AI không cầm quyền (INV-4).', 'Confused Deputy 1988; quyền tối thiểu 1975'],
        ['Khi nào phải hỏi người dùng?', 'Theo mức rủi ro R0 đến R3.', 'Horvitz 1999; tranh luận Shneiderman và Maes 1997'],
        ['Người và máy đọc cùng một thứ thế nào?', 'Cùng một URL trả về trang xem trước hoặc JSON; biên nhận có thể ký số.', 'REST 2000; hợp đồng Ricardian 1996'],
        ['Dữ liệu cá nhân đi đâu?', 'Chỉ nằm sau dấu #, không bao giờ tới máy chủ qua link (INV-2).', 'Cách trình duyệt xử lý fragment'],
        ['AI viết link sai một chút thì sao?', 'Website dễ dãi khi đọc, trả lời kèm gợi ý sửa (INV-5).', 'Postel 1980, có giới hạn theo RFC 9413'],
        ['Chuỗi nhiều bước hỏng giữa chừng?', 'Mỗi bước khai cách hoàn tác (undo).', 'Sagas 1987'],
        ['Muốn tự động mà vẫn an toàn?', 'Quyền cấp trước, có giới hạn, thu hồi được, chỉ thu hẹp khi chuyển tiếp.', 'Capabilities; Macaroons 2014'],
      ] : [
        ['What can the weakest AI do?', 'Write a string. So an action must be a URL.', 'Rule of Least Power, 2006'],
        ['What if a link is opened by mistake?', 'Opening a link never causes an effect (INV-1).', 'HTTP safe GET, 1999'],
        ['Can the AI be trusted?', 'It does not need to be: it holds no authority (INV-4).', 'Confused Deputy 1988; least privilege 1975'],
        ['When should the person be asked?', 'By risk level, R0 to R3.', 'Horvitz 1999; Shneiderman and Maes debate 1997'],
        ['How do people and machines read the same thing?', 'One URL returns a preview page or JSON; receipts can be signed.', 'REST 2000; Ricardian contracts 1996'],
        ['Where does personal data go?', 'Only after #, never to a server through the link (INV-2).', 'How browsers handle fragments'],
        ['What if the AI writes a slightly wrong link?', 'The website reads tolerantly and answers with suggested fixes (INV-5).', 'Postel 1980, bounded by RFC 9413'],
        ['What if a chain fails halfway?', 'Each step declares how to undo it.', 'Sagas 1987'],
        ['Automation without losing safety?', 'Pre-approved grants with limits, revocable, and only narrowing when passed on.', 'Capabilities; Macaroons 2014'],
      ]).map((r) => `<li><div class="doc-lineage-src"><span>${e(r[2])}</span></div><div class="doc-lineage-q">${e(r[0])}</div><div class="doc-lineage-lap"><span>${e(r[1])}</span></div></li>`).join('')}</ol>
      <p>${v
        ? 'Nói gọn: LAP gần như không phát minh gì mới. Nó chọn những ý tưởng cũ đã đúng, ghép lại quanh một thứ ai cũng có là đường link, đúng lúc AI đủ khả năng hiểu con người.'
        : 'In short: LAP invents almost nothing. It picks old ideas that proved right and assembles them around something everyone already has, the link, at the moment AI became able to understand people.'}</p>` },

    { id: 'vs-mcp', kicker: '2024 · 2026', thesis: v ? 'Hai giao thức, hai bài toán, bổ sung cho nhau.' : 'Two protocols, two problems, complementing each other.', title: v ? 'Kết luận: LAP và MCP' : 'Conclusion: LAP and MCP', html: `
      <p>${v
        ? 'Giao thức gần nhất với LAP hiện nay là Model Context Protocol (MCP), do Anthropic công bố cuối năm 2024. Hai giao thức giải hai bài toán khác nhau và bổ sung cho nhau.'
        : 'The protocol closest to LAP today is the Model Context Protocol (MCP), published by Anthropic in late 2024. The two solve different problems and complement each other.'} ${cite('mcp')}</p>
      <table class="doc-table"><thead><tr><th></th><th>MCP</th><th>LAP</th></tr></thead><tbody>
      ${(v ? [
        ['Ai kết nối với ai', 'Ứng dụng AI kết nối tới máy chủ MCP', 'Trợ lý trả về một link, người dùng hoặc thiết bị mở link trên website'],
        ['AI cần có gì', 'Khả năng gọi công cụ, được cài sẵn máy chủ MCP', 'Chỉ cần viết được chữ'],
        ['Hành động diễn ra ở đâu', 'Trong ứng dụng AI, qua công cụ', 'Trên chính website, nơi người dùng thấy rõ bên cung cấp'],
        ['Quyền nằm ở đâu', 'Ở máy chủ MCP và ứng dụng AI được cấp', 'Ở người dùng, hoặc thiết bị người dùng tự đăng ký'],
        ['Xác nhận', 'Tùy ứng dụng AI hiển thị', 'Bắt buộc theo mức rủi ro, ngay trên website'],
        ['Tìm thấy nhau thế nào', 'Người dùng hoặc nhà phát triển cấu hình', 'File /.well-known/lap.json công khai và danh bạ'],
        ['Mạnh nhất ở', 'Dữ liệu riêng, công cụ phức tạp, làm việc liên tục', 'Hành động công khai, có người xác nhận, với bất kỳ AI nào'],
      ] : [
        ['Who connects to whom', 'The AI application connects to an MCP server', 'The assistant returns a link; a person or device opens it on the website'],
        ['What the AI needs', 'Tool calling, with the MCP server installed', 'Only the ability to write text'],
        ['Where the action happens', 'Inside the AI application, through tools', 'On the website itself, where the person sees who the provider is'],
        ['Where authority lives', 'With the MCP server and the AI application it is given to', 'With the person, or a device the person registered'],
        ['Confirmation', 'Up to the AI application', 'Required by risk level, on the website'],
        ['Discovery', 'Configured by the user or developer', 'A public /.well-known/lap.json and directories'],
        ['Best at', 'Private data, rich tools, continuous work', 'Public actions with human confirmation, from any AI'],
      ]).map((r) => `<tr><th scope="row">${e(r[0])}</th><td>${e(r[1])}</td><td>${e(r[2])}</td></tr>`).join('')}
      </tbody></table>
      <p>${v
        ? 'MCP cũng không phải phát minh từ con số không: nó dựa trên JSON-RPC và học cách thiết kế từ Language Server Protocol. Cả hai giao thức đều theo một con đường quen thuộc của kỹ thuật: ghép những ý tưởng đã đúng cho một nhu cầu mới.'
        : 'MCP did not start from nothing either: it builds on JSON-RPC and takes inspiration from the Language Server Protocol. Both protocols follow a familiar path in engineering: assembling ideas that proved right for a new need.'}</p>
      <p>${v
        ? 'Hai giao thức gặp nhau rất tự nhiên: một công cụ MCP có thể trả về đường link LAP để người dùng tự xem và xác nhận. MCP để AI làm được nhiều việc; LAP để mọi AI, kể cả AI yếu nhất, đề nghị được việc, còn con người giữ quyền quyết định, đúng như Licklider đã hình dung từ năm 1960.'
        : 'They meet naturally: an MCP tool can return a LAP link for the person to review and confirm. MCP lets an AI do more; LAP lets every AI, even the weakest, propose an action while people keep the decision, just as Licklider imagined in 1960.'}</p>` },

    { id: 'references', title: v ? 'Tài liệu tham khảo' : 'References', html: `
      <ol class="doc-refs">${Object.values(SRC).map((s) => `<li><a href="${s.href}" rel="noopener">${e(s.text)}</a></li>`).join('')}</ol>
      <p class="doc-note">${v
        ? 'Các câu trích được giữ nguyên văn tiếng Anh, ngắn, kèm nguồn; bản tiếng Việt bên dưới mỗi câu là bản dịch của chúng tôi. Ảnh lấy từ Wikimedia Commons theo giấy phép tự do ghi dưới mỗi ảnh. Toàn bộ dòng nguồn gốc cũng có trong Phụ lục D của bản đặc tả.'
        : 'Quotes are verbatim, short and attributed. Photos come from Wikimedia Commons under the free licenses noted under each image. The same lineage is listed in Appendix D of the specification.'}</p>` },
  ];
}

export const originsChapter = {
  slug: 'origins',
  nav: { vi: 'Nguồn gốc ý tưởng', en: 'Where LAP comes from' },
  title: { vi: 'LAP đến từ đâu', en: 'Where LAP comes from' },
  lead: {
    vi: 'Từ giấc mơ trợ lý phần mềm của Tim Berners-Lee năm 2001, qua những quy tắc làm nên web và những bài học về quyền, tới một giao thức nhỏ cho thời của AI.',
    en: 'From Tim Berners-Lee\'s 2001 dream of software agents, through the rules that made the web work and the lessons about authority, to a small protocol for the age of AI.',
  },
  sectionsFor: sections,
  introFor: intro,
  wide: true,
  script: '/js/origins.js',
};

export const ORIGIN_IMAGES = IMAGES;
