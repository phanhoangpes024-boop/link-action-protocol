"""Local, dependency-free preview UI. All human-facing copy is Vietnamese."""
import html
import json
from .core import CONFIG, guide, manifest


def home(base, path='/', query='', csrf='', config=CONFIG):
    escape = html.escape
    actions = manifest(base, config)['actions']
    examples = ''.join('<a class="example" href="%s">%s <span>↗</span></a>' %
                       (escape(a['examples'][0]['url'], quote=True), escape(a['examples'][0]['utterance']))
                       for a in actions if a['kind'] == 'propose')
    init = json.dumps({'path': path, 'query': query, 'csrf': csrf, 'defaults': config['defaults'],
                       'limits': config['limits'], 'example_ops': config['actions'][1]['examples'][0]['query']['ops']}, ensure_ascii=True).replace('<', '\\u003c')
    structured = json.dumps({'@context': 'https://schema.org', '@type': 'SoftwareApplication', 'name': config['name'],
                             'potentialAction': [{'@type': 'CreateAction' if a['kind'] == 'propose' else 'SearchAction',
                                                  'name': a['id'], 'target': {'@type': 'EntryPoint', 'urlTemplate': a['url_template']}} for a in actions]}, ensure_ascii=True).replace('<', '\\u003c')
    return '''<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<link rel="describedby" href="/.well-known/lap.json" type="application/json">
<link rel="stylesheet" href="/style.css"><title>''' + escape(config['name']) + ''' · Xem trước rồi tạo</title></head>
<body><main>
<details class="agent"><summary>Dành cho trợ lý AI · llms.txt</summary><pre>''' + escape(guide(base, config)) + '''</pre></details>
<header><a class="brand" href="/">LAP <b>KRITA</b><span class="pill">Cục bộ · ''' + escape(base) + '''</span></a><a href="/documents.txt">Tài liệu đã chia sẻ ↗</a></header>
<section class="hero"><div class="eyebrow">Ý TƯỞNG CỦA ANH. NÉT VẼ CỦA AI.</div><h1>Xem trước.<br><em>Ưng rồi hãy tạo.</em></h1>
<p>Mỗi link là một phương án. So sánh hình ảnh, kiểm tra các bước,<br> rồi mở kết quả thành bản mới có layer trong Krita.</p></section>
<section class="workspace"><div class="toolbar"><span id="status">Sẵn sàng xem trước</span><span class="badge">Bản gốc được giữ nguyên</span></div>
<div class="comparison"><figure><figcaption><i></i> TRƯỚC</figcaption><div class="checker"><img id="before" alt="Ảnh trước khi chỉnh sửa"><span class="empty">Chưa có bản xem trước</span></div></figure>
<figure><figcaption><i class="accent"></i> SAU</figcaption><div class="checker"><img id="after" alt="Ảnh sau khi chỉnh sửa"><span class="empty">Kết quả sẽ xuất hiện ở đây</span></div></figure></div>
<div id="issues" role="status"></div><div class="foot"><p id="effect">Mở bản mới có layer và chia sẻ kết quả với LAP trên máy này. Anh có thể lưu thành file .kra sau đó.</p><button id="apply" disabled>Áp dụng vào Krita ↗</button></div></section>
<section class="editor"><div><h2>Phương án đang xem</h2><p>Đổi thông số rồi xem trước lại bất cứ lúc nào.</p></div>
<form id="edit-form"><div class="fields"><label>Thao tác<select id="mode"><option value="/create">Tạo tài liệu mới</option><option value="/edit">Chỉnh bản sao tài liệu đã chia sẻ</option></select></label>
<label id="document-field">Mã tài liệu<input id="document" placeholder="d-…"></label><label>Chiều rộng<input id="width" type="number" min="32"></label><label>Chiều cao<input id="height" type="number" min="32"></label><label>Nền<input id="background"></label></div>
<label>Các bước vẽ<textarea id="ops" rows="5" spellcheck="false"></textarea></label>
<label>Chữ trong tranh <span id="prefill"></span><textarea id="text" rows="3" placeholder="Mỗi dòng ứng với text:0, text:1…"></textarea></label>
<div class="editor-actions"><a href="/commands.txt">Bảng lệnh và màu sắc ↗</a><button id="preview" type="submit">Xem trước phương án</button></div></form></section>
<section class="examples"><h2>Bắt đầu từ một ý tưởng</h2>''' + examples + '''</section>
<footer>''' + escape(config['name']) + ''' · ''' + escape(config['version']) + ''' · <a href="/.well-known/lap.json">Manifest</a> · <a href="/llms.txt">Hướng dẫn AI</a></footer>
<script type="application/ld+json">''' + structured + '''</script>
<script type="application/json" id="initial">''' + init + '''</script><script src="/app.js" defer></script></main></body></html>'''


def receipt_page(receipt):
    if receipt['state'] != 'done':
        message = ('Tiến trình đã bắt đầu; nếu Krita vừa khởi động lại, kiểm tra các tab trước khi chuẩn bị phương án mới. Khóa cũ sẽ không chạy lại thao tác.'
                   if receipt['state'] == 'executing' else 'Không hoàn tất được phương án. Kiểm tra Krita rồi chuẩn bị phương án mới.')
        return '<!doctype html><html lang="vi"><meta charset="utf-8"><link rel="stylesheet" href="/style.css"><title>Trạng thái phương án</title><main class="receipt"><h1>Cần kiểm tra trong Krita.</h1><p>' + message + '</p><a href="/">Về trang LAP ↗</a></main></html>'
    result = receipt['result']
    return ('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<link rel="stylesheet" href="/style.css"><title>Đã tạo trong Krita</title><main class="receipt"><div class="eyebrow">LAP KRITA · BIÊN NHẬN</div>'
            '<h1>Đã mở trong Krita.</h1><p>Bản mới có %s layer, kích thước %s × %s pixel.</p>'
            '<p>Bản gốc được giữ nguyên. Để bỏ kết quả, đóng tab mới trong Krita; để giữ lại, lưu thành file .kra.</p>'
            '<a href="/">Chuẩn bị phương án tiếp theo ↗</a><p class="muted">Mã: %s</p></main></html>') % (
                result['layers'], result['width'], result['height'], html.escape(receipt['id']))


def documents_page(base, result, config=CONFIG):
    from .core import link
    blocks = []
    for doc in result['understood']['documents']:
        href = link(base, '/edit', {'id': doc['id'], 'ops': 'layer:accent;ellipse:80/80/160/160,color=coral'})
        blocks.append('<article><h2>%s</h2><p>%s × %s px · %s layer</p><img style="max-width:400px;width:100%%" src="/document/%s.png" alt="Tài liệu đã chia sẻ"><p><a href="%s">Xem thử một bản chỉnh sửa ↗</a></p></article>' % (
            html.escape(doc['id']), doc['width'], doc['height'], len(doc['layers']), doc['id'], html.escape(href, quote=True)))
    if not blocks:
        blocks.append('<p>Chưa có tài liệu phù hợp. Trong Krita, chọn Tools → Scripts → LAP · Chia sẻ tài liệu đang mở.</p>')
    return '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><title>Tài liệu đã chia sẻ · LAP Krita</title><main><details class="agent"><summary>Dành cho trợ lý AI</summary><pre>' + html.escape(guide(base, config)) + '</pre></details><header><a href="/">' + html.escape(config['name']) + '</a></header><h1>Tài liệu đã chia sẻ.</h1>' + ''.join(blocks) + '</main></html>'
