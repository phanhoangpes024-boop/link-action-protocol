"""End-to-end test of the LAP server inside a real (background) Blender.

blender -b --factory-startup --python-exit-code 1 --python blender/tests/test_server.py  (LAP_TEST_CYCLES=1 renders with Cycles)

The main thread plays Blender's timer (server.pump); a client thread makes real HTTP requests.
"""
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request

import bpy

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'addon'))
from lap_blender import engine, server  # noqa: E402

PORT = 8797
BASE = f'http://127.0.0.1:{PORT}'
CYCLES = os.environ.get('LAP_TEST_CYCLES') == '1'
failures = []


def check(name, cond, info=''):
    if not cond:
        failures.append(f'{name} {info}')
    print(('ok   ' if cond else 'FAIL ') + name + (f' ({info})' if info and not cond else ''), flush=True)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


opener = urllib.request.build_opener(NoRedirect)


def req(path, method='GET', data=None, headers=None):
    h = {'Host': f'127.0.0.1:{PORT}', **(headers or {})}
    body = None
    if data is not None:
        body = '&'.join(f'{k}={urllib.request.quote(v)}' for k, v in data.items()).encode()
        h['Content-Type'] = 'application/x-www-form-urlencoded'
    r = urllib.request.Request(BASE + path, data=body, method=method, headers=h)
    try:
        with opener.open(r, timeout=200) as res:
            return res.status, dict(res.headers), res.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def main_hash():
    return server.call_main(lambda: (engine.scene_hash(bpy.context.scene), len(bpy.context.scene.objects), len(bpy.data.scenes)))


SAME = {'Origin': BASE}


