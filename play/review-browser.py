"""Run a JSON list of render-bridge scenarios; preserve logs and screenshots locally.
Usage: python3 play/review-browser.py .shots/scenarios.json
No browser, dependency, state override or sensor simulator is installed by this runner.
"""
import concurrent.futures
import json
import pathlib
import sys
import urllib.request


def run(job):
    name = job['name']
    payload = {'root': 'ex-hub', 'viewport': {'w': 1440, 'h': 900}, **job['run']}
    request = urllib.request.Request('http://127.0.0.1:4300/run', data=json.dumps(payload).encode(), headers={'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=310) as response:
            result = json.load(response)
    except Exception as error:
        result = {'ok': False, 'error': str(error)}
    pathlib.Path('.shots').mkdir(exist_ok=True)
    pathlib.Path('.shots', name + '.json').write_text(json.dumps(result, ensure_ascii=False, indent=2))
    print(json.dumps({'name': name, **result}, ensure_ascii=False), flush=True)
    return result.get('ok') is True


if __name__ == '__main__':
    jobs = json.loads(pathlib.Path(sys.argv[1]).read_text())
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        passed = list(pool.map(run, jobs))
    sys.exit(0 if all(passed) else 1)
