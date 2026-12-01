"""LAP for Blender: a LAP provider on 127.0.0.1, inside Blender.

Read (R0, never change the scene):
  GET /llms.txt  /.well-known/lap.json  /scene.txt  /object/NAME.txt  /props.txt?target=&path=
  GET /view.png?from=&target=&res=&samples=   a render of a copy of the scene
  GET /assets.txt?type=&q=                     Poly Haven search
Change (scene.edit, R1):
  GET  /edit?ops=...[&code=...]  preview: steps, issues with fixes, before/after renders; &lap=json for agents
  POST /apply                    the person's click on the preview page (same origin + the page's token), or
                                 an agent holding a grant the person created in Blender (Authorization: Bearer)
  GET  /r/ID, POST /r/ID/undo    receipts

Rules: GET never changes the scene (INV-1); code never runs on preview, only on Apply and only with the
person's permission. bpy is only touched on the main thread (a timer drains a queue). 127.0.0.1 only, Host
checked (DNS rebinding). Apply re-checks the scene (INV-3). A grant is time-boxed, counted and revocable.
"""
import contextlib
import hashlib
import hmac
import io
import json
import math
import os
import queue
import secrets
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlsplit

import bpy

from . import build, engine, extra, pages
from .preview import Previews

HERE = os.path.dirname(os.path.abspath(__file__))
GUIDE = os.path.join(HERE, 'guide.md')

# ---------------------------------------------------------------- main thread bridge
_queue = queue.Queue()


def call_main(fn, timeout=60):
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
        self.grant = None          # {'key', 'until', 'left', 'code', 'delete', 'applies'}
        self.code_until = 0.0      # code from links applied on the page, allowed until this time
        self.assets = {}

    @property
    def base(self):
        return f'http://127.0.0.1:{self.port}'

    def sign(self, text):
        return hmac.new(self.secret, text.encode('utf-8'), hashlib.sha256).hexdigest()[:32]

    def grant_live(self):
        g = self.grant
        return bool(g and g['until'] > time.time() and g['left'] > 0)

    def code_ok_on_page(self):
        return self.code_until > time.time()


STATE = None


def create_grant(minutes=15, applies=30, code=False, delete=False):
    """The person lets an agent on this computer apply changes without clicking, within limits."""
    STATE.grant = {'key': secrets.token_urlsafe(24), 'until': time.time() + minutes * 60, 'left': int(applies),
                   'applies': int(applies), 'code': bool(code), 'delete': bool(delete), 'created': time.time()}
    return STATE.grant


def revoke_grant():
    if STATE:
        STATE.grant = None


def allow_code(minutes=15):
    STATE.code_until = time.time() + minutes * 60 if minutes else 0.0


def _scene():
    return bpy.context.scene or bpy.data.scenes[0]


def _snapshot():
    scene = _scene()
    scene.view_layers[0].update()  # fresh world matrices; evaluates, changes nothing
    return {'snap': engine.snapshot(scene), 'hash': engine.scene_hash(scene), 'scene': scene.name,
            'summary': engine.summary(scene), 'objects': len(scene.objects), 'version': bpy.app.version_string}


def _check(ops, new):
    """Validate on the main thread, against the open scene's real types (or an empty new scene)."""
    info = _snapshot()
    if new:
        steps, issues, fixed = engine.validate(ops, {'objects': {}, 'camera': ''})
    else:
        steps, issues, fixed = engine.validate(ops, info['snap'], scene=_scene())
    return info, steps, issues, fixed


