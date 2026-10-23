"""Manual smoke test against an explicitly isolated backend. Makes billable AI calls.

Usage: python scripts/check-practice-api.py http://127.0.0.1:8011 COURSE_ID
Never use this against the user's production database.
"""
import json
import sys
import urllib.request

root, course_id = sys.argv[1:]
if root != 'http://127.0.0.1:8011':
    raise SystemExit('Use the isolated verification server on 8011.')


def call(path, body=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(root + path, data=data, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=300) as response:
        raw = response.read()
        if 'audio/' in response.headers.get('Content-Type', ''):
            assert raw[:4] == b'RIFF' and len(raw) > 1000
            return {'bytes': len(raw)}
        return json.loads(raw)


path = f'/languages/{course_id}/practice'
for mode in ('grammar', 'reading', 'listening', 'chat'):
    s = call(path, {'mode': mode, 'topic': 'Meeting a friend at a cafe', 'level': 'A2'})
    action = 'message' if mode == 'chat' else 'generate'
    s = call(f"{path}/{s['id']}/actions", {'action': action, 'revision': 0, 'text': 'Hello! What would you like to drink?'})
    print(json.dumps({'mode': mode, 'id': s['id'], 'model': s['state']['active_model'], 'ok': True}), flush=True)
    if mode == 'listening':
        audio = call(f"{path}/{s['id']}/audio", {})
        print(json.dumps({'mode': 'speech', **audio}), flush=True)
    if mode != 'chat':
        s = call(f"{path}/{s['id']}")
        questions = s['state']['material']['questions']
        assert questions and all('answer' not in q for q in questions)
        result = call(f"{path}/{s['id']}/actions", {'action': 'answers', 'revision': s['revision'], 'answers': [0] * len(questions)})
        assert len(result['state']['results']) == len(questions)
