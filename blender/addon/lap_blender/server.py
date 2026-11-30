"""LAP for Blender: a LAP provider on 127.0.0.1, inside Blender.

GET  /                      home: status, how to use, the scene for an AI
GET  /llms.txt              agent guide (generated from ops.json) plus the current scene
GET  /.well-known/lap.json  manifest
GET  /scene.txt             read action scene.read (R0)
GET  /edit?ops=...          resolve scene.edit (R1): steps, issues with fixes, preview images; lap=json for agents
GET  /preview/KEY/after.png rendered by a background Blender from a copy of the scene
POST /apply                 commit: same origin, one-time token from the preview page, scene unchanged (INV-3)
GET  /r/ID                  receipt;  POST /r/ID/undo takes the change back

Rules: GET never changes the scene (INV-1). bpy is only touched on the main thread (a timer drains a queue).
The server listens on 127.0.0.1 only and refuses other Host headers (DNS rebinding). Commits need the
page's token and a same-origin Origin header, so another website cannot apply anything.
"""
import hashlib
import hmac
import json
import os
import queue
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, urlsplit

import bpy

from . import build, engine, pages
from .preview import Previews

HERE = os.path.dirname(os.path.abspath(__file__))
GUIDE = os.path.join(HERE, 'guide.md')

# ---------------------------------------------------------------- main thread bridge
_queue = queue.Queue()


def call_main(fn, timeout=30):
    if threading.current_thread() is threading.main_thread():
        return fn()
    done, box = threading.Event(), {}
    _queue.put((fn, done, box))
    if not done.wait(timeout):
        raise TimeoutError('Blender is busy (a render or a dialog may be open).')
    if 'error' in box:
        raise box['error']
    return box['value']


def pump():
    """Run queued work on the main thread. Registered as a timer by the add-on; tests call it in a loop."""
    while True:
        try:
            fn, done, box = _queue.get_nowait()
        except queue.Empty:
            return
        try:
            box['value'] = fn()
        except Exception as exc:  # handed back to the waiting request
            box['error'] = exc
        finally:
            done.set()


def _timer():
    pump()
    return 0.05


# ---------------------------------------------------------------- state
class State:
    def __init__(self, port):
        self.port = port
        self.secret = secrets.token_bytes(32)
        self.jobs = {}
        self.receipts = {}
        self.order = []
        self.previews = Previews(call_main)
        self.httpd = None
        self.thread = None
        self.error = ''

    @property
    def base(self):
        return f'http://127.0.0.1:{self.port}'

    def sign(self, text):
        return hmac.new(self.secret, text.encode('utf-8'), hashlib.sha256).hexdigest()[:32]


STATE = None


def _scene():
    return bpy.context.scene or bpy.data.scenes[0]


def _snapshot():
    scene = _scene()
    scene.view_layers[0].update()  # fresh world matrices; evaluates, changes nothing
    return {'snap': engine.snapshot(scene), 'hash': engine.scene_hash(scene), 'scene': scene.name,
            'summary': engine.summary(scene), 'objects': len(scene.objects), 'version': bpy.app.version_string}


def resolve(qs, lang):
    """Everything the preview page and the JSON resolution show. Reads the scene, changes nothing."""
    ops = (qs.get('ops') or [''])[0]
    new = (qs.get('scene') or [''])[0].strip().lower() == 'new'
    title = engine.clean_name((qs.get('title') or [''])[0])[:60]
    info = call_main(_snapshot)
    snap = {'objects': {}, 'camera': ''} if new else info['snap']
    issues = engine.Issues()
    if not ops.strip():
        issues.add('missing_param', 0, 'ops', '', 'The link has no ops= steps.', 'Link chưa có bước nào (ops=).')
    steps, issues, fixed = engine.validate(ops, snap, issues)
    key = hashlib.sha256('\n'.join([info['hash'], ops, str(new), title]).encode('utf-8')).hexdigest()[:20]
    STATE.jobs[key] = {'ops': ops, 'new': new, 'title': title, 'hash': info['hash'], 'created': time.time()}
    status = 'needs_input' if issues.errors else ('invalid' if not steps else 'ready')
    fix_url = None
    if fixed is not None:
        fix_url = f"/edit?ops={quote(fixed, safe='/:,=;')}" + ('&scene=new' if new else '') + (f'&title={quote(title)}' if title else '')
    return {
        'key': key, 'ops': ops, 'new': new, 'title': title, 'status': status, 'steps': steps, 'issues': issues,
        'fix_url': fix_url, 'hash': info['hash'], 'scene': info['scene'], 'token': STATE.sign('apply:' + key),
    }


