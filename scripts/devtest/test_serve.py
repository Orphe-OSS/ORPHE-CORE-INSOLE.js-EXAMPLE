import concurrent.futures
import http.client
import importlib.util
import json
import pathlib
import tempfile
import threading
import unittest

spec = importlib.util.spec_from_file_location('serve', pathlib.Path(__file__).with_name('serve.py'))
serve = importlib.util.module_from_spec(spec)
spec.loader.exec_module(serve)


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.tmp.name) / 'repo'
        self.root.mkdir()
        self.results = pathlib.Path(self.tmp.name) / 'records'
        self.store = serve.Records(self.root, self.results)

    def tearDown(self):
        self.tmp.cleanup()

    def record(self, seq=1, **kw):
        return dict(session='synthetic-view-01', sequence=seq, page='GAME-TEST', url='/GAME-TEST/?mode=test',
                    savedAt='2026-01-01T00:00:00+09:00', devices=[], errors=[], results=[], **kw)

    def test_atomic_concurrent_saves_and_order(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(lambda seq: self.store.save(self.record(seq, note='test ' * 200)), range(1, 101)))
        files = list(self.results.glob('*.json'))
        self.assertEqual(len(files), 1)
        self.assertEqual(json.loads(files[0].read_text())['sequence'], 100)
        self.assertFalse(list(self.results.glob('.save-*')))

    def test_latest_per_view_even_with_legacy_duplicate_files(self):
        self.store.save(self.record())
        (self.results / 'legacy-copy.json').write_text(json.dumps(self.record(0)))
        self.assertEqual(len(self.store.records()), 1)
        self.assertEqual(self.store.records()[0]['sequence'], 1)

    def test_heartbeat_never_clobbers_snapshot(self):
        self.store.save(self.record(note='keep me'))
        self.store.save(self.record(3, counters={'errors': 2}, staleMs=8000), heartbeat=True)
        self.store.save(self.record(2, note='new note'))
        row = self.store.records()[0]
        self.assertEqual(row['note'], 'new note')
        self.assertEqual(row['heartbeat']['staleMs'], 8000)
        self.assertEqual(row['sequence'], 2)

    def test_trace_only_and_no_autosave(self):
        self.store.save(self.record(counters={}), heartbeat=True)
        self.assertEqual(self.store.records()[0]['recordType'], 'heartbeat-only')
        self.store.save(self.record(2, performance={'longTaskMs': 200}), heartbeat=True)
        self.assertEqual(self.store.records()[0]['performance']['longTaskMs'], 200)
        off = serve.Records(self.root, self.results / 'off', False)
        self.assertTrue(off.save(self.record(autosave=True))['disabled'])
        self.assertTrue(off.save(self.record(), heartbeat=True)['disabled'])
        self.assertEqual(off.records(), [])
        off.save(self.record(autosave=False))
        self.assertEqual(len(off.records()), 1)

    def test_invalid_and_independent_views(self):
        with self.assertRaises(ValueError):
            self.store.save(dict(self.record(), session='../../escape'))
        with self.assertRaises(ValueError):
            self.store.save([])
        with self.assertRaises(ValueError):
            self.store.save(dict(self.record(), devices=None))
        self.store.save(self.record())
        self.store.save(dict(self.record(), session='synthetic-view-02'))
        self.assertEqual(len(self.store.records()), 2)

    def test_visit_concurrency_and_index(self):
        (self.root / 'catalog.json').write_text(json.dumps({'entries': [
            {'id': 'test', 'path': 'GAME-TEST/', 'device': 'core', 'device_count': 2, 'public_navigation': 'hidden'},
            {'id': 'other', 'path': 'OTHER/', 'device': 'insole', 'devices': 1}]}))
        for folder in ['GAME-TEST', 'extra/nested', 'assets/private', '.shots']:
            p = self.root / folder
            p.mkdir(parents=True)
            (p / 'index.html').write_text('<html></html>')
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(lambda _: self.store.visit('/GAME-TEST/index.html', 'mode=test', '/__devtest/'), range(50)))
        self.assertEqual(len(self.store.visits()), 50)
        self.assertRegex(self.store.visits()[0]['at'], r'[+-]\d\d:\d\d$')
        data = self.record(manual=[{'ok': True}])
        data.update(devices=[{'connects': 1}], results=[{'outcome': 'finish'}], errors=[{'msg': 'synthetic'}])
        self.store.save(data)
        index = {r['directory']: r for r in self.store.index()}
        self.assertEqual(set(index), {'GAME-TEST', 'OTHER', 'extra/nested'})
        self.assertEqual(index['GAME-TEST']['status'], ['opened', 'connected', 'errors', 'results', 'manual OK'])
        self.assertEqual(index['GAME-TEST']['count'], 2)
        self.assertEqual(index['OTHER']['status'], ['not opened'])
        data.update(sequence=2, manual=[{'ok': False}])
        self.store.save(data)
        self.assertIn('manual NG', self.store.index()[1]['status'])

    def test_http_injection_routes_and_bad_body(self):
        (self.root / 'index.html').write_text('<html><head></head><body><script src="orphe-core-insole.js"></script></body></html>')
        handler = serve.make_handler(self.root, self.results, site_preview=True)
        server = serve.http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            client = http.client.HTTPConnection('127.0.0.1', server.server_port)
            client.request('GET', '/?q=hello', headers={'Referer': '/__devtest/'})
            res = client.getresponse(); body = res.read().decode()
            self.assertEqual(res.status, 200)
            self.assertLess(body.index('bootstrap.js'), body.index("push('configure'"))
            self.assertLess(body.index('orphe-core-insole.js'), body.index('overlay.js'))
            self.assertEqual(handler.store.visits()[0]['query'], 'q=hello')
            for path in ['/__devtest/', '/__devtest/report.html', '/__devtest/index.json', '/__devtest/config.js']:
                client.request('GET', path); res = client.getresponse(); res.read(); self.assertEqual(res.status, 200)
            client.request('POST', '/__devtest/save', body='broken'); res = client.getresponse(); res.read()
            self.assertEqual(res.status, 400)
            client.request('POST', '/__devtest/save', body=json.dumps(self.record()), headers={'Origin': 'https://unrelated.test'})
            res = client.getresponse(); res.read(); self.assertEqual(res.status, 403)
            client.close()
        finally:
            server.shutdown(); server.server_close(); thread.join()


if __name__ == '__main__':
    unittest.main()
