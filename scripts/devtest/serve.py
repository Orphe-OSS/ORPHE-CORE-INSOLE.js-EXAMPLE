#!/usr/bin/env python3
"""Local-only device testing: python3 scripts/devtest/serve.py [--site-preview]."""
import argparse
import datetime
import http.server
import json
import os
import pathlib
import re
import subprocess
import tempfile
import threading
import urllib.parse

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SDK_TAG = re.compile(rb'(<script[^>]*(?:orphe-core-insole|ORPHE-CORE)\.js["\'][^>]*>\s*</script>)', re.I)
HEAD_TAG = re.compile(rb'<head\b[^>]*>', re.I)
INJECT = b'\n<script src="/__devtest/overlay.js"></script>'
SITE_ON = ("<script>window.OrpheSite=window.OrpheSite||{q:[],push:function(){this.q.push([].slice.call(arguments));}};"
           "OrpheSite.push('configure',{enabled:true,analytics:false,feedback:{repo:'Orphe-OSS/ORPHE-CORE-INSOLE.js-EXAMPLE'},"
           "privacyUrl:'https://orphe-oss.github.io/ORPHE-CORE-INSOLE.js-EXAMPLE/privacy/'});</script>").encode()


def now():
    return datetime.datetime.now().astimezone().isoformat(timespec='milliseconds')


def git_info(root):
    def run(*args):
        try:
            return subprocess.run(['git', '-C', str(root), *args], capture_output=True, text=True, timeout=5).stdout.strip()
        except (OSError, subprocess.TimeoutExpired):
            return ''
    return {'branch': run('rev-parse', '--abbrev-ref', 'HEAD'), 'commit': run('rev-parse', '--short', 'HEAD'),
            'dirty': bool(run('status', '--porcelain', '--untracked-files=no'))}


def page_path(url):
    path = urllib.parse.unquote(urllib.parse.urlsplit(url).path)
    return path.removesuffix('index.html').rstrip('/') or '/'