def resolution_json(r, lang):
    return {
        'lap': '1.0', 'action': 'scene.edit', 'status': r['status'], 'risk': 'R1',
        'summary': f"{len(r['steps'])} steps for Blender scene \"{r['scene'] if not r['new'] else r['title'] or 'new scene'}\"",
        'steps': [{'n': s['n'], 'op': s['op'], 'text': engine.describe(s, 'en')} for s in r['steps']],
        'issues': [{'code': i['code'], 'step': i['step'], 'param': i['param'], 'value': i['value'], 'severity': i['severity'],
                    'message': i['message']['en'], **({'fix': i['fix']} if 'fix' in i else {})} for i in r['issues']],
        **({'fixed_url': STATE.base + r['fix_url']} if r['fix_url'] else {}),
        'preview': {'after': f"{STATE.base}/preview/{r['key']}/after.png", **({} if r['new'] else {'before': f"{STATE.base}/preview/{r['key']}/before.png"})},
        'version': r['hash'],
        'commit': {'by': 'the person, with the Apply button on this page', 'agents': 'never commit; give the person this link'},
    }


def manifest(base):
    return {
        'lap': '1.0',
        'updated': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'provider': {'name': 'LAP for Blender', 'url': base + '/', 'description': 'Change the Blender scene open on this computer with one link: preview, then apply.', 'locale': 'en'},
        'docs': {'llms_txt': base + '/llms.txt', 'human': 'https://linkactionprotocol.com/blender'},
        'rules': ['Opening a link never changes the scene.', 'The person applies each change on the preview page and can undo it.', 'Links carry declared operations only, never code.'],
        'actions': [
            {'id': 'scene.read', 'kind': 'read', 'risk': 'R0', 'summary': 'The open scene as text: object names, positions, sizes.',
             'url_template': base + '/scene.txt', 'examples': [{'utterance': 'What is in my scene?', 'url': base + '/scene.txt'}]},
            {'id': 'scene.edit', 'kind': 'propose', 'risk': 'R1', 'summary': 'Add, move, restyle, light and frame objects; the person previews and applies.',
             'url_template': base + '/edit{?ops,scene,title}',
             'params': {'ops': {'type': 'string', 'required': True, 'description': 'Steps separated by ";", see llms.txt.'},
                        'scene': {'type': 'enum', 'enum': ['new'], 'description': 'Build in a new scene instead of the open one.'},
                        'title': {'type': 'string', 'description': 'Name of the change or of the new scene.'}},
             'resolve': {'json': True}, 'commit': {'consent': 'interactive'}, 'receipt': {'url_template': base + '/r/{id}'},
             'examples': [{'utterance': 'Put a walnut desk with a laptop in the middle', 'url': base + '/edit?ops=' + quote(engine.OPS['add']['example'] + ';add:laptop,at=0/0/0.75', safe='/:,=;')}]},
        ],
    }


def guide_text(base, with_scene=True):
    try:
        with open(GUIDE, encoding='utf-8') as f:
            text = f.read().replace('{BASE}', base)
    except OSError:
        text = f'# LAP for Blender\n\nGuide missing. Manifest: {base}/.well-known/lap.json\n'
    if with_scene:
        info = call_main(_snapshot)
        text += '\n## The scene open right now\n\n' + info['summary'] + '\n'
    return text


# ---------------------------------------------------------------- apply and undo (main thread)
def _apply(job, key):
    scene = _scene()
    # INV-3: the scene must still be the one the preview was made from (a new scene starts empty anyway).
    if not job['new'] and engine.scene_hash(scene) != job['hash']:
        return {'stale': True}
    prev_scene = scene.name
    if job['new']:
        scene = build.new_scene(job['title'] or 'LAP scene')
        _show_scene(scene)
    steps, issues, _ = engine.validate(job['ops'], engine.snapshot(scene))
    if issues.errors or not steps:
        return {'invalid': True}
    rec = build.apply(scene, steps)
    if job['new']:
        rec['new_scene'] = (scene.name, prev_scene)
    _undo_push('LAP: ' + (job['title'] or f'{len(steps)} steps'))
    _redraw()
    rid = secrets.token_hex(6)
    STATE.receipts[rid] = {'id': rid, 'key': key, 'title': job['title'], 'steps': [engine.describe(s, 'vi') for s in steps],
                           'steps_en': [engine.describe(s, 'en') for s in steps], 'record': rec, 'status': 'applied',
                           'at': time.time(), 'scene': scene.name, 'ops': job['ops'], 'new': job['new']}
    STATE.order.insert(0, rid)
    del STATE.order[30:]
    return {'id': rid}


