import { readFileSync } from 'node:fs';
import publish from '../../spec/examples/publish.manifest.json' with { type: 'json' };
import resolution from '../../spec/examples/resolution.example.json' with { type: 'json' };
import { e, layout } from './render.js';
import { breadcrumb, ids, pageUrl } from './seo.js';
import { originsChapter } from './origins.js';

const spec = readFileSync(new URL('../../spec/PROTOCOL.md', import.meta.url), 'utf8');
const version = spec.match(/^version: (.+)$/m)?.[1].trim();
const root = '/protocol';
const draft = publish.actions.find((action) => action.id === 'post.draft');
const code = (value) => `<pre><code>${e(value)}</code></pre>`;
const json = (value) => code(JSON.stringify(value, null, 2));
const urlFor = (chapter) => chapter.slug ? `${root}/${chapter.slug}` : root;
const flow = (caption, steps, note) => `<figure class="doc-flow"><figcaption>${caption}</figcaption><ol>${steps.map(([who, what]) => `<li><span>${who}</span><small>${what}</small></li>`).join('')}</ol>${note ? `<p>${note}</p>` : ''}</figure>`;

// Shared excerpts. INV-9: they come straight from the reference examples in spec/examples.
const declarationJson = json({ id: draft.id, kind: draft.kind, risk: draft.risk, url_template: draft.url_template });
const draftUrl = code(draft.examples[0].url);
const issuesJson = json({ status: resolution.status, issues: resolution.issues.map(({ code: c, param, value, message }) => ({ code: c, param, value, message })) });