class Records:
    def __init__(self, root, results, autosave=True):
        self.root, self.results, self.autosave = pathlib.Path(root), pathlib.Path(results), autosave
        self.results.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.git = git_info(root)

    def visit(self, path, query, referrer):
        row = {'at': now(), 'path': path, 'query': query, 'referrer': referrer}
        with self.lock, (self.results / 'visits.jsonl').open('a', encoding='utf-8') as f:
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
        return row

    def visits(self):
        rows = []
        with self.lock:
            try:
                for line in (self.results / 'visits.jsonl').read_text(encoding='utf-8').splitlines():
                    try:
                        row = json.loads(line)
                        if isinstance(row, dict):
                            rows.append(row)
                    except ValueError:
                        pass
            except FileNotFoundError:
                pass
        return rows

    def records(self):
        rows = []
        with self.lock:
            for file in self.results.glob('*.json'):
                try:
                    row = json.loads(file.read_text(encoding='utf-8'))
                    if isinstance(row, dict):
                        rows.append(dict(row, _file=file.name))
                except (OSError, ValueError):
                    pass
        latest, seen = [], set()
        for row in sorted(rows, key=lambda r: r.get('receivedAt', r.get('savedAt', '')), reverse=True):
            key = row.get('session') or row['_file']
            if key not in seen:
                seen.add(key)
                latest.append(row)
        return latest

    def save(self, data, heartbeat=False):
        if not isinstance(data, dict):
            raise ValueError('Expected an object')
        if (heartbeat or data.get('autosave')) and not self.autosave:
            return {'disabled': True}
        for key in ('devices', 'errors', 'results', 'manual', 'auto'):
            if key in data and (not isinstance(data[key], list) or not all(isinstance(row, dict) for row in data[key])):
                raise ValueError('Invalid record list')
        if 'performance' in data and not isinstance(data['performance'], dict):
            raise ValueError('Invalid performance')
        session = data.get('session')
        if not isinstance(session, str) or not re.fullmatch(r'[a-zA-Z0-9_-]{8,100}', session):
            raise ValueError('Invalid page-view session')
        seq = data.get('sequence', 0)
        if not isinstance(seq, int) or seq < 0:
            raise ValueError('Invalid sequence')
        file = self.results / ('view-' + session + '.json')
        with self.lock:
            old = json.loads(file.read_text(encoding='utf-8')) if file.exists() else {}
            if heartbeat:
                if seq <= old.get('heartbeat', {}).get('sequence', -1):
                    return {'file': str(file), 'stale': True}
                merged = old or {k: data[k] for k in ('session', 'sessionStart', 'page', 'url') if k in data}
                merged.setdefault('recordType', 'heartbeat-only')
                merged['heartbeat'] = {k: data[k] for k in ('sequence', 'at', 'lastMainThreadAt', 'staleMs', 'counters', 'performance') if k in data}
                if merged.get('recordType') == 'heartbeat-only':
                    merged['performance'] = data.get('performance', {})
            else:
                if seq <= old.get('sequence', -1):
                    return {'file': str(file), 'stale': True}
                merged = dict(data, recordType='snapshot')
                if 'heartbeat' in old:
                    merged['heartbeat'] = old['heartbeat']
            merged.update(git=self.git, receivedAt=now())
            # A lock protects read/merge/write; replace makes readers see a whole JSON.
            temp = None
            try:
                with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=self.results, prefix='.save-', delete=False) as f:
                    temp = f.name
                    json.dump(merged, f, ensure_ascii=False, indent=1)
                    f.flush()
                    os.fsync(f.fileno())
                os.replace(temp, file)
            finally:
                if temp and os.path.exists(temp):
                    os.unlink(temp)
        return {'file': str(file)}

    def index(self):
        entries = {}
        catalog = self.root / 'catalog.json'
        if catalog.exists():
            for e in json.loads(catalog.read_text(encoding='utf-8')).get('entries', []):
                url = e.get('links', {}).get('demo') or e.get('path', '')
                if not url or urllib.parse.urlsplit(url).scheme:
                    continue
                path = '/' + url.lstrip('/')
                key = page_path(path)
                entries[key] = {'directory': e.get('path', '').rstrip('/'), 'url': path, 'device': e.get('device'),
                                'count': e.get('device_count', e.get('devices')), 'requiresDevice': e.get('requires_device'),
                                'navigation': e.get('public_navigation'), 'title': e.get('title', ''), 'source': 'catalog'}
        # Include nested tutorials and uncatalogued examples, but never development artifacts.
        excluded = {'scripts', 'assets', 'node_modules', 'vendor', '_merge-src'}
        for base, dirs, files in os.walk(self.root):
            dirs[:] = sorted(d for d in dirs if not d.startswith('.') and d not in excluded and not pathlib.Path(base, d).is_symlink())
            if 'index.html' not in files:
                continue
            rel = pathlib.Path(base).relative_to(self.root).as_posix()
            path = '/' if rel == '.' else '/' + rel + '/'
            entries.setdefault(page_path(path), {'directory': rel if rel != '.' else '(top)', 'url': path, 'source': 'scan', 'device': None, 'count': None})
        visits, records = self.visits(), self.records()
        for key, row in entries.items():
            seen = [v for v in visits if page_path(v.get('path', '')) == key]
            saved = [r for r in records if page_path(r.get('url', '/' + r.get('sourcePage', r.get('page', '')) + '/')) == key]
            status = []
            if seen or saved:
                status.append('opened')
            if any(any(d.get('connects', 0) or d.get('samples', 0) for d in r.get('devices', [])) or r.get('heartbeat', {}).get('counters', {}).get('connected', 0) for r in saved):
                status.append('connected')
            if any(r.get('errors') or any(d.get('errors') for d in r.get('devices', [])) or r.get('heartbeat', {}).get('counters', {}).get('errors', 0) for r in saved):
                status.append('errors')
            if any(r.get('results') or r.get('heartbeat', {}).get('counters', {}).get('results', 0) for r in saved):
                status.append('results')
            latest = max(saved, key=lambda r: r.get('sessionStart', r.get('savedAt', r.get('receivedAt', '')))) if saved else {}
            manual = latest.get('manual', [])
            if any(m.get('ok') is False and not m.get('carriedOver') for m in manual):
                status.append('manual NG')
            elif manual and all(m.get('ok') is True and not m.get('carriedOver') for m in manual):
                status.append('manual OK')
            row.update(status=status or ['not opened'], visits=len(seen), views=len(saved), lastVisit=seen[-1]['at'] if seen else None)
        return sorted(entries.values(), key=lambda r: r['directory'].casefold())