def undo_receipt(rid):
    r = STATE.receipts.get(rid)
    if not r or r['status'] != 'applied':
        return []
    missed = build.undo(r['record'])
    ns = r['record'].get('new_scene')
    if ns:
        new, prev = ns
        back = bpy.data.scenes.get(prev)
        if back:
            _show_scene(back)
        sc = bpy.data.scenes.get(new)
        if sc and len(bpy.data.scenes) > 1:
            bpy.data.scenes.remove(sc)
    r['status'] = 'undone'
    r['missed'] = missed
    _undo_push('LAP: undo')
    _redraw()
    return missed


def _show_scene(scene):
    try:
        for w in bpy.context.window_manager.windows:
            w.scene = scene
    except (AttributeError, RuntimeError):
        pass


def _undo_push(message):
    try:
        wm = bpy.context.window_manager
        if wm and wm.windows:
            with bpy.context.temp_override(window=wm.windows[0]):
                bpy.ops.ed.undo_push(message=message)
    except Exception:
        pass


def _redraw():
    try:
        for w in bpy.context.window_manager.windows:
            for area in w.screen.areas:
                area.tag_redraw()
    except Exception:
        pass


# ---------------------------------------------------------------- HTTP
SECURITY = {
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    # same-origin, not no-referrer: with no-referrer browsers send "Origin: null" on the Apply form.
    'Referrer-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
}
STATIC = {'lap.css': 'text/css; charset=utf-8', 'lap.js': 'text/javascript; charset=utf-8', 'icon.svg': 'image/svg+xml'}


