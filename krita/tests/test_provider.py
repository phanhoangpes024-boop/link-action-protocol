"""Conformance and adversarial HTTP tests, without requiring a running Krita."""
import copy
import http.client
import hashlib
import json
from pathlib import Path
import re
import sys
import tempfile
import threading
import unittest
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'plugin'))
from lap_krita import core, pages
from lap_krita.server import LocalServer, Provider


class Backend:
    def __init__(self):
        self.effects = 0
        self.revision = 1

    def documents(self):
        return [{'id': 'd-123456abcdef', 'width': 512, 'height': 512, 'version': str(self.revision),
                 'layers': [{'code': 'l01', 'visible': True, 'opacity': 100, 'type': 'paintlayer'}]}]

    def render(self, plan, publish=False):
        if publish:
            self.effects += 1
            return {'id': 'd-abcdef123456', 'width': plan['width'], 'height': plan['height'], 'layers': 2}
        return b'\x89PNG-before', b'\x89PNG-after'

    def source_image(self, code):
        return b'\x89PNG-source'


class Conformance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.backend = Backend()
        cls.app = Provider(cls.backend, lambda fn: fn(), 'http://127.0.0.1:0', cls.temp.name)
        cls.server = LocalServer(cls.app, 0)
        cls.port = cls.server.server_address[1]
        cls.base = cls.app.base = 'http://127.0.0.1:%s' % cls.port
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        status, headers, body = cls.request('/')
        cls.cookie = headers['Set-Cookie'].split(';')[0]
        cls.csrf = json.loads(re.search(r'id="initial">(.*?)</script>', body.decode()).group(1))['csrf']

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.temp.cleanup()

    @classmethod
    def request(cls, path, method='GET', data=None, headers=None):
        conn = http.client.HTTPConnection('127.0.0.1', cls.port, timeout=5)
        hdr = {'Origin': cls.base, 'Content-Type': 'application/json'}
        if hasattr(cls, 'cookie'):
            hdr.update({'Cookie': cls.cookie, 'X-LAP-CSRF': cls.csrf})
        hdr.update(headers or {})
        conn.request(method, path, json.dumps(data) if data is not None else None, hdr)
        response = conn.getresponse()
        result = response.status, dict(response.getheaders()), response.read()
        conn.close()
        return result

    def preview(self, query='ops=layer:sky;gradient:navy/teal', path='/create', text=''):
        status, _, body = self.request('/preview', 'POST', {'path': path, 'query': query,
            'text_hash': hashlib.sha256(text.encode()).hexdigest(), 'text_lines': len(text.splitlines())})
        self.assertEqual(status, 200, body)
        return json.loads(body)

    def test_C02_C03_all_example_GETs_and_images_are_effect_free(self):
        before = self.backend.effects, len(self.app.receipts)
        for action in core.manifest(self.base)['actions']:
            url = urlsplit(action['examples'][0]['url'])
            for _ in range(2):
                self.assertEqual(self.request(url.path + '?' + url.query)[0], 200)
                self.assertEqual(self.request(url.path + '?' + url.query + '&lap=json')[0], 200)
        self.assertEqual(self.request('/image/create/after.png?ops=layer:sky;gradient:navy/teal')[0], 200)
        self.assertEqual(self.request('/commit')[0], 405)
        self.assertEqual(self.request('/preview')[0], 405)
        self.assertEqual((self.backend.effects, len(self.app.receipts)), before)

    def test_C04_soft_errors_and_tracking(self):
        for query in ('width=nan', 'height=999999', 'ops=rec:0/0/10/10',
                      'ops=layer:sky;opacity:skyy,value=30', 'ops=rect:0/0/10/10,color=nope',
                      'ops=layer:sky;visible:sky,value=1', 'ops=layer:sky;move:sky,by=0/inf',
                      'ops=layer:sky;opacity:sky,value=-1', 'ops=layer:sky;layer:sky,x=3',
                      'ops=layer:sky&phone=PRIVATE', 'width=100&width=200', 'ops=exec:bad'):
            result, _ = core.resolve(self.base, '/create', query, self.backend.documents())
            self.assertNotEqual(result['status'], 'ready', query)
            self.assertTrue(result['issues'][0]['suggestions'], query)
            self.assertNotIn('PRIVATE', json.dumps(result))
        good, _ = core.resolve(self.base, '/create', 'ops=layer:sky&utm_source=chatgpt.com&fbclid=anything', [])
        self.assertEqual(good['status'], 'ready')

    def test_C05_untrusted_value_cannot_change_plan_or_version(self):
        good, plan = core.resolve(self.base, '/create', 'ops=layer:sky', [])
        wrong, other = core.resolve(self.base, '/create', 'ops=layer:sky&expected_layers=999', [])
        self.assertEqual(plan, other)
        self.assertEqual(good['version'], wrong['version'])
        self.assertEqual(wrong['status'], 'ready')
        self.assertEqual(wrong['issues'][0]['code'], 'value_updated')

    def test_C06_fragment_text_does_not_leak_into_resolution_or_receipt(self):
        result = self.preview('ops=text:0,at=10/80,size=48', text='private@example.test')
        self.assertNotIn('private@example.test', json.dumps(result))
        key = 'privacy-' + result['preview']
        status, _, body = self.request('/commit', 'POST', {'preview': result['preview'], 'seen_version': result['resolution']['version'], 'text': 'private@example.test'}, {'Idempotency-Key': key})
        self.assertEqual(status, 201, body)
        receipt_path = urlsplit(json.loads(body)['receipt_url']).path
        receipt = self.request(receipt_path + '?lap=json')[2]
        self.assertNotIn(b'private@example.test', receipt)
        self.assertNotIn('private@example.test', repr(self.app.previews))

    def test_C07_C09_idempotency_receipt_and_journal(self):
        prepared = self.preview()
        payload = {'preview': prepared['preview'], 'seen_version': prepared['resolution']['version']}
        headers = {'Idempotency-Key': 'retry-' + prepared['preview']}
        before = self.backend.effects
        first = self.request('/commit', 'POST', payload, headers)
        second = self.request('/commit', 'POST', payload, headers)
        self.assertEqual(first[0], 201)
        self.assertEqual(second[0], 200)
        self.assertEqual(first[2], second[2])
        self.assertEqual(self.backend.effects, before + 1)
        receipt_url = json.loads(first[2])['receipt_url']
        receipt = json.loads(self.request(urlsplit(receipt_url).path + '?lap=json')[2])
        self.assertEqual(receipt['state'], 'done')
        self.assertRegex(receipt['id'], '^[a-f0-9]{32}$')
        self.assertEqual(self.request(urlsplit(receipt_url).path)[0], 200)
        restarted = Provider(self.backend, lambda fn: fn(), self.base, self.temp.name)
        self.assertEqual(restarted.receipts[receipt['id']], receipt)
        self.assertEqual(restarted.commit(payload, headers['Idempotency-Key'], 'fresh-session')[0], 200)
        self.assertEqual(self.backend.effects, before + 1)
        payload['seen_version'] = 'different'
        self.assertEqual(self.request('/commit', 'POST', payload, headers)[0], 409)

    def test_C08_stale_pixels_are_rejected(self):
        prepared = self.preview('id=d-123456abcdef&ops=opacity:l01,value=30', '/edit')
        before = self.backend.effects
        self.backend.revision += 1
        status, _, body = self.request('/commit', 'POST', {'preview': prepared['preview'], 'seen_version': prepared['resolution']['version']}, {'Idempotency-Key': 'stale-' + prepared['preview']})
        self.assertEqual(status, 409)
        self.assertEqual(json.loads(body)['resolution']['issues'][-1]['code'], 'changed')
        self.assertEqual(self.backend.effects, before)

    def test_write_ahead_key_prevents_duplicate_after_process_crash(self):
        class SimulatedCrash(BaseException):
            pass
        with tempfile.TemporaryDirectory() as directory:
            backend = Backend()
            app = Provider(backend, lambda fn: fn(), self.base, directory)
            status, prepared = app.prepare({'path': '/create', 'query': 'ops=layer:sky'}, 'crash-session')
            self.assertEqual(status, 200)
            original = backend.render
            def crash_after_effect(plan, publish=False):
                result = original(plan, publish)
                if publish:
                    raise SimulatedCrash()
                return result
            backend.render = crash_after_effect
            payload = {'preview': prepared['preview'], 'seen_version': prepared['resolution']['version']}
            with self.assertRaises(SimulatedCrash):
                app.commit(payload, 'crash-replay-key-123456', 'crash-session')
            self.assertEqual(backend.effects, 1)
            restarted = Provider(backend, lambda fn: fn(), self.base, directory)
            status, replay = restarted.commit(payload, 'crash-replay-key-123456', 'new-session')
            self.assertEqual(status, 200)
            self.assertEqual(backend.effects, 1)
            receipt = restarted.receipts[replay['id']]
            self.assertEqual(receipt['state'], 'executing')
            self.assertIn('Cần kiểm tra', pages.receipt_page(receipt))

    def test_revoked_expired_and_text_changed_previews_cannot_commit(self):
        import time
        prepared = self.preview()
        payload = {'preview': prepared['preview'], 'seen_version': prepared['resolution']['version']}
        self.app.previews[prepared['preview']]['until'] = time.monotonic() - 1
        self.assertEqual(self.request('/commit', 'POST', payload, {'Idempotency-Key': 'expired-' + prepared['preview']})[0], 410)
        prepared = self.preview('ops=text:0,at=10/80,size=48', text='Prepared text')
        payload = {'preview': prepared['preview'], 'seen_version': prepared['resolution']['version'], 'text': 'Changed text'}
        self.assertEqual(self.request('/commit', 'POST', payload, {'Idempotency-Key': 'altered-' + prepared['preview']})[0], 409)
        self.app.active = False
        try:
            self.assertEqual(self.request('/commit', 'POST', payload, {'Idempotency-Key': 'stopped-' + prepared['preview']})[0], 410)
        finally:
            self.app.active = True

    def test_C10_headers_and_cross_origin_rebinding(self):
        status, headers, _ = self.request('/create')
        self.assertEqual(status, 200)
        self.assertEqual(headers['Referrer-Policy'], 'no-referrer')
        self.assertEqual(headers['X-Robots-Tag'], 'noindex')
        self.assertIn('no-cache', headers['Cache-Control'])
        self.assertEqual(self.request('/', headers={'Host': 'attacker.example'})[0], 421)
        data = {'path': '/create', 'query': 'ops=layer:sky'}
        for patch in ({'Origin': 'https://evil.example'}, {'X-LAP-CSRF': 'wrong'}, {'Cookie': ''}):
            self.assertEqual(self.request('/preview', 'POST', data, patch)[0], 403)
        prepared = self.preview()
        url = urlsplit(prepared['images']['after']).path
        self.assertEqual(self.request(url, headers={'Cookie': ''})[0], 404)
        self.assertEqual(self.request(url)[0], 200)

    def test_C11_config_toggle_updates_every_surface(self):
        config = copy.deepcopy(core.CONFIG)
        config['name'] = 'Provider Changed'
        config['colors']['coral'] = 'aabbcc'
        config['actions'][1]['summary'] = 'Một mô tả mới từ cấu hình'
        config['operations']['newop'] = {'target': 'code', 'params': {}, 'help': 'newop:test  -  test config propagation'}
        changed = core.manifest(self.base, config)
        self.assertEqual(changed['provider']['name'], 'Provider Changed')
        self.assertIn('Provider Changed', core.guide(self.base, config))
        self.assertIn('Provider Changed', pages.home(self.base, config=config))
        self.assertIn('newop:test', core.guide(self.base, config))
        self.assertIn('newop:test', pages.home(self.base, config=config))
        parsed, _ = core.parse_ops('layer:sky;rect:0/0/10/10,color=coral', [], config)
        self.assertEqual(parsed[1]['color'], 'aabbcc')

    def test_C21_only_verbatim_URLs_reach_codes_and_live_data(self):
        home = self.request('/')[2].decode()
        found = re.findall(r'http://127\.0\.0\.1:\d+/[^\s<>"&]*', home)
        self.assertIn(self.base + '/documents.txt', found)
        self.assertIn(self.base + '/commands.txt', found)
        docs = self.request('/documents.txt')[2].decode()
        self.assertIn('Computed:', docs)
        self.assertIn('d-123456abcdef', docs)
        self.assertIn('l01', docs)
        commands = self.request('/commands.txt')[2].decode()
        for op in core.CONFIG['operations']:
            self.assertIn(op + ':', commands)
        for color in core.CONFIG['colors']:
            self.assertIn(color, commands)
        for url in re.findall(r'http://127\.0\.0\.1:\d+/[^\s]+', docs):
            target = urlsplit(url)
            self.assertEqual(self.request(target.path + ('?' + target.query if target.query else ''))[0], 200)


if __name__ == '__main__':
    unittest.main(verbosity=2)
