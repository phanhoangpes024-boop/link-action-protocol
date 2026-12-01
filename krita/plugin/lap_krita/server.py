"""LAP HTTP provider; no MCP, agent execution endpoint or grants."""
import copy
import hashlib
import hmac
import json
import re
import secrets
import threading
import time
from collections import deque
from datetime import datetime, timezone
from http.cookies import SimpleCookie, CookieError
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from . import core, pages


def now():
    return datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z')


class Provider:
    def __init__(self, backend, dispatch, base, state_dir=None, config=None):
        self.backend, self.dispatch, self.base = backend, dispatch, base
        self.config = config or copy.deepcopy(core.CONFIG)
        self.secret = secrets.token_bytes(32)
        self.active = True
        self.previews = {}
        self.receipts = {}
        self.keys = {}
        self.lock = threading.RLock()
        self.rates = {}
        self.state_file = Path(state_dir) / 'receipts.json' if state_dir else None
        if self.state_file and self.state_file.exists():
            state = json.loads(self.state_file.read_text(encoding='utf-8'))
            self.receipts = state['receipts']
            self.keys = state['keys']

    def _save(self):
        if self.state_file:
            # INV-2: only metadata and key hashes are persisted, never drawing text or paths.
            self.state_file.parent.mkdir(parents=True, exist_ok=True)
            temp = self.state_file.with_suffix('.tmp')
            temp.write_text(json.dumps({'receipts': self.receipts, 'keys': self.keys}), encoding='utf-8')
            temp.replace(self.state_file)

    def csrf(self, session):
        return hmac.new(self.secret, session.encode(), hashlib.sha256).hexdigest()

    def session(self, cookie_header):
        cookie = SimpleCookie()
        try:
            cookie.load(cookie_header or '')
            value = cookie['lap_session'].value
            token, signature = value.split('.')
            expected = self.csrf('cookie:' + token)
            if re.fullmatch('[a-f0-9]{32}', token) and re.fullmatch('[a-f0-9]{64}', signature) and hmac.compare_digest(signature, expected):
                return value
        except (KeyError, ValueError, CookieError):
            pass
        return ''

    def new_session(self):
        token = secrets.token_hex(16)
        return token + '.' + self.csrf('cookie:' + token)

    def evaluate(self, path, query, text='', text_hash=None, text_lines=None):
        documents = self.backend.documents()
        result, plan = core.resolve(self.base, path, query, documents, self.config, text, text_hash, text_lines)
        if plan and result['status'] == 'ready' and not text:
            result['next'] = [{'label': 'Ảnh ' + side, 'url': self.base + '/image/' + path[1:] + '/' + side + '.png' + ('?' + query if query else '')} for side in ('before', 'after')]
        return result, plan

    def allowed_rate(self, bucket, maximum):
        with self.lock:
            times = self.rates.setdefault(bucket, deque())
            cutoff = time.monotonic() - 60
            while times and times[0] < cutoff:
                times.popleft()
            if len(times) >= maximum:
                return False
            times.append(time.monotonic())
            return True

    def prepare(self, data, session):
        if set(data) - {'path', 'query', 'text_hash', 'text_lines', 'text'} or data.get('path') not in ('/create', '/edit'):
            return 400, {'message': 'Phương án không hợp lệ.'}
        if data.get('text'):
            return 400, {'message': 'Nội dung chữ chỉ được gửi khi xác nhận; dùng text_hash và text_lines cho bản xem trước.'}
        digest = data.get('text_hash', hashlib.sha256(b'').hexdigest())
        if not isinstance(digest, str) or not re.fullmatch('[a-f0-9]{64}', digest) or type(data.get('text_lines', 0)) is not int or not 0 <= data.get('text_lines', 0) <= 100:
            return 400, {'message': 'Thông tin chữ xem trước không hợp lệ.'}
        if not isinstance(data.get('query', ''), str) or len(data.get('query', '')) > 16000:
            return 400, {'message': 'Link quá dài.'}

        def work():
            if not self.active:
                raise ValueError('Provider stopped')
            resolution, plan = self.evaluate(data['path'], data.get('query', ''), text_hash=data.get('text_hash'), text_lines=data.get('text_lines', 0))
            if resolution['status'] != 'ready':
                return resolution, None
            try:
                images = self.backend.render(plan)
            except (ValueError, RuntimeError):
                resolution['status'] = 'invalid'
                resolution['issues'].append(core.issue('policy_denied', 'ops', 'Krita không dựng được phương án. Kiểm tra loại layer, định dạng ảnh và bảng lệnh.', self.base + '/commands.txt'))
                return resolution, None
            return resolution, (images, [cmd for cmd in plan['operations'] if cmd['op'] == 'text'])
        resolution, rendered = self.dispatch(work)
        if rendered is None:
            return 422, {'resolution': resolution}
        images, text_commands = rendered
        preview_id = secrets.token_hex(16)
        with self.lock:
            self.previews = {k: v for k, v in self.previews.items() if v['until'] > time.monotonic()}
            if len(self.previews) >= 16:
                del self.previews[next(iter(self.previews))]
            self.previews[preview_id] = {'request': copy.deepcopy(data), 'resolution': resolution,
                                         'images': images, 'session': session, 'until': time.monotonic() + 600}
        return 200, {'preview': preview_id, 'resolution': resolution,
                     'text_commands': text_commands,
                     'images': {side: self.base + '/p/' + preview_id + '/' + side + '.png' for side in ('before', 'after')}}

    def commit(self, data, key, session):
        # INV-4/INV-6: prepare is not consent; only this same-origin POST publishes.
        if not re.fullmatch(r'[A-Za-z0-9_-]{16,100}', key):
            return 400, {'message': 'Cần Idempotency-Key từ trang xem trước.'}
        if not {'preview', 'seen_version'} <= set(data) or set(data) - {'preview', 'seen_version', 'text'} or not all(isinstance(v, str) for v in data.values()):
            return 400, {'message': 'Thiếu phương án hoặc phiên bản đã xem.'}
        key_hash = hashlib.sha256(key.encode()).hexdigest()
        fingerprint = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()

        def work():
            # Serialized on the Krita main thread, including duplicate detection.
            with self.lock:
                if not self.active:
                    return 410, {'message': 'LAP đã tắt. Bật lại rồi xem trước lại.'}
                existing = self.keys.get(key_hash)
                if existing:
                    if existing['fingerprint'] != fingerprint:
                        return 409, {'message': 'Khóa này đã dùng cho một phương án khác.'}
                    return 200, {'id': existing['id'], 'receipt_url': self.base + '/r/' + existing['id']}
                preview = self.previews.get(data['preview'])
                if not preview or preview['until'] <= time.monotonic() or not hmac.compare_digest(preview['session'], session):
                    return 410, {'message': 'Bản xem trước đã hết hạn. Hãy xem trước lại.'}
                if len(self.keys) >= 10000:
                    return 429, {'message': 'Đã đạt giới hạn biên nhận của bản thử nghiệm.'}
                request = preview['request']
                text = data.get('text', '')
                if len(text) > self.config['limits']['text_length']:
                    return 413, {'message': 'Nội dung chữ quá dài.'}
                resolution, plan = self.evaluate(request['path'], request.get('query', ''), text)
                # INV-3/C-08: recompute source pixels AND the complete proposed content.
                if resolution['status'] != 'ready' or resolution['version'] != data['seen_version'] or data['seen_version'] != preview['resolution']['version']:
                    resolution['status'] = 'needs_input'
                    resolution['issues'].append(core.issue('changed', 'seen_version', 'Tài liệu hoặc phương án đã đổi. Hãy xem trước và xác nhận lại.', resolution['canonical_url']))
                    return 409, {'resolution': resolution, 'message': 'Cần xem trước lại.'}
                receipt_id = secrets.token_hex(16)
                receipt = {'lap': '1.0', 'id': receipt_id, 'action': resolution['action'], 'state': 'executing',
                           'history': [{'state': 'executing', 'at': now()}],
                           'links': {'self': self.base + '/r/' + receipt_id}}
                self.receipts[receipt_id] = receipt
                self.keys[key_hash] = {'id': receipt_id, 'fingerprint': fingerprint}
                # INV-6/SEC-3: write the key BEFORE opening the document. If the
                # process crashes between the native effect and final journal,
                # a retry returns the pending receipt instead of repeating it.
                self._save()
                try:
                    result = self.backend.render(plan, publish=True)
                except (ValueError, RuntimeError):
                    receipt['state'] = 'failed'
                    receipt['history'].append({'state': 'failed', 'at': now()})
                    self._save()
                    return 422, {'message': 'Krita không mở được kết quả; bản gốc được giữ nguyên.', 'receipt_url': receipt['links']['self']}
                receipt.update(state='done', result=result)
                receipt['history'].append({'state': 'done', 'at': now()})
                self._save()
                return 201, {'id': receipt_id, 'receipt_url': self.base + '/r/' + receipt_id}
        return self.dispatch(work)

    def documents_text(self):
        docs = self.dispatch(self.backend.documents)
        lines = ['Computed: ' + now(), '# Shared documents',
                 'Only documents explicitly shared in Krita are listed. No file paths or original layer names.']
        for doc in docs:
            lines += [json.dumps(doc, ensure_ascii=False), self.base + '/document?id=' + doc['id'],
                      self.base + '/document/' + doc['id'] + '.png',
                      core.link(self.base, '/edit', {'id': doc['id'], 'ops': 'layer:accent;ellipse:80/80/160/160,color=coral'})]
        if not docs:
            lines.append('No documents shared. In Krita: Tools > Scripts > LAP · Chia sẻ tài liệu đang mở.')
        return '\n'.join(lines) + '\n'


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, provider, port):
        self.provider = provider
        super().__init__(('127.0.0.1', port), Handler)