// Every text has a Vietnamese and an English version; slugs and section ids are shared.
const chapters = [
  {
    slug: '',
    nav: { vi: 'Tổng quan', en: 'Overview' },
    title: { vi: 'Link Action Protocol là gì?', en: 'What is the Link Action Protocol?' },
    lead: {
      vi: 'Link Action Protocol (LAP) là giao thức mở để trợ lý AI biểu đạt một yêu cầu bằng URL mà website có thể đọc, kiểm tra và xử lý.',
      en: 'The Link Action Protocol (LAP) is an open protocol that lets an AI assistant express a request as a URL that a website can read, check and act on.',
    },
    sections: [
      { id: 'how-it-works', title: { vi: 'Nguyên lý hoạt động', en: 'How it works' }, html: {
        vi: `<p>Website công bố các hành động mà nó hỗ trợ và mẫu URL cho từng hành động. Trợ lý chọn mẫu phù hợp với yêu cầu của người dùng, điền tham số rồi trả về đường dẫn. Một trợ lý chỉ biết sinh văn bản cũng tham gia được, miễn là có mẫu và các giá trị hợp lệ.</p>
          ${flow('Luồng xác nhận tương tác', [['Trợ lý AI', 'Tạo URL theo mẫu'], ['Website', 'GET · Xem trước'], ['Người dùng', 'Xác nhận trên web']], 'POST gửi yêu cầu đã xác nhận đến website. Biên nhận ghi lại trạng thái xử lý.')}`,
        en: `<p>A website publishes the actions it supports and a URL template for each one. The assistant picks the template that fits the user's request, fills in the parameters and returns the link. An assistant that can only produce text can take part too, as long as it has the template and the valid values.</p>
          ${flow('Interactive confirmation flow', [['AI assistant', 'Writes the URL from the template'], ['Website', 'GET · Preview'], ['User', 'Confirms on the website']], 'A POST sends the confirmed request to the website. A receipt records how it was handled.')}`,
      } },
      { id: 'when-asked', title: { vi: 'Khi nào người dùng phải duyệt?', en: 'When is the user asked?' }, html: {
        vi: `<p>Chỉ cần xác nhận khi kết quả có thể gây bất ngờ hoặc thiệt hại cho người dùng. Mọi trường hợp khác chạy ngay khi mở link.</p>
          <dl><dt>Không cần bấm: <code>read</code> và <code>render</code> (R0)</dt><dd>Trả lời, tính toán, giải bài tập, tài liệu, sơ đồ, trò chơi. Trang hiện kết quả ngay. Không có gì để duyệt vì không có gì thay đổi.</dd>
          <dt>Bấm mỗi lần: <code>propose</code> (R1, R2)</dt><dd>Website sắp ghi, gửi hoặc đăng một thứ gì đó. Trang hiện bản xem trước và người dùng xác nhận.</dd>
          <dt>Duyệt một lần: <code>execute</code> theo quyền đã cấp (R1, R2)</dt><dd>Những việc lặp lại mà người dùng đã cho phép trước, ví dụ tự đăng bài. Thiết bị người dùng đã đăng ký ký yêu cầu và website thực hiện trong giới hạn của quyền.</dd>
          <dt>Luôn xác minh: R3</dt><dd>Tiền bạc hoặc an toàn thân thể. Người dùng xác minh ngay lúc thực hiện, lần nào cũng vậy.</dd></dl>`,
        en: `<p>Confirmation is only needed where an effect could surprise or harm the user. Everything else happens as soon as the link is opened.</p>
          <dl><dt>No click: <code>read</code> and <code>render</code> (R0)</dt><dd>Answers, calculations, solved exercises, documents, diagrams, games. The page shows the result immediately. There is nothing to approve because nothing changes.</dd>
          <dt>A click each time: <code>propose</code> (R1, R2)</dt><dd>The website would record, send or publish something. The page shows a preview and the user confirms.</dd>
          <dt>Approved once: <code>execute</code> under a grant (R1, R2)</dt><dd>Recurring actions the user has pre-approved, such as automatic posting. A device the user registered signs the request and the website carries it out within the grant's limits.</dd>
          <dt>Always verified: R3</dt><dd>Money or physical safety. The user verifies at the moment of the action, every time.</dd></dl>`,
      } },
      { id: 'multi-step', title: { vi: 'Nhiều bước, không cần bấm', en: 'Several steps, no clicks' }, html: {
        vi: `<p>Các link nối tiếp nhau: kết quả của bước trước là đầu vào của bước sau. Mỗi bước được kiểm theo mức rủi ro của riêng nó, nên chuỗi chỉ dừng ở bước thật sự cần duyệt.</p>
          ${flow('Giải phương trình rồi đăng lời giải', [['Trợ lý AI', 'Tạo link render'], ['Web giải toán', 'Hiện lời giải · R0, không bấm'], ['Cổng cá nhân', 'Đăng bài theo quyền đã cấp · không bấm']], 'Người dùng chỉ duyệt một lần, lúc cấp quyền (ví dụ tối đa 5 bài mỗi ngày). Nếu chưa cấp quyền, bước cuối mở bản xem trước có nút đăng.')}`,
        en: `<p>Links chain: the result of one step becomes the input of the next. Each step is checked against its own risk level, so a chain only stops where a step needs approval.</p>
          ${flow('Solve an equation, then post the solution', [['AI assistant', 'Writes a render link'], ['Math site', 'Shows the solution · R0, no click'], ['Personal gateway', 'Publishes under a grant · no click']], 'The user approved once, when creating the grant (for example, at most 5 posts a day). Without a grant, the last step opens a preview with a publish button instead.')}`,
      } },
      { id: 'guarantees', title: { vi: 'Điều gì được bảo đảm?', en: 'What is guaranteed?' }, html: {
        vi: `<p><strong>Mở đường dẫn là thao tác chỉ đọc.</strong> Khi trình duyệt, ứng dụng nhắn tin hoặc trình thu thập dữ liệu mở một Intent Link, website có thể tính toán và trả về bản xem trước. Việc mở link tự nó không ghi dữ liệu, không gửi nội dung đi và không kích hoạt thiết bị.</p>
          <p><strong>Website chịu trách nhiệm về kết quả.</strong> Dữ liệu, quyền truy cập và các điều kiện liên quan được kiểm tra lại trước khi thực hiện. Nếu chúng khác với bản người dùng vừa xem, website trả về bản cập nhật và hỏi lại.</p>`,
        en: `<p><strong>Opening a link is read-only.</strong> When a browser, a messaging app or a crawler opens an Intent Link, the website may compute and return a preview. Opening the link by itself never writes data, sends content or activates a device.</p>
          <p><strong>The website is responsible for the outcome.</strong> Data, permissions and other conditions are checked again before anything happens. If they differ from what the user just saw, the website returns an updated preview and asks again.</p>`,
      } },
      { id: 'scope', title: { vi: 'Phạm vi và giới hạn', en: 'Scope and limits' }, html: {
        vi: `<p>LAP áp dụng cho các hành động do website công bố. Khả năng tạo URL không cấp cho trợ lý quyền truy cập tài khoản hay quyền thực thi. Trợ lý đọc được web có thể kiểm tra kết quả dạng JSON nếu website hỗ trợ. Với trợ lý chỉ sinh văn bản, người dùng mở đường dẫn và xem kết quả trong trình duyệt.</p>`,
        en: `<p>LAP covers the actions a website declares. Being able to write a URL does not give an assistant access to an account or the right to act. Assistants that can read the web can check the result as JSON when the website supports it. With a text-only assistant, the user opens the link and sees the result in the browser.</p>`,
      } },
      { id: 'mcp', title: { vi: 'Quan hệ với MCP', en: 'Relation to MCP' }, html: {
        vi: `<p>Với MCP, ứng dụng AI là máy khách, kết nối tới máy chủ MCP để đọc tài nguyên hoặc gọi công cụ. Với LAP, đầu ra của trợ lý là một URL mở trực tiếp trên web. Website có thể hỗ trợ cả hai: công cụ MCP trả về đường dẫn LAP để người dùng xem và xác nhận yêu cầu.</p><p><a href="https://modelcontextprotocol.io/docs/2026-07-28/getting-started/intro">Tài liệu tổng quan về MCP ↗</a></p>`,
        en: `<p>With MCP, the AI application is a client that connects to an MCP server to read resources or call tools. With LAP, the assistant's output is a URL that opens directly on the web. A website can support both: an MCP tool can return a LAP link so the user can review and confirm a request.</p><p><a href="https://modelcontextprotocol.io/docs/2026-07-28/getting-started/intro">MCP overview ↗</a></p>`,
      } },
    ],
  },
  {
    slug: 'architecture',
    nav: { vi: 'Kiến trúc', en: 'Architecture' },
    title: { vi: 'Kiến trúc và mô hình hành động', en: 'Architecture and action model' },
    lead: {
      vi: 'LAP phân định trách nhiệm giữa bên diễn đạt yêu cầu, bên cấp quyền và bên thực hiện. Các vai trò này có thể nằm trên cùng một hệ thống.',
      en: 'LAP separates who expresses a request, who grants permission and who carries it out. These roles can live in the same system.',
    },
    sections: [
      { id: 'roles', title: { vi: 'Các bên tham gia', en: 'Participants' }, html: {
        vi: `<dl><dt>Agent · Trợ lý</dt><dd>Chọn hành động đã công bố và tạo URL từ ý định của người dùng. Tham số do trợ lý đưa vào là đầu vào cần được kiểm tra.</dd><dt>Principal · Người dùng</dt><dd>Người mà hành động được thực hiện thay mặt. Người dùng có thể xác nhận trực tiếp hoặc cấp quyền có giới hạn cho một thiết bị đã đăng ký.</dd><dt>Provider · Bên cung cấp</dt><dd>Công bố hành động trên tên miền của mình, diễn giải URL, kiểm tra điều kiện và cấp biên nhận.</dd><dt>Executor · Thành phần thực thi</dt><dd>Thực hiện thay đổi sau khi yêu cầu được chấp thuận: máy chủ của website, cổng kết nối dịch vụ hoặc bộ điều khiển thiết bị.</dd></dl>`,
        en: `<dl><dt>Agent</dt><dd>Chooses a declared action and builds the URL from the user's intent. Parameters supplied by the agent are input to be checked.</dd><dt>Principal</dt><dd>The person on whose behalf the action happens. The principal can confirm directly or give a registered device limited permission.</dd><dt>Provider</dt><dd>Publishes actions on its own domain, interprets URLs, checks conditions and issues receipts.</dd><dt>Executor</dt><dd>Carries out the change once the request is approved: the website's server, a service gateway or a device controller.</dd></dl>`,
      } },
      { id: 'kinds', title: { vi: 'Bốn loại hành động', en: 'Four kinds of action' }, html: {
        vi: `<dl><dt><code>read</code></dt><dd>Trả về thông tin từ bên cung cấp, chẳng hạn giờ còn trống.</dd><dt><code>render</code></dt><dd>Trình duyệt tính toán và hiển thị kết quả từ nội dung trong link. Một trang tĩnh cũng hỗ trợ được loại này.</dd><dt><code>propose</code></dt><dd>Mở bản xem trước để người dùng xác nhận trước khi website thay đổi gì đó.</dd><dt><code>execute</code></dt><dd>Cho phép thiết bị đã đăng ký ký yêu cầu trong phạm vi quyền được cấp. Không có quyền thì hoạt động như <code>propose</code>.</dd></dl>`,
        en: `<dl><dt><code>read</code></dt><dd>Returns information from the provider, such as free slots.</dd><dt><code>render</code></dt><dd>The browser computes and displays a result from the content of the link. A static page can support this kind.</dd><dt><code>propose</code></dt><dd>Opens a preview so the user can confirm before the website makes a change.</dd><dt><code>execute</code></dt><dd>Lets a registered device sign the request within a grant. Without a grant it behaves like <code>propose</code>.</dd></dl>`,
      } },
      { id: 'trust', title: { vi: 'Ranh giới tin cậy', en: 'Trust boundary' }, html: {
        vi: `<p>Biết địa chỉ của một hành động và có quyền thực hiện hành động đó là hai điều độc lập. Bên cung cấp xác minh danh tính và quyền hạn lúc xử lý. Thành phần thực thi kiểm tra lại điều kiện thực tế ngay trước khi tác động tới dịch vụ hoặc thiết bị.</p>`,
        en: `<p>Knowing the address of an action and being allowed to perform it are two separate things. The provider verifies identity and permission at the time of processing. The executor checks the real conditions again right before it touches a service or a device.</p>`,
      } },
    ],
  },
  {
    slug: 'manifest-and-urls',
    nav: { vi: 'Manifest và Intent Link', en: 'Manifest and Intent Links' },
    title: { vi: 'Manifest và cấu trúc URL', en: 'Manifest and URL structure' },
    lead: {
      vi: 'Manifest là bản mô tả mà website công bố cho trợ lý. Intent Link là một URL cụ thể tạo từ một hành động trong bản mô tả đó.',
      en: 'The manifest is the description a website publishes for assistants. An Intent Link is one concrete URL built from an action in that description.',
    },
    sections: [
      { id: 'discovery', title: { vi: 'Tìm manifest', en: 'Finding the manifest' }, html: {
        vi: `<p>Bắt đầu từ nguồn gốc (origin) của website và đọc <code>/.well-known/lap.json</code>. Trường <code>actions</code> liệt kê các hành động. Khi tham số cần một mã hoặc giá trị do website quản lý, trợ lý lấy từ nguồn <code>data</code> được khai báo.</p><p><a href="/.well-known/lap.json">Mở manifest của danh bạ</a></p>`,
        en: `<p>Start from the website's origin and read <code>/.well-known/lap.json</code>. The <code>actions</code> field lists the actions. When a parameter needs a code or value the website manages, the assistant takes it from the declared <code>data</code> source.</p><p><a href="/.well-known/lap.json">Open this directory's manifest</a></p>`,
      } },
      { id: 'declaration', title: { vi: 'Đọc một khai báo hành động', en: 'Reading an action declaration' }, html: {
        vi: `<p>Đoạn trích sau lấy từ manifest mẫu. <code>id</code> định danh hành động, <code>kind</code> cho biết cách thực hiện, còn <code>url_template</code> cho biết đường dẫn và tên tham số. Mẫu URL dùng cú pháp RFC 6570.</p>${declarationJson}<p><a href="/spec/examples/publish.manifest.json">Manifest đầy đủ</a> · <a href="/spec/lap.schema.json">JSON Schema</a></p>`,
        en: `<p>The excerpt below comes from a sample manifest. <code>id</code> names the action, <code>kind</code> says how it runs, and <code>url_template</code> gives the path and parameter names. Templates use RFC 6570 syntax.</p>${declarationJson}<p><a href="/spec/examples/publish.manifest.json">Full manifest</a> · <a href="/spec/lap.schema.json">JSON Schema</a></p>`,
      } },
      { id: 'building', title: { vi: 'Tạo Intent Link', en: 'Building an Intent Link' }, html: {
        vi: `<p>Trong ví dụ này, tham số <code>to</code> nhận một mã đích đến lấy từ nguồn dữ liệu website công bố, còn nội dung bản nháp nằm trong fragment <code>text</code>. Tên tham số do website chọn; trợ lý phải dùng đúng tên và giá trị manifest công bố.</p>${draftUrl}<p>Khi mở URL, website kiểm tra mã đích đến và hiện bản xem trước. Cách diễn giải và kiểm tra dữ liệu là việc của website, giao thức không quy định.</p>`,
        en: `<p>In this example, the <code>to</code> parameter takes a destination code from the data source the website publishes, and the draft text goes in the <code>text</code> fragment. Parameter names are chosen by the website; the assistant must use exactly the names and values the manifest declares.</p>${draftUrl}<p>When the URL is opened, the website checks the destination code and shows a preview. How a website interprets and checks its own data is up to the website; the protocol does not prescribe it.</p>`,
      } },
      { id: 'query-and-fragment', title: { vi: 'Query và fragment', en: 'Query and fragment' }, html: {
        vi: `<p>Phần query sau dấu <code>?</code> được gửi tới máy chủ. Thông tin cá nhân chỉ được điền sẵn qua các khóa fragment đã khai báo, sau khi người dùng đồng ý. Trình duyệt đọc phần sau dấu <code>#</code>, điền vào ô có thể sửa rồi xóa fragment khỏi thanh địa chỉ. Bản sao của link trong lịch sử trò chuyện vẫn có thể chứa thông tin đó.</p><p>Mật khẩu, mã OTP, số thẻ và khóa API không được xuất hiện ở bất kỳ phần nào của Intent Link.</p>`,
        en: `<p>The query after <code>?</code> is sent to the server. Personal data may only be prefilled through declared fragment keys, and only with the user's consent. The browser reads the part after <code>#</code>, fills editable fields and then removes the fragment from the address bar. Copies of the link in a chat history can still contain that data.</p><p>Passwords, OTP codes, card numbers and API keys must never appear anywhere in an Intent Link.</p>`,
      } },
    ],
  },
  {
    slug: 'request-lifecycle',
    nav: { vi: 'Vòng đời yêu cầu', en: 'Request lifecycle' },
    title: { vi: 'Vòng đời của một yêu cầu', en: 'The lifecycle of a request' },
    lead: {
      vi: 'Một yêu cầu có thể dừng ở bước xem trước. Với hành động làm thay đổi trạng thái, giao thức còn quy định cách xác nhận, thực hiện và tra cứu kết quả.',
      en: 'A request can stop at the preview. For actions that change something, the protocol also defines how they are confirmed, carried out and tracked.',
    },
    sections: [
      { id: 'resolve', title: { vi: 'Resolve · Diễn giải yêu cầu', en: 'Resolve · Interpreting the request' }, html: {
        vi: `<p>Website nhận <code>GET</code>, phân tích tham số rồi đối chiếu với dữ liệu hiện tại. Trong trình duyệt, người dùng thấy hành động dự kiến, các giá trị chính thức và những điểm cần sửa. Khi website hỗ trợ JSON, trợ lý có thể thêm <code>lap=json</code> hoặc gửi header <code>Accept: application/vnd.lap+json</code>.</p><p>Trường <code>status</code> cho biết yêu cầu đã sẵn sàng (<code>ready</code>), thiếu dữ liệu (<code>needs_input</code>), sai hoặc không hiểu được (<code>invalid</code>), hay tạm thời không thể đáp ứng (<code>unavailable</code>).</p>`,
        en: `<p>The website receives a <code>GET</code>, parses the parameters and compares them with its current data. In a browser, the user sees the intended action, the official values and anything that needs fixing. When the website supports JSON, the assistant can add <code>lap=json</code> or send <code>Accept: application/vnd.lap+json</code>.</p><p>The <code>status</code> field says whether the request is ready (<code>ready</code>), missing data (<code>needs_input</code>), malformed or not understood (<code>invalid</code>), or temporarily impossible (<code>unavailable</code>).</p>`,
      } },
      { id: 'issues', title: { vi: 'Đọc phản hồi có lỗi', en: 'Reading a response with issues' }, html: {
        vi: `<p>Trong đoạn trích dưới đây, website đọc được yêu cầu nhưng gặp một mã không tồn tại. Mảng <code>issues</code> chỉ rõ tham số liên quan. Phản hồi đầy đủ có thể kèm đường dẫn gợi ý để người dùng chọn cách sửa.</p>${issuesJson}<p><a href="/spec/examples/resolution.example.json">Phản hồi đầy đủ</a> · <a href="/spec/resolution.schema.json">Schema của phản hồi</a></p>`,
        en: `<p>In the excerpt below, the website understood the request but met a code that does not exist. The <code>issues</code> array points to the parameter involved. The full response can include suggested links so the user can pick a fix.</p>${issuesJson}<p><a href="/spec/examples/resolution.example.json">Full response</a> · <a href="/spec/resolution.schema.json">Response schema</a></p>`,
      } },
      { id: 'commit', title: { vi: 'Commit · Xác nhận thực hiện', en: 'Commit · Carrying it out' }, html: {
        vi: `<p>Khi người dùng xác nhận, trang gửi <code>POST</code> kèm các giá trị họ đã xem và header <code>Idempotency-Key</code>. Bên cung cấp kiểm tra lại dữ liệu, quyền và các điều kiện liên quan. Nếu giá trị chính thức đã đổi, website trả lỗi <code>changed</code> kèm bản xem trước mới.</p><p>Nếu kết nối gián đoạn và cùng một yêu cầu được gửi lại với cùng khóa, hành động vẫn chỉ được xảy ra một lần.</p>`,
        en: `<p>When the user confirms, the page sends a <code>POST</code> with the values they saw and an <code>Idempotency-Key</code> header. The provider checks data, permissions and other conditions again. If an official value has changed, the website answers <code>changed</code> with a fresh preview.</p><p>If the connection drops and the same request is sent again with the same key, the action must still happen only once.</p>`,
      } },
      { id: 'receipt', title: { vi: 'Receipt · Theo dõi kết quả', en: 'Receipt · Tracking the result' }, html: {
        vi: `<p>Sau khi chấp nhận một hành động <code>propose</code> hoặc <code>execute</code>, website cấp URL biên nhận. Trạng thái <code>committed</code> cho biết yêu cầu đã được ghi nhận. Quá trình thực hiện có thể qua <code>executing</code> rồi mới tới <code>done</code> hoặc <code>failed</code>. Mở lại biên nhận chỉ đọc trạng thái hiện tại.</p>`,
        en: `<p>After accepting a <code>propose</code> or <code>execute</code> action, the website issues a receipt URL. <code>committed</code> means the request was recorded. Execution can continue through <code>executing</code> before reaching <code>done</code> or <code>failed</code>. Opening the receipt again only reads the current state.</p>`,
      } },
    ],
  },
  {
    slug: 'consent-and-grants',
    nav: { vi: 'Xác nhận và ủy quyền', en: 'Consent and grants' },
    title: { vi: 'Xác nhận và ủy quyền', en: 'Consent and grants' },
    lead: {
      vi: 'Mỗi hành động khai báo một mức rủi ro. Bên cung cấp dựa vào mức này để xác định cần bằng chứng chấp thuận nào trước khi thực hiện.',
      en: 'Every action declares a risk level. The provider uses it to decide what proof of approval is needed before acting.',
    },
    sections: [
      { id: 'risk', title: { vi: 'Các mức rủi ro', en: 'Risk levels' }, html: {
        vi: `<dl><dt>R0 · Tra cứu và hiển thị</dt><dd>Đọc dữ liệu hoặc kết xuất nội dung, hoàn tất ngay khi mở đường dẫn.</dd><dt>R1 · Riêng tư, hoàn tác được</dt><dd>Người dùng xác nhận trực tiếp hoặc ủy quyền cho thiết bị, ví dụ để lưu bản nháp.</dd><dt>R2 · Công khai hoặc khó hoàn tác</dt><dd>Bản xem trước phải nêu rõ tác động. Nếu dùng quyền đã cấp, quyền đó phải ghi đích danh hành động và đặt giới hạn số lượng.</dd><dt>R3 · Tiền bạc hoặc an toàn thân thể</dt><dd>Chỉ dùng <code>propose</code>. Người dùng được xác minh ngay lúc thực hiện, chẳng hạn bằng WebAuthn. Không dùng quyền cấp trước ở mức này.</dd></dl>`,
        en: `<dl><dt>R0 · Lookup and display</dt><dd>Reading data or rendering content can complete as soon as the link is opened.</dd><dt>R1 · Private and reversible</dt><dd>The user can confirm directly or delegate to a device, for example to save a draft.</dd><dt>R2 · Public or hard to undo</dt><dd>The preview must state the effect clearly. When a grant is used, it must name the action and set numeric limits.</dd><dt>R3 · Money or physical safety</dt><dd><code>propose</code> only. The user is verified at the moment of the action, for example with WebAuthn. Grants cannot be used at this level.</dd></dl>`,
      } },
      { id: 'signers', title: { vi: 'Thiết bị ký và quyền được cấp', en: 'Signing devices and grants' }, html: {
        vi: `<p>Người dùng đăng ký thiết bị ký (<i>Trusted Signer</i>) và cấp quyền (<i>Grant</i>) trên giao diện của bên cung cấp. Quyền ghi rõ thiết bị được ký những hành động nào, giới hạn ra sao và hết hạn khi nào. Người dùng thu hồi quyền được trong một bước.</p><p>Với hành động <code>execute</code>, thiết bị gửi yêu cầu đã ký bằng JWS qua <code>POST</code>. Bên cung cấp kiểm tra chữ ký, nơi nhận (<code>aud</code>), cửa sổ hiệu lực tối đa 60 giây, mã chống phát lại (<code>jti</code>) và phạm vi quyền trước khi thực hiện.</p>`,
        en: `<p>The user registers a signing device (<i>Trusted Signer</i>) and creates a <i>Grant</i> in the provider's interface. The grant states which actions the device may sign, its limits and when it expires. The user can revoke it in one step.</p><p>For <code>execute</code> actions, the device sends a JWS-signed request by <code>POST</code>. The provider checks the signature, the audience (<code>aud</code>), a validity window of at most 60 seconds, the replay id (<code>jti</code>) and the scope of the grant before acting.</p>`,
      } },
      { id: 'source', title: { vi: 'Nguồn của chỉ thị', en: 'Where instructions come from' }, html: {
        vi: `<p>Yêu cầu ký phải bắt nguồn từ thao tác hoặc lời nói của người dùng trực tiếp với thiết bị đã đăng ký. Nội dung đọc được từ website, tin nhắn hoặc âm thanh chỉ được coi là dữ liệu. Mỗi lần thực hiện theo quyền đều được ghi lại để người dùng xem lại.</p>`,
        en: `<p>A signed request must come from something the user did or said directly to the registered device. Content read from websites, messages or audio is treated as data. Every action carried out under a grant is logged so the user can review it.</p>`,
      } },
    ],
  },
  originsChapter,
];