def resolve(qs, by='page'):
    """Everything the preview page and the JSON resolution show. Reads the scene, changes nothing."""
    ops = (qs.get('ops') or [''])[0]
    code = (qs.get('code') or [''])[0]
    new = (qs.get('scene') or [''])[0].strip().lower() == 'new'
    title = engine.clean_name((qs.get('title') or [''])[0])[:60]
    info, steps, issues, fixed = call_main(lambda: _check(ops, new))
    if not ops.strip() and not code.strip():
        issues.add('missing_param', 0, 'ops', '', 'The link has no ops= steps.', 'Link chưa có bước nào (ops=).')
    if code:
        if len(code) > engine.LIM['code_chars']:
            issues.add('too_long', 0, 'code', len(code), 'The code is too long.', 'Đoạn code quá dài.')
        allowed = STATE.grant_live() and STATE.grant['code'] if by == 'agent' else STATE.code_ok_on_page()
        if not allowed:
            issues.add('code_not_allowed', 0, 'code', '',
                       'Python code needs the person\'s permission: in Blender, LAP tab, "Allow code from links" (or a grant with code for an agent).',
                       'Code Python cần bạn cho phép: trong Blender, tab LAP, bấm "Allow code from links" (hoặc cấp quyền có code cho agent).')
    key = hashlib.sha256('\n'.join([info['hash'], ops, code, str(new), title]).encode('utf-8')).hexdigest()[:20]
    STATE.jobs[key] = {'ops': ops, 'code': code, 'new': new, 'title': title, 'hash': info['hash'], 'created': time.time()}
    status = 'needs_input' if issues.errors else ('invalid' if not steps and not code else 'ready')
    fix_url = None
    if fixed is not None:
        fix_url = f"/edit?ops={quote(fixed, safe='/:,=;|')}" + ('&scene=new' if new else '') + (f'&title={quote(title)}' if title else '')
    return {
        'key': key, 'ops': ops, 'code': code, 'new': new, 'title': title, 'status': status, 'steps': steps, 'issues': issues,
        'fix_url': fix_url, 'hash': info['hash'], 'scene': info['scene'], 'token': STATE.sign('apply:' + key),
    }


def resolution_json(r):
    return {
        'lap': '1.0', 'action': 'scene.edit', 'status': r['status'], 'risk': 'R1',
        'summary': f"{len(r['steps'])} steps" + (' and Python code' if r['code'] else '') + f" for Blender scene \"{r['scene'] if not r['new'] else r['title'] or 'new scene'}\"",
        'steps': [{'n': s['n'], 'op': s['op'], 'text': engine.describe(s, 'en')} for s in r['steps']],
        'issues': [{'code': i['code'], 'step': i['step'], 'param': i['param'], 'value': i['value'], 'severity': i['severity'],
                    'message': i['message']['en'], **({'fix': i['fix']} if 'fix' in i else {})} for i in r['issues']],
        **({'fixed_url': STATE.base + r['fix_url']} if r['fix_url'] else {}),
        **({'code': {'chars': len(r['code']), 'runs': 'only on Apply, never in the preview images'}} if r['code'] else {}),
        'preview': {'after': f"{STATE.base}/preview/{r['key']}/after.png", **({} if r['new'] else {'before': f"{STATE.base}/preview/{r['key']}/before.png"})},
        'version': r['hash'],
        'commit': {'by': 'the person, with the Apply button on this page; or an agent holding a grant (POST /apply, Authorization: Bearer)',
                   'agents': 'without a grant, give the person this link'},
    }