def client():
    try:
        st, h, body = req('/')
        check('home 200', st == 200 and b'LAP' in body, st)
        check('security headers', "frame-ancestors 'none'" in h.get('Content-Security-Policy', ''))
        st, _, _ = req('/', headers={'Host': 'evil.example:8797'})
        check('foreign Host refused (DNS rebinding)', st == 421, st)
        st, _, body = req('/.well-known/lap.json')
        m = json.loads(body)
        check('manifest', st == 200 and [a['id'] for a in m['actions']] == ['scene.read', 'scene.edit'])
        st, _, body = req('/llms.txt')
        text = body.decode()
        check('guide', text.startswith('# LAP for Blender') and f'{BASE}/edit?ops=' in text and 'The scene open right now' in text and 'Cube' in text)
        st, _, body = req('/scene.txt')
        check('scene.txt', b'Cube' in body)

        h0 = main_hash()
        ops = 'add:table,name=Desk,material=walnut;add:laptop,name=Laptop,at=0/0/0.75;move:Cube,to=2/0/0;light:area,at=2/-2/3,aim=Desk'
        st, _, body = req('/edit?lap=json&ops=' + urllib.request.quote(ops, safe='/:,=;'))
        r = json.loads(body)
        check('resolution ready', st == 200 and r['status'] == 'ready' and len(r['steps']) == 4, r.get('status'))
        check('resolution has no token', 'token' not in body.decode())
        st, _, body = req('/edit?lap=json&ops=add:tabel;move:Cub,to=0/0/1')
        bad = json.loads(body)
        check('typos need input with a fixed link', bad['status'] == 'needs_input' and bad.get('fixed_url', '').endswith('ops=add:table;move:Cube,to=0/0/1'), bad.get('fixed_url'))

        st, _, page = req('/edit?lang=en&ops=' + urllib.request.quote(ops, safe='/:,=;'))
        html = page.decode()
        token = re.search(r'name="token" value="([^"]+)"', html).group(1)
        key = re.search(r'name="key" value="([^"]+)"', html).group(1)
        check('preview page', 'Apply to Blender' in html and f'/preview/{key}/after.png' in html)

        t = time.time()
        st, h, png = req(f'/preview/{key}/after.png')
        check('after image', st == 200 and png[:4] == b'\x89PNG', f'{st} {png[:200]}')
        st, _, png2 = req(f'/preview/{key}/before.png')
        check('before image', st == 200 and png2[:4] == b'\x89PNG' and png2 != png, st)
        print(f'     preview took {time.time() - t:.1f}s', flush=True)
        check('GET and previews changed nothing (INV-1)', main_hash() == h0, f'{main_hash()} != {h0}')

        st, _, _ = req('/apply', 'POST', {'key': key, 'token': token})
        check('apply without Origin refused', st == 403, st)
        st, _, _ = req('/apply', 'POST', {'key': key, 'token': token}, {'Origin': 'https://evil.example'})
        check('apply from another site refused', st == 403, st)
        st, _, _ = req('/apply', 'POST', {'key': key, 'token': token}, {'Origin': 'null', 'Sec-Fetch-Site': 'cross-site'})
        check('apply from a null origin of another site refused', st == 403, st)
        st, _, _ = req('/apply', 'POST', {'key': key, 'token': 'x' * 32}, SAME)
        check('apply with a wrong token refused', st == 403, st)
        st, h, _ = req('/apply', 'POST', {'key': key, 'token': token}, SAME)
        rid = (h.get('Location') or '').split('/r/')[-1].split('?')[0]
        check('apply 303 to receipt', st == 303 and rid, st)
        check('scene changed', server.call_main(lambda: 'Desk' in bpy.context.scene.objects and 'Laptop' in bpy.context.scene.objects))
        st, h2, _ = req('/apply', 'POST', {'key': key, 'token': token}, SAME)
        check('second click gives the same receipt', st == 303 and h2.get('Location') == h.get('Location'))
        st, _, body = req(f'/r/{rid}?lap=json')
        check('receipt json', json.loads(body)['state'] == 'done')
        st, _, rpage = req(f'/r/{rid}?lang=en')
        utoken = re.search(r'name="token" value="([^"]+)"', rpage.decode()).group(1)
        st, _, _ = req(f'/r/{rid}/undo', 'POST', {'token': utoken}, SAME)
        check('undo 303', st == 303, st)
        check('undo restored the scene', main_hash() == h0, f'{main_hash()} != {h0}')
        check('receipt shows undone', json.loads(req(f'/r/{rid}?lap=json')[2])['state'] == 'undone')

        # INV-3: a preview of an older scene is refused.
        st, _, page = req('/edit?ops=add:cube,name=Late')
        html = page.decode()
        token = re.search(r'name="token" value="([^"]+)"', html).group(1)
        key = re.search(r'name="key" value="([^"]+)"', html).group(1)
        server.call_main(lambda: setattr(bpy.context.scene.objects['Cube'], 'location', (5, 5, 5)))
        st, _, body = req('/apply', 'POST', {'key': key, 'token': token}, SAME)
        check('stale preview refused (INV-3)', st == 409 and b'/edit?ops=add:cube' in body, st)

        # A new scene, then undo removes it.
        n0 = main_hash()[2]
        st, _, page = req('/edit?scene=new&title=Study&ops=add:room;add:sofa,name=Sofa;camera:auto')
        html = page.decode()
        token = re.search(r'name="token" value="([^"]+)"', html).group(1)
        key = re.search(r'name="key" value="([^"]+)"', html).group(1)
        st, _, png = req(f'/preview/{key}/after.png')
        check('new scene preview', st == 200 and png[:4] == b'\x89PNG', st)
        st, h, _ = req('/apply', 'POST', {'key': key, 'token': token}, SAME)
        rid = (h.get('Location') or '').split('/r/')[-1].split('?')[0]
        check('new scene created', main_hash()[2] == n0 + 1 and server.call_main(lambda: 'Study' in bpy.data.scenes))
        st, _, rpage = req(f'/r/{rid}?lang=vi')
        utoken = re.search(r'name="token" value="([^"]+)"', rpage.decode()).group(1)
        req(f'/r/{rid}/undo', 'POST', {'token': utoken}, SAME)
        check('undo removed the new scene', main_hash()[2] == n0)
    except Exception as exc:
        import traceback
        traceback.print_exc()
        failures.append(f'client crashed: {exc}')


server.start(port=PORT, engine_name='CYCLES' if CYCLES else 'BLENDER_WORKBENCH', samples=16, register_timer=False)
check('server started', server.running(), server.STATE.error)
th = threading.Thread(target=client, daemon=True)
th.start()
deadline = time.time() + 600
while th.is_alive() and time.time() < deadline:
    server.pump()
    time.sleep(0.01)
server.stop()
print('FAILURES', len(failures))
for f in failures:
    print('  ', f)
sys.exit(1 if failures else 0)