const UI = {
  vi: { docs: 'Tài liệu giao thức', chapters: 'Các chương', reference: 'Tham chiếu', spec: 'Bản đặc tả', schema: 'Schema manifest', contents: 'Mục lục tài liệu', mobile: 'Các chương trên điện thoại', crumb: 'Giao thức', pager: 'Chuyển chương', prev: '← Chương trước', next: 'Chương tiếp theo →', onPage: 'Trong trang này', draft: 'Bản nháp', suffix: 'Tài liệu LAP' },
  en: { docs: 'Protocol docs', chapters: 'Chapters', reference: 'Reference', spec: 'Specification', schema: 'Manifest schema', contents: 'Contents', mobile: 'Chapters on mobile', crumb: 'Protocol', pager: 'Chapter navigation', prev: '← Previous', next: 'Next →', onPage: 'On this page', draft: 'Draft', suffix: 'LAP docs' },
};

/** Every chapter path, for the sitemap. */
export const CHAPTER_PATHS = chapters.map(urlFor);

export function protocolPage(ctx, slug = '') {
  const { lang } = ctx;
  const ui = UI[lang] ?? UI.en;
  const index = chapters.findIndex((chapter) => chapter.slug === slug);
  if (index < 0) return null;
  const current = chapters[index];
  const nav = chapters.map((chapter) => `<a href="${urlFor(chapter)}"${chapter === current ? ' aria-current="page"' : ''}>${chapter.nav[lang]}</a>`).join('');
  // Chapters either hold per-language fields or build their sections for a language (origins).
  const sections = current.sectionsFor ? current.sectionsFor(lang) : current.sections.map((s) => ({ id: s.id, title: s.title[lang], html: s.html[lang] }));
  const contents = sections.map((s) => `<a href="#${s.id}">${s.title}</a>`).join('');
  const adjacent = (chapter, label) => chapter ? `<a href="${urlFor(chapter)}"><small>${label}</small><strong>${chapter.nav[lang]}</strong></a>` : '';
  // Long-form chapters (origins) get a wide layout, an intro block (timeline, reading time) and chapter openers.
  const wide = Boolean(current.wide);
  const intro = current.introFor ? current.introFor(lang, sections) : '';
  const heading = (s) => `${s.kicker ? `<p class="doc-kicker">${s.kicker}</p>` : ''}<h2>${s.title}</h2>${s.thesis ? `<p class="doc-thesis">${s.thesis}</p>` : ''}`;
  const toc = `<aside class="docs-toc"><nav aria-label="${ui.onPage}"><strong>${ui.onPage}</strong>${contents}</nav>${version ? `<a class="docs-version" href="/spec/PROTOCOL.md">${ui.draft} ${e(version)}</a>` : ''}</aside>`;
  const body = `<div class="lap-docs${wide ? ' is-wide' : ''}">
    <aside class="docs-side"><nav aria-label="${ui.chapters}"><strong>${ui.docs}</strong>${nav}</nav>
      <div class="docs-ref"><strong>${ui.reference}</strong><a href="/spec/PROTOCOL.md">${ui.spec} ↗</a><a href="/spec/lap.schema.json">${ui.schema} ↗</a></div></aside>
    <details class="docs-mobile"><summary>${ui.contents}</summary><nav aria-label="${ui.mobile}">${nav}<a href="/spec/PROTOCOL.md">${ui.spec} ↗</a></nav></details>
    <article class="docs-article"><header><p class="docs-crumb">${ui.crumb} <span>/</span> ${current.nav[lang]}</p><h1>${current.title[lang]}</h1><p class="docs-lead">${current.lead[lang]}</p></header>${intro}
      ${sections.map((s) => `<section id="${s.id}"${s.kicker ? ' class="doc-chapter"' : ''}>${heading(s)}${s.html}</section>`).join('')}
      <nav class="docs-pager" aria-label="${ui.pager}">${adjacent(chapters[index - 1], ui.prev)}${adjacent(chapters[index + 1], ui.next)}</nav>
    </article>
    ${wide ? '' : toc}
  </div>${wide ? '' : '<script type="module" src="/js/toc.js"></script>'}${current.script ? `<script type="module" src="${current.script}"></script>` : ''}`;
  const base = ctx.base ?? '';
  const url = pageUrl(base, urlFor(current), lang);
  const jsonld = [
    { '@type': 'TechArticle', '@id': url, url, headline: current.title[lang], description: current.lead[lang], inLanguage: lang, author: { '@id': ids(base).person }, publisher: { '@id': ids(base).org }, isPartOf: { '@id': ids(base).site }, about: { '@type': 'Thing', name: 'Link Action Protocol' }, ...(version ? { version } : {}) },
    breadcrumb(base, lang, [['LAP', '/'], [ui.crumb, root], ...(current.slug ? [[current.nav[lang], urlFor(current)]] : [])]),
  ];
  return layout(ctx, { title: `${current.title[lang]} · ${ui.suffix}`, active: root, description: current.lead[lang], body, jsonld, ogType: 'article', head: '<link rel="stylesheet" href="/css/protocol.css">' });
}