class Handler(BaseHTTPRequestHandler):
    server_version = 'LAP-for-Blender'
    protocol_version = 'HTTP/1.1'

    def log_message(self, fmt, *args):
        pass

    # -- helpers
    def _send(self, status, body, ctype='text/html; charset=utf-8', headers=None):
        data = body if isinstance(body, bytes) else body.encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        for k, v in SECURITY.items():
            self.send_header(k, v)
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(data)

    def _redirect(self, where):
        self._send(303, '', headers={'Location': where})

    def _lang(self, qs):
        q = (qs.get('lang') or [''])[0]
        if q in ('vi', 'en'):
            return q
        return 'vi' if (self.headers.get('Accept-Language') or '').lower().startswith('vi') else 'en'

    def _host_ok(self):
        host = (self.headers.get('Host') or '').lower()
        return host in (f'127.0.0.1:{STATE.port}', f'localhost:{STATE.port}')

    def _same_origin(self):
        """The request comes from this server's own page. Browsers set Origin and Sec-Fetch-Site themselves;
        pages cannot change them, so another website cannot apply anything."""
        origin = (self.headers.get('Origin') or '').lower()
        if origin in (f'http://127.0.0.1:{STATE.port}', f'http://localhost:{STATE.port}'):
            return True
        return origin in ('', 'null') and (self.headers.get('Sec-Fetch-Site') or '').lower() == 'same-origin'

    def _form(self):
        n = min(int(self.headers.get('Content-Length') or 0), 20000)
        return parse_qs(self.rfile.read(n).decode('utf-8', 'replace'))

    # -- routes
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self._host_ok():
            return self._send(421, 'Wrong host. Open this page at http://127.0.0.1:%d/' % STATE.port, 'text/plain; charset=utf-8')
        url = urlsplit(self.path)
        qs = parse_qs(url.query, keep_blank_values=True)
        lang = self._lang(qs)
        path = url.path
        try:
            if path == '/':
                info = call_main(_snapshot)
                return self._send(200, pages.home(lang, STATE, info))
            if path == '/llms.txt':
                return self._send(200, guide_text(STATE.base), 'text/plain; charset=utf-8')
            if path == '/.well-known/lap.json':
                return self._send(200, json.dumps(manifest(STATE.base), ensure_ascii=False, indent=2), 'application/json')
            if path == '/scene.txt':
                info = call_main(_snapshot)
                return self._send(200, info['summary'] + f"\n\nUpdated: {time.strftime('%Y-%m-%d %H:%M:%S')}\n", 'text/plain; charset=utf-8')
            if path == '/edit':
                r = resolve(qs, lang)
                if (qs.get('lap') or [''])[0] == 'json' or 'application/vnd.lap+json' in (self.headers.get('Accept') or ''):
                    return self._send(200, json.dumps(resolution_json(r, lang), ensure_ascii=False, indent=2), 'application/json')
                return self._send(200, pages.edit(lang, STATE, r))
            if path.startswith('/preview/'):
                parts = path.split('/')
                if len(parts) != 4 or parts[3] not in ('after.png', 'before.png') or parts[2] not in STATE.jobs:
                    return self._send(404, 'Not found', 'text/plain')
                key, which = parts[2], parts[3][:-4]
                res = STATE.previews.get(key, STATE.jobs[key])
                p = STATE.previews.path(key, which)
                if res.get('ok') and os.path.exists(p):
                    with open(p, 'rb') as f:
                        return self._send(200, f.read(), 'image/png', {'X-LAP-Temp-Light': '1' if res.get('temp_light') else '0'})
                return self._send(503, res.get('error') or 'No image', 'text/plain; charset=utf-8')
            if path.startswith('/r/'):
                r = STATE.receipts.get(path[3:])
                if not r:
                    return self._send(404, pages.message(lang, 'not_found'))
                if (qs.get('lap') or [''])[0] == 'json':
                    return self._send(200, json.dumps({'lap': '1.0', 'id': r['id'], 'action': 'scene.edit',
                                                       'state': 'done' if r['status'] == 'applied' else 'undone',
                                                       'steps': r['steps_en'], 'scene': r['scene']}, ensure_ascii=False), 'application/json')
                return self._send(200, pages.receipt(lang, STATE, r))
            if path.startswith('/static/') and path[8:] in STATIC:
                with open(os.path.join(HERE, 'static', path[8:]), 'rb') as f:
                    return self._send(200, f.read(), STATIC[path[8:]])
            return self._send(404, pages.message(lang, 'not_found'))
        except TimeoutError:
            return self._send(503, pages.message(lang, 'busy'))

    def do_POST(self):
        if not self._host_ok():
            return self._send(421, 'Wrong host', 'text/plain')
        url = urlsplit(self.path)
        lang = self._lang(parse_qs(url.query))
        if not self._same_origin():
            return self._send(403, pages.message(lang, 'origin'))
        form = self._form()
        try:
            if url.path == '/apply':
                key = (form.get('key') or [''])[0]
                token = (form.get('token') or [''])[0]
                job = STATE.jobs.get(key)
                if not job or not hmac.compare_digest(token, STATE.sign('apply:' + key)):
                    return self._send(403, pages.message(lang, 'token'))
                if job.get('receipt'):  # same click twice: same receipt (idempotent)
                    return self._redirect(f"/r/{job['receipt']}?lang={lang}")
                if time.time() - job['created'] > 1800:
                    return self._send(409, pages.message(lang, 'expired', job))
                out = call_main(lambda: _apply(job, key))
                if out.get('stale') or out.get('invalid'):
                    return self._send(409, pages.message(lang, 'stale', job))
                job['receipt'] = out['id']
                return self._redirect(f"/r/{out['id']}?lang={lang}")
            if url.path.startswith('/r/') and url.path.endswith('/undo'):
                rid = url.path[3:-5]
                token = (form.get('token') or [''])[0]
                if rid not in STATE.receipts or not hmac.compare_digest(token, STATE.sign('undo:' + rid)):
                    return self._send(403, pages.message(lang, 'token'))
                call_main(lambda: undo_receipt(rid))
                return self._redirect(f'/r/{rid}?lang={lang}')
            return self._send(404, pages.message(lang, 'not_found'))
        except TimeoutError:
            return self._send(503, pages.message(lang, 'busy'))


# ---------------------------------------------------------------- lifecycle
def start(port=8795, engine_name='CYCLES', samples=24, register_timer=True):
    global STATE
    if STATE and STATE.httpd:
        return STATE
    STATE = State(port)
    STATE.previews.settings.update({'engine': engine_name, 'samples': samples})
    try:
        STATE.httpd = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    except OSError as exc:
        STATE.error = f'Port {port} is busy ({exc.strerror}). Is another Blender running LAP?'
        return STATE
    STATE.httpd.daemon_threads = True
    STATE.thread = threading.Thread(target=STATE.httpd.serve_forever, name='lap-blender', daemon=True)
    STATE.thread.start()
    if register_timer and not bpy.app.timers.is_registered(_timer):
        bpy.app.timers.register(_timer, first_interval=0.05, persistent=True)
    return STATE


def stop():
    global STATE
    if STATE and STATE.httpd:
        STATE.httpd.shutdown()
        STATE.httpd.server_close()
        STATE.previews.close()
    if bpy.app.timers.is_registered(_timer):
        bpy.app.timers.unregister(_timer)
    STATE = None


def running():
    return bool(STATE and STATE.httpd)
