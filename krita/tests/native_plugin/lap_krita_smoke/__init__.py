"""Temporary integration test plugin; excluded from the distributed ZIP."""
import json
import os
from pathlib import Path
import threading
import traceback

from krita import Extension, Krita
from PyQt5.QtCore import QTimer


class Smoke(Extension):
    def setup(self):
        if os.environ.get('LAP_KRITA_SMOKE_OUTPUT'):
            QTimer.singleShot(3500, self.run)

    def createActions(self, window):
        pass

    def run(self):
        out = Path(os.environ['LAP_KRITA_SMOKE_OUTPUT'])
        out.parent.mkdir(parents=True, exist_ok=True)
        results = []
        created = []
        try:
            from lap_krita import extension
            from lap_krita import core
            backend = extension.backend
            app = Krita.instance()
            if not extension.provider or not app.activeWindow():
                raise RuntimeError('LAP or Krita window not ready')
            baseline_docs = len(app.documents())
            r, plan = core.resolve(extension.provider.base, '/create', 'width=256&height=256&background=white&ops=layer:disc;ellipse:40/40/120/120,color=coral', [])
            assert r['status'] == 'ready'
            before, after = backend.render(plan)
            assert before[:8] == b'\x89PNG\r\n\x1a\n' and after[:8] == before[:8] and before != after
            assert len(app.documents()) == baseline_docs, 'Preview leaked document'
            results.append('native PNG rendering is effect-free')
            doc_result = backend.render(plan, publish=True)
            source_id = doc_result['id']
            source = backend._document(source_id)
            created.append(source)
            source.setName('PRIVATE_FIXTURE_TITLE')
            source.setXRes(144)
            source.setYRes(96)
            source.rootNode().childNodes()[0].setName('PRIVATE_FIXTURE_LAYER')
            source_version = backend.description(source_id)['version']
            assert 'PRIVATE_FIXTURE' not in json.dumps(backend.documents())
            results.append('paths, document and original layer names stay private')
            start_count = len(app.documents())
            # Read and edit a clone, including moving and duplicating native layers.
            query = 'id=' + source_id + '&ops=opacity:l03,value=40;move:l03,by=20/0;duplicate:l03,as=copy;layer:caption;text:0,at=10/230,size=24,color=navy'
            result, edit = core.resolve(extension.provider.base, '/edit', query, backend.documents(), text='Chào Việt Nam')
            assert result['status'] == 'ready', result
            image1, image2 = backend.render(edit)
            assert image1 != image2
            assert len(app.documents()) == start_count
            assert backend.description(source_id)['version'] == source_version
            results.append('clone preview preserves source pixels, metadata and document count')
            published = backend.render(edit, publish=True)
            copy_doc = backend._document(published['id'])
            created.append(copy_doc)
            assert len(app.documents()) == start_count + 1
            assert len(copy_doc.rootNode().childNodes()) == 5
            assert not copy_doc.fileName(), 'Edited clone inherited save destination'
            assert copy_doc.xRes() == source.xRes() and copy_doc.yRes() == source.yRes()
            assert backend.description(source_id)['version'] == source_version
            from lap_krita.backend import png
            assert png(copy_doc.thumbnail(256, 256)) == image2, 'Published pixels differ from preview'
            (out.parent / 'native-before.png').write_bytes(image1)
            (out.parent / 'native-after.png').write_bytes(image2)
            results.append('publish opens a new editable layered document without a save destination')
            from lap_krita.server import Provider
            provider = Provider(backend, lambda fn: fn(), extension.provider.base)
            status, prepared = provider.prepare({'path': '/edit', 'query': 'id=' + source_id + '&ops=opacity:l03,value=40', 'text': ''}, 'test-session')
            assert status == 200, prepared
            source.rootNode().childNodes()[2].setOpacity(200)
            payload = {'preview': prepared['preview'], 'seen_version': prepared['resolution']['version']}
            count = len(app.documents())
            status, response = provider.commit(payload, 'native-stale-key-123456', 'test-session')
            assert status == 409 and response['resolution']['issues'][-1]['code'] == 'changed'
            assert len(app.documents()) == count
            results.append('real source change rejects stale commit with zero new documents')
            status, prepared = provider.prepare({'path': '/create', 'query': 'width=128&height=128&ops=ellipse:20/20/80/80,color=coral', 'text': ''}, 'test-session')
            assert status == 200
            payload = {'preview': prepared['preview'], 'seen_version': prepared['resolution']['version']}
            status, committed = provider.commit(payload, 'native-retry-key-123456', 'test-session')
            assert status == 201, committed
            receipt = provider.receipts[committed['id']]
            created.append(backend._document(receipt['result']['id']))
            count = len(app.documents())
            status, retried = provider.commit(payload, 'native-retry-key-123456', 'test-session')
            assert status == 200 and retried == committed and len(app.documents()) == count
            results.append('native idempotent replay returns the same receipt and creates exactly one document')
            from urllib.parse import urlencode
            demo = json.loads(Path(__file__).with_name('demo.json').read_text(encoding='utf-8'))
            result, demo_plan = core.resolve(extension.provider.base, '/create', urlencode({'ops': demo['ops']}), [], text=demo['text'])
            assert result['status'] == 'ready', result
            demo_result = backend.render(demo_plan, publish=True)
            demo_doc = backend._document(demo_result['id'])
            created.append(demo_doc)
            assert demo_doc.saveAs(str(out.parent / 'lap-krita-demo.kra'))
            (out.parent / 'lap-krita-demo.png').write_bytes(backend.source_image(demo_result['id']))
            results.append('sample artwork saves as a real editable .kra and PNG')
            # Close only documents created above, never any pre-existing document.
            for doc in created:
                doc.setModified(False)
                doc.close()
            created.clear()
            backend.revoke()
            out.write_text(json.dumps({'ok': True, 'krita': app.version(), 'checks': results}, ensure_ascii=False), encoding='utf-8')
        except Exception:
            out.write_text(json.dumps({'ok': False, 'checks': results, 'error': traceback.format_exc()}, ensure_ascii=False), encoding='utf-8')
        finally:
            for doc in created:
                doc.setModified(False)
                doc.close()
            Krita.instance().writeSetting('python', 'enable_lap_krita_smoke', 'false')


Krita.instance().addExtension(Smoke(Krita.instance()))
