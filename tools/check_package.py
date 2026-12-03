"""Rehearse the extracted candidate with current Python dependencies and fresh Node install.

This check never loads the private model configuration or invokes a paid model.
It is not a clean Python dependency installation or cross-platform validation.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
from urllib.error import URLError
from urllib.request import Request, ProxyHandler, build_opener
import zipfile


ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    args = parser.parse_args()
    archive_path = args.archive.resolve()
    http = build_opener(ProxyHandler({}))
    with tempfile.TemporaryDirectory(prefix='wenzao-package-') as temporary:
        directory = Path(temporary)
        with zipfile.ZipFile(archive_path) as archive:
            assert archive.testzip() is None
            assert all(not Path(name).is_absolute() and '..' not in Path(name).parts for name in archive.namelist())
            manifest = json.loads(archive.read('MANIFEST.json'))
            for item in manifest['files']:
                assert hashlib.sha256(archive.read(item['path'])).hexdigest() == item['sha256']
            source_name = '04_项目源码' if manifest['stage'] == 'demo' else '02_项目源码'
            archive.extractall(directory)
        source = directory / source_name
        assert not (source / '.env').exists()
        install = subprocess.run(['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund'], cwd=source,
                                 capture_output=True, text=True, timeout=60)
        if install.returncode:
            raise RuntimeError('Fresh Node dependency install failed: ' + install.stderr[-800:])
        with socket.socket() as port_socket:
            port_socket.bind(('127.0.0.1', 0))
            port = port_socket.getsockname()[1]
        env = dict(os.environ)
        env.update(WENZAO_MODE='rules', WENZAO_API_KEY='', WENZAO_BASE_URL='', WENZAO_MODEL='',
                   WENZAO_PORT=str(port), WENZAO_DATA_DIR=str(directory / 'local-tasks'))
        base = f'http://127.0.0.1:{port}'

        def get(path):
            with http.open(base + path, timeout=15) as response:
                return response.read()

        def post(path, payload):
            request = Request(base + path, data=json.dumps(payload).encode(),
                              headers={'Content-Type': 'application/json'}, method='POST')
            with http.open(request, timeout=15) as response:
                return json.load(response)

        with (directory / 'server.log').open('w') as log:
            process = subprocess.Popen([sys.executable, '-m', 'wenzao'], cwd=source, env=env,
                                       stdout=log, stderr=subprocess.STDOUT)
            try:
                deadline = time.monotonic() + 20
                while True:
                    if process.poll() is not None:
                        raise RuntimeError('Extracted server exited before becoming ready.')
                    try:
                        config = json.loads(get('/api/config'))
                        break
                    except URLError:
                        if time.monotonic() > deadline:
                            raise RuntimeError('Extracted server did not become ready.')
                        time.sleep(.15)
                assert config['mode'] == 'rules' and config['model_configured'] is False
                assert b'request-input' in get('/')
                assert get('/static/app.js')
                generated = post('/api/tasks', {'request': '做一款云纹，连接处粗一些', 'execution_mode': 'rules'})
                assert generated['status'] == 'passed'
                conflict = post('/api/tasks', {'request': '团花，保留中心原来的图案', 'execution_mode': 'rules'})
                assert conflict['status'] == 'needs_confirmation'
                revised = post('/api/tasks/' + conflict['id'] + '/revise', {'unlock_protection': True})
                assert revised['status'] == 'passed' and revised['version'] == 2
                assert revised['params']['protect'] is False
                print_html = get('/api/tasks/' + revised['id'] + '/print').decode()
                assert print_html.count('<section class="sheet">') == 2
                assert '本版条件：版本 2；中心保护：未锁定，允许修改' in print_html
                assert get('/api/tasks/' + revised['id'] + '/export.svg').startswith(b'<svg')
            finally:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
        sources = []
        for folder in ('wenzao', 'geometry', 'web'):
            for path in sorted((source / folder).rglob('*')):
                if path.is_file() and '__pycache__' not in path.parts:
                    sources.append({'path': path.relative_to(source).as_posix(),
                                    'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
        report = {'kind': 'extracted_package_rehearsal', 'stage': manifest['stage'], 'result': 'passed',
                  'archive_sha256': hashlib.sha256(archive_path.read_bytes()).hexdigest(),
                  'fresh_node_install': True, 'python_dependencies': 'current existing environment',
                  'private_model_config': 'absent', 'live_model_calls': 0,
                  'checks': ['manifest hashes', 'ZIP CRC', 'home and static assets', 'rule generation',
                             'protected conflict', 'explicit unlock to version 2', 'two-page print with current conditions', 'SVG export'],
                  'runtime_sources': sources,
                  'notice': 'A rule-mode rehearsal of extracted application sources. Not a fresh Python install, live-model quality evaluation, physical test, or cross-platform test.'}
        (ROOT / 'evidence/package-rehearsal.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        print(json.dumps({k: v for k, v in report.items() if k not in {'runtime_sources', 'notice'}}, ensure_ascii=False))


if __name__ == '__main__':
    main()