def manifest(base):
    return {
        'lap': '1.0',
        'updated': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'provider': {'name': 'LAP for Blender', 'url': base + '/', 'description': 'Change the Blender scene open on this computer with one link: preview, then apply.', 'locale': 'en'},
        'docs': {'llms_txt': base + '/llms.txt', 'human': 'https://linkactionprotocol.com/blender'},
        'rules': ['Opening a link never changes the scene.', 'The person applies each change on the preview page and can undo it, or grants an agent a time-boxed, counted, revocable right to apply.',
                  'Links carry declared operations; Python code runs only on Apply and only when the person allowed it.'],
        'actions': [
            {'id': 'scene.read', 'kind': 'read', 'risk': 'R0', 'summary': 'The open scene as text: object names, positions, sizes. Also /object/NAME.txt, /props.txt, /view.png, /assets.txt.',
             'url_template': base + '/scene.txt', 'examples': [{'utterance': 'What is in my scene?', 'url': base + '/scene.txt'}]},
            {'id': 'scene.edit', 'kind': 'propose', 'risk': 'R1', 'summary': 'Build and change anything in the scene; the person previews and applies.',
             'url_template': base + '/edit{?ops,code,scene,title}',
             'params': {'ops': {'type': 'string', 'required': True, 'description': 'Steps separated by ";", see llms.txt.'},
                        'code': {'type': 'string', 'description': 'Python for bpy; runs only on Apply, only with permission.'},
                        'scene': {'type': 'enum', 'enum': ['new'], 'description': 'Build in a new scene instead of the open one.'},
                        'title': {'type': 'string', 'description': 'Name of the change or of the new scene.'}},
             'resolve': {'json': True}, 'commit': {'consent': 'interactive', 'grant': 'local bearer key created by the person in Blender'},
             'receipt': {'url_template': base + '/r/{id}'},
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
def _run_code(code, scene):
    out = io.StringIO()
    import mathutils
    ns = {'bpy': bpy, 'scene': scene, 'math': math, 'mathutils': mathutils, 'Vector': mathutils.Vector, '__name__': '__lap__'}
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(code, '<lap code>', 'exec'), ns)
        return out.getvalue()[-8000:], None
    except Exception:
        return out.getvalue()[-4000:], traceback.format_exc()[-3000:]


def _apply(job, key, by='page', check_stale=True, grant=None):
    scene = _scene()
    # INV-3: the scene must still be the one the preview was made from (a new scene starts empty anyway).
    if check_stale and not job['new'] and engine.scene_hash(scene) != job['hash']:
        return {'stale': True}
    prev_scene = scene.name
    if job['new']:
        scene = build.new_scene(job['title'] or 'LAP scene')
        _show_scene(scene)
    steps, issues, fixed = engine.validate(job['ops'], engine.snapshot(scene), scene=scene)
    code = job.get('code') or ''
    code_ok = (grant and grant['code']) if by == 'agent' else STATE.code_ok_on_page()
    problems = [i['message']['en'] for i in issues.errors]
    if code and not code_ok:
        problems.append('Python code is not allowed right now.')
    if grant is not None and not grant['delete'] and any(s['op'] == 'delete' for s in steps):
        problems.append('This grant does not allow deleting objects.')
    if problems or (not steps and not code):
        if job['new']:
            _show_scene(bpy.data.scenes[prev_scene])
            bpy.data.scenes.remove(scene)
        return {'invalid': True, 'problems': problems, 'fixed': fixed}
    rec = build.apply(scene, steps)
    output, error = ('', None)
    if code:
        output, error = _run_code(code, scene)
    if job['new']:
        rec['new_scene'] = (scene.name, prev_scene)
    _undo_push('LAP: ' + (job['title'] or f'{len(steps)} steps'))
    _redraw()
    rid = secrets.token_hex(6)
    STATE.receipts[rid] = {'id': rid, 'key': key, 'title': job['title'], 'steps': [engine.describe(s, 'vi') for s in steps],
                           'steps_en': [engine.describe(s, 'en') for s in steps], 'record': rec, 'status': 'applied',
                           'at': time.time(), 'scene': scene.name, 'ops': job['ops'], 'new': job['new'], 'by': by,
                           'code': code, 'output': output, 'error': error, 'failed': rec.get('failed', [])}
    STATE.order.insert(0, rid)
    del STATE.order[50:]
    return {'id': rid}


def receipt_json(r):
    return {'lap': '1.0', 'id': r['id'], 'action': 'scene.edit', 'state': 'done' if r['status'] == 'applied' else 'undone',
            'by': r['by'], 'scene': r['scene'], 'steps': r['steps_en'],
            **({'failed': [{'step': n, 'error': e} for n, e in r['failed']]} if r['failed'] else {}),
            **({'output': r['output']} if r['output'] else {}), **({'error': r['error']} if r['error'] else {}),
            'undo': f"{STATE.base}/r/{r['id']}/undo" if not r['code'] else 'Python code: use Ctrl+Z in Blender',
            'receipt_url': f"{STATE.base}/r/{r['id']}"}


def undo_receipt(rid):
    r = STATE.receipts.get(rid)
    if not r or r['status'] != 'applied' or r['code']:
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


# ---------------------------------------------------------------- reads (main thread for bpy)
def _object_text(name):
    ob = _scene().objects.get(name)
    return extra.object_text(ob) if ob else None


def _props_text(target, path):
    root = extra.root_of(_scene(), target or 'scene')
    if root is None:
        return None
    if path:
        p = extra.norm_path(path)
        if extra.denied(p):
            return f'Paths with "{extra.denied(p)}" are not available.'
        try:
            owner = root.path_resolve(p)
        except ValueError:
            return f'"{path}" does not exist on {target}.'
        if not hasattr(owner, 'bl_rna'):
            return f'{target}.{path} = {extra._fmt_value(owner)}'
        return extra.props_text(owner, f'{target}.{p}')
    return extra.props_text(root, target or 'scene')


VIEWS = ('iso', 'camera', 'top', 'front', 'back', 'left', 'right')


# ---------------------------------------------------------------- HTTP
SECURITY = {
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    # same-origin, not no-referrer: with no-referrer browsers send "Origin: null" on the Apply form.
    'Referrer-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
}
STATIC = {'lap.css': 'text/css; charset=utf-8', 'lap.js': 'text/javascript; charset=utf-8', 'icon.svg': 'image/svg+xml'}
TEXT = 'text/plain; charset=utf-8'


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

    def _json(self, status, obj):
        return self._send(status, json.dumps(obj, ensure_ascii=False, indent=2), 'application/json')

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

    def _foreign_subresource(self):
        """Another website's <img>, fetch or iframe (not a person following a link). Such requests may not start
        renders or library searches: a page could otherwise keep Blender busy. Agents send no Sec-Fetch-* headers."""
        site = (self.headers.get('Sec-Fetch-Site') or '').lower()
        mode = (self.headers.get('Sec-Fetch-Mode') or '').lower()
        return site in ('cross-site', 'same-site') and mode != 'navigate'

    def _same_origin(self):
        """The request comes from this server's own page. Browsers set Origin and Sec-Fetch-Site themselves;
        pages cannot change them, so another website cannot apply anything."""
        origin = (self.headers.get('Origin') or '').lower()
        if origin in (f'http://127.0.0.1:{STATE.port}', f'http://localhost:{STATE.port}'):
            return True
        return origin in ('', 'null') and (self.headers.get('Sec-Fetch-Site') or '').lower() == 'same-origin'

    def _bearer(self):
        auth = self.headers.get('Authorization') or ''
        return auth[7:].strip() if auth.lower().startswith('bearer ') else None

    def _body(self):
        n = min(int(self.headers.get('Content-Length') or 0), engine.LIM['code_chars'] + engine.LIM['link_chars'] + 4000)
        raw = self.rfile.read(n).decode('utf-8', 'replace')
        if (self.headers.get('Content-Type') or '').startswith('application/json'):
            try:
                data = json.loads(raw or '{}')
                return {k: [str(v)] for k, v in data.items() if isinstance(v, (str, int, float))}
            except ValueError:
                return {}
        return parse_qs(raw)

    # -- routes
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self._host_ok():
            return self._send(421, 'Wrong host. Open this page at http://127.0.0.1:%d/' % STATE.port, TEXT)
        url = urlsplit(self.path)
        qs = parse_qs(url.query, keep_blank_values=True)
        lang = self._lang(qs)
        path = url.path
        q1 = lambda k, d='': (qs.get(k) or [d])[0]
        if path in ('/view.png', '/assets.txt', '/edit') or path.startswith('/preview/'):
            if self._foreign_subresource():
                return self._send(403, 'Open this link directly; other websites may not load it.', TEXT)
        try:
            if path == '/':
                info = call_main(_snapshot)
                return self._send(200, pages.home(lang, STATE, info))
            if path == '/llms.txt':
                return self._send(200, guide_text(STATE.base), TEXT)
            if path == '/.well-known/lap.json':
                return self._json(200, manifest(STATE.base))
            if path == '/scene.txt':
                info = call_main(_snapshot)
                return self._send(200, info['summary'] + f"\n\nDetails: /object/NAME.txt · Updated: {time.strftime('%Y-%m-%d %H:%M:%S')}\n", TEXT)
            if path.startswith('/object/') and path.endswith('.txt'):
                text = call_main(lambda: _object_text(unquote(path[8:-4])))
                return self._send(200 if text else 404, text or 'No such object. See /scene.txt for names.', TEXT)
            if path == '/props.txt':
                text = call_main(lambda: _props_text(q1('target', 'scene'), q1('path')))
                return self._send(200 if text else 404, text or 'No such target. Use an object name, scene or world.', TEXT)
            if path == '/assets.txt':
                kind, q = q1('type', 'models'), q1('q')[:60]
                key = f'{kind}:{engine.fold(q)}'
                hit = STATE.assets.get(key)
                if not hit or time.time() - hit[0] > 600:
                    hit = (time.time(), extra.search_assets(kind, q))
                    STATE.assets[key] = hit
                return self._send(200, hit[1], TEXT)
            if path == '/view.png':
                view = q1('from', 'iso').lower()
                if view not in VIEWS:
                    return self._send(400, f'from= is one of {", ".join(VIEWS)}', TEXT)
                res = q1('res', '640x400').lower().split('x')
                try:
                    w, h = max(64, min(int(res[0]), 1920)), max(64, min(int(res[1]), 1920))
                    samples = max(1, min(int(q1('samples', '0') or 0), 512))
                except (ValueError, IndexError):
                    return self._send(400, 'res=WxH, samples=N', TEXT)
                info = call_main(_snapshot)
                target = q1('target')
                key = 'v' + hashlib.sha256('\n'.join([info['hash'], view, target, str(w), str(h), str(samples)]).encode()).hexdigest()[:20]
                job = {'ops': '', 'code': '', 'new': False, 'title': '', 'hash': info['hash'],
                       'extra': {'mode': 'view', 'view': view, 'target': target, 'width': w, 'height': h, **({'samples': samples} if samples else {})}}
                out = STATE.previews.get(key, job)
                p = STATE.previews.path(key, 'after')
                if out.get('ok') and os.path.exists(p):
                    with open(p, 'rb') as f:
                        return self._send(200, f.read(), 'image/png')
                return self._send(503, out.get('error') or 'No image', TEXT)
            if path == '/edit':
                r = resolve(qs)
                if q1('lap') == 'json' or 'application/vnd.lap+json' in (self.headers.get('Accept') or ''):
                    return self._json(200, resolution_json(r))
                return self._send(200, pages.edit(lang, STATE, r))
            if path.startswith('/preview/'):
                parts = path.split('/')
                if len(parts) != 4 or parts[3] not in ('after.png', 'before.png') or parts[2] not in STATE.jobs:
                    return self._send(404, 'Not found', TEXT)
                key, which = parts[2], parts[3][:-4]
                res = STATE.previews.get(key, STATE.jobs[key])
                p = STATE.previews.path(key, which)
                if res.get('ok') and os.path.exists(p):
                    with open(p, 'rb') as f:
                        return self._send(200, f.read(), 'image/png', {'X-LAP-Temp-Light': '1' if res.get('temp_light') else '0'})
                return self._send(503, res.get('error') or 'No image', TEXT)
            if path.startswith('/r/'):
                r = STATE.receipts.get(path[3:])
                if not r:
                    return self._send(404, pages.message(lang, 'not_found'))
                if q1('lap') == 'json':
                    return self._json(200, receipt_json(r))
                return self._send(200, pages.receipt(lang, STATE, r))
            if path.startswith('/static/') and path[8:] in STATIC:
                with open(os.path.join(HERE, 'static', path[8:]), 'rb') as f:
                    return self._send(200, f.read(), STATIC[path[8:]])
            return self._send(404, pages.message(lang, 'not_found'))
        except TimeoutError:
            return self._send(503, pages.message(lang, 'busy'))
        except OSError as exc:  # network trouble while searching assets
            return self._send(502, f'Could not reach the asset library: {exc}', TEXT)

    def do_POST(self):
        if not self._host_ok():
            return self._send(421, 'Wrong host', TEXT)
        url = urlsplit(self.path)
        lang = self._lang(parse_qs(url.query))
        key_given = self._bearer()
        if key_given is not None:
            return self._agent_post(url, key_given)
        if not self._same_origin():
            return self._send(403, pages.message(lang, 'origin'))
        form = self._body()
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

    def _agent_post(self, url, key_given):
        """An agent with a grant: apply directly, JSON in and out. Every use is counted and on a receipt."""
        g = STATE.grant
        if not g or not hmac.compare_digest(key_given, g['key']):
            return self._json(401, {'error': 'no_grant', 'message': 'No valid grant. Ask the person to create one in Blender (LAP tab).'})
        if g['until'] <= time.time() or g['left'] <= 0:
            return self._json(403, {'error': 'grant_used_up', 'message': 'The grant expired or has no applies left. Ask the person for a new one.'})
        form = self._body()
        try:
            if url.path == '/apply':
                qs = {k: v for k, v in form.items() if k in ('ops', 'code', 'scene', 'title')}
                r = resolve(qs, by='agent')
                job = STATE.jobs[r['key']]
                if r['status'] != 'ready':
                    return self._json(422, {'error': 'needs_input', **resolution_json(r)})
                out = call_main(lambda: _apply(job, r['key'], by='agent', check_stale=False, grant=g))
                if out.get('invalid'):
                    return self._json(422, {'error': 'invalid', 'problems': out.get('problems'), 'fixed_ops': out.get('fixed')})
                g['left'] -= 1
                return self._json(201, {**receipt_json(STATE.receipts[out['id']]), 'grant': {'applies_left': g['left'], 'minutes_left': round((g['until'] - time.time()) / 60, 1)}})
            if url.path.startswith('/r/') and url.path.endswith('/undo'):
                rid = url.path[3:-5]
                if rid not in STATE.receipts:
                    return self._json(404, {'error': 'not_found'})
                missed = call_main(lambda: undo_receipt(rid))
                return self._json(200, {**receipt_json(STATE.receipts[rid]), **({'missed': missed} if missed else {})})
            return self._json(404, {'error': 'not_found'})
        except TimeoutError:
            return self._json(503, {'error': 'busy', 'message': 'Blender is busy.'})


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