def make_handler(root, results, autosave=True, site_preview=False):
    root = pathlib.Path(root).resolve()
    store = Records(root, results, autosave)

    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(root), **kwargs)

        def log_message(self, fmt, *args):
            pass

        def end_headers(self):
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            super().end_headers()

        def _send(self, code, body, ctype='application/json; charset=utf-8'):
            if not isinstance(body, bytes):
                body = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def do_GET(self):
            url = urllib.parse.urlsplit(self.path)
            path = url.path
            if path == '/__devtest':
                self.send_response(302)
                self.send_header('Location', '/__devtest/')
                self.end_headers()
                return
            if path.startswith('/__devtest/'):
                name = path[len('/__devtest/'):] or 'index.html'
                if name in ('results', 'visits', 'index.json'):
                    return self._send(200, {'results': store.records, 'visits': store.visits, 'index.json': store.index}[name]())
                if name == 'config.js':
                    config = json.dumps({'autosave': autosave, 'sitePreview': site_preview})
                    return self._send(200, ('window.__devtestConfig=' + config + ';').encode(), 'text/javascript; charset=utf-8')
                if name in ('index.html', 'report.html', 'overlay.js', 'bootstrap.js', 'heartbeat.js', 'local.css', 'local.js'):
                    f = HERE / name
                    if f.suffix == '.html':
                        store.visit(path, url.query, self.headers.get('Referer', ''))
                    ctype = {'.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html'}[f.suffix]
                    return self._send(200, f.read_bytes(), ctype + '; charset=utf-8')
                return self._send(404, {'error': 'not found'})
            fs = pathlib.Path(self.translate_path(path)).resolve()
            if not fs.is_relative_to(root):
                return self._send(403, {'error': 'outside root'})
            if fs.is_dir():
                if not path.endswith('/'):
                    return super().do_GET()
                fs = fs / 'index.html'
            if fs.suffix.lower() == '.html' and fs.is_file():
                body = fs.read_bytes()
                early = b'<script src="/__devtest/config.js"></script><script src="/__devtest/bootstrap.js"></script>'
                if site_preview:
                    early += SITE_ON
                body, n = HEAD_TAG.subn(lambda m: m.group(0) + early, body, count=1)
                if not n:
                    body = early + body
                body, n = SDK_TAG.subn(lambda m: m.group(1) + INJECT, body, count=1)
                if not n:
                    body += INJECT
                store.visit(path, url.query, self.headers.get('Referer', ''))
                return self._send(200, body, 'text/html; charset=utf-8')
            return super().do_GET()

        def do_POST(self):
            path = urllib.parse.urlsplit(self.path).path
            if path not in ('/__devtest/save', '/__devtest/heartbeat'):
                return self._send(404, {'error': 'not found'})
            # Local device names must not be writable from an unrelated website.
            origin = self.headers.get('Origin')
            if origin and origin != 'http://' + self.headers.get('Host', ''):
                return self._send(403, {'error': 'same-origin requests only'})
            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= 2_000_000:
                    return self._send(413, {'error': 'invalid body size'})
                data = json.loads(self.rfile.read(length))
                return self._send(200, store.save(data, heartbeat=path.endswith('/heartbeat')))
            except (ValueError, TypeError):
                return self._send(400, {'error': 'invalid record'})
    Handler.store = store
    return Handler


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--port', type=int, default=8080)
    ap.add_argument('--root', default=str(ROOT))
    ap.add_argument('--results-dir', default='~/orphe-devtest-results')
    ap.add_argument('--no-autosave', action='store_true')
    ap.add_argument('--site-preview', action='store_true')
    args = ap.parse_args()
    root = pathlib.Path(args.root).expanduser().resolve()
    results = pathlib.Path(args.results_dir).expanduser().resolve()
    if results.is_relative_to(root):
        ap.error('--results-dir must be outside the repository')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', args.port), make_handler(root, results, not args.no_autosave, args.site_preview))
    print(f'devtest: http://localhost:{args.port}/__devtest/\nresults: {results}', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