class Handler(BaseHTTPRequestHandler):
    server_version = 'LAPKrita/0.1'

    def log_message(self, *args):
        # INV-2: no request URLs, drawing text or filenames in access logs.
        pass

    def _send(self, status, body, content_type='application/json; charset=utf-8', headers=None):
        if isinstance(body, dict):
            body = json.dumps(body, ensure_ascii=False).encode('utf-8')
        elif isinstance(body, str):
            body = body.encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-cache, no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Robots-Tag', 'noindex')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != 'HEAD':
            try:
                self.wfile.write(body)
            except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
                pass

    def _allowed(self):
        # Loopback + exact Host additionally prevents browser DNS rebinding.
        expected = urlsplit(self.server.provider.base).netloc
        if self.headers.get('Host') != expected:
            self._send(421, {'message': 'Host không hợp lệ.'})
            return False
        if self.headers.get('Sec-Fetch-Site') == 'cross-site' and self.headers.get('Sec-Fetch-Mode') != 'navigate':
            self._send(403, {'message': 'Không cho nhúng dữ liệu từ trang khác.'})
            return False
        if not self.server.provider.allowed_rate(self.command, 180 if self.command in ('GET', 'HEAD') else 60):
            self._send(429, {'message': 'Quá nhiều yêu cầu. Thử lại sau một phút.'})
            return False
        return True

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self._allowed():
            return
        try:
            self._get()
        except (ValueError, RuntimeError, TimeoutError):
            self._send(503, {'message': 'Krita đang bận hoặc dữ liệu chưa sẵn sàng. Thử lại sau.'})

    def _get(self):
        app = self.server.provider
        url = urlsplit(self.path)
        path = url.path
        wants_json = core.parse_qs(url.query).get('lap') == ['json'] or 'application/vnd.lap+json' in self.headers.get('Accept', '')
        session = app.session(self.headers.get('Cookie'))
        if path == '/.well-known/lap.json':
            return self._send(200, core.manifest(app.base, app.config))
        if path in ('/llms.txt', '/commands.txt', '/documents.txt', '/robots.txt'):
            if path == '/documents.txt':
                body = app.documents_text()
            elif path == '/robots.txt':
                body = 'User-agent: *\nAllow: /.well-known/\nAllow: /llms.txt\nAllow: /create\nAllow: /edit\nDisallow: /p/\nDisallow: /r/\n'
            else:
                body = core.guide(app.base, app.config)
            return self._send(200, body, 'text/plain; charset=utf-8')
        if path in ('/style.css', '/app.js'):
            file = Path(__file__).parent / 'static' / path[1:]
            return self._send(200, file.read_bytes(), 'text/css; charset=utf-8' if path.endswith('css') else 'text/javascript; charset=utf-8')
        if path == '/' or path in ('/create', '/edit', '/document'):
            if path != '/':
                result, _ = app.dispatch(lambda: app.evaluate(path, url.query))
                if wants_json:
                    return self._send(200, result)
                if path == '/document':
                    return self._send(200, pages.documents_page(app.base, result, app.config), 'text/html; charset=utf-8')
            session = session or app.new_session()
            cookie = 'lap_session=' + session + '; Path=/; HttpOnly; SameSite=Strict'
            return self._send(200, pages.home(app.base, path, url.query, app.csrf(session), app.config), 'text/html; charset=utf-8', {'Set-Cookie': cookie})
        image_match = re.fullmatch(r'/image/(create|edit)/(before|after)\.png', path)
        if image_match:
            def image_work():
                result, plan = app.evaluate('/' + image_match[1], url.query)
                if result['status'] != 'ready':
                    return None
                return app.backend.render(plan)[0 if image_match[2] == 'before' else 1]
            image = app.dispatch(image_work)
            return self._send(200, image, 'image/png') if image else self._send(422, {'message': 'Sửa phương án trước khi lấy ảnh.'})
        shared_match = re.fullmatch(r'/document/(d-[a-f0-9]{12})\.png', path)
        if shared_match:
            return self._send(200, app.dispatch(lambda: app.backend.source_image(shared_match[1])), 'image/png')
        match = re.fullmatch(r'/p/([a-f0-9]{32})/(before|after)\.png', path)
        if match:
            with app.lock:
                preview = app.previews.get(match[1])
                if not preview or preview['until'] < time.monotonic() or preview['session'] != session:
                    return self._send(404, {'message': 'Không có bản xem trước trong phiên này.'})
                image = preview['images'][0 if match[2] == 'before' else 1]
            return self._send(200, image, 'image/png')
        match = re.fullmatch(r'/r/([a-f0-9]{32})', path)
        if match:
            receipt = app.receipts.get(match[1])
            if not receipt:
                return self._send(404, {'message': 'Không tìm thấy biên nhận.'})
            if wants_json:
                return self._send(200, receipt)
            return self._send(200, pages.receipt_page(receipt), 'text/html; charset=utf-8')
        if path in ('/commit', '/preview'):
            return self._send(405, {'message': 'Thao tác này cần POST.'}, headers={'Allow': 'POST'})
        return self._send(404, {'message': 'Không có đường dẫn này.'})

    def do_POST(self):
        if not self._allowed():
            return
        app = self.server.provider
        session = app.session(self.headers.get('Cookie'))
        # SEC-2/INV-4: browser confirmation requires both same origin and page CSRF.
        csrf = self.headers.get('X-LAP-CSRF', '')
        if self.headers.get('Origin') != app.base or not session or not re.fullmatch('[a-f0-9]{64}', csrf) or not hmac.compare_digest(csrf, app.csrf(session)):
            return self._send(403, {'message': 'Xác nhận phải đến từ trang xem trước trên máy này.'})
        if self.headers.get('Transfer-Encoding') or self.headers.get_content_type() != 'application/json':
            return self._send(415, {'message': 'Cần JSON.'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 1 <= size <= 65536:
                return self._send(413, {'message': 'Phương án quá lớn.'})
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError()
        except (ValueError, UnicodeDecodeError):
            return self._send(400, {'message': 'JSON không hợp lệ.'})
        path = urlsplit(self.path).path
        try:
            if path == '/preview':
                status, body = app.prepare(data, session)
            elif path == '/commit':
                status, body = app.commit(data, self.headers.get('Idempotency-Key', ''), session)
            else:
                return self._send(404, {'message': 'Không có đường dẫn này.'})
            self._send(status, body)
        except TimeoutError:
            self._send(503, {'message': 'Krita đang bận. Nếu đã bấm áp dụng, thử lại với cùng khóa để nhận biên nhận.'})
        except (ValueError, RuntimeError):
            self._send(422, {'message': 'Krita không xử lý được phương án.'})

    def do_OPTIONS(self):
        self._send(405, {'message': 'Không hỗ trợ truy cập từ nguồn khác.'})
