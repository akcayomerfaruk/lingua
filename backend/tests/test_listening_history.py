import io
import wave

from app import database
from app.services import practice_ai, transient_practice
from app.models.practice import PracticeSession


from listening_helpers import provider

def prepare(client, language, monkeypatch):
    monkeypatch.setattr(practice_ai, 'generate', provider)
    path = f"/languages/{language['id']}/practice"
    row = client.post(path, json={'mode': 'listening'}).json()
    assert row['id'] > 0
    url = f"{path}/{row['id']}"
    assert client.post(f'{url}/actions', json={'action': 'generate', 'revision': 0}).status_code == 200
    return path, url, row['id']


def test_resume_partial_answers_audio_and_completed_study_without_provider(client, language, monkeypatch):
    path, url, sid = prepare(client, language, monkeypatch)
    calls = []
    output = io.BytesIO()
    with wave.open(output, 'wb') as wav:
        wav.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
        wav.writeframes(b'\0\0' * 542000)
    recording = output.getvalue()
    monkeypatch.setattr(practice_ai, 'speech', lambda *args: (calls.append(1) or recording, 'test-tts'))
    assert client.get(f'{url}/audio').status_code == 404
    assert client.get(f'{path}/history-page').json()['items'][0]['audio_duration_seconds'] is None
    assert client.post(f'{url}/audio').content == recording
    revision = client.get(url).json()['revision']
    row = client.post(f'{url}/actions', json={'action': 'listening_progress', 'revision': revision,
        'selections': [0, 0, 0, 0], 'position': 12.5, 'speed': 0.75}).json()
    # Simulate losing all process-local practice. Listening must remain in SQLite.
    with transient_practice.lock:
        transient_practice.rows.clear()
    reopened = client.get(url).json()
    assert reopened['state']['selections'] == [0, 0, 0, 0]
    assert reopened['state']['audio_position'] == 12.5
    assert reopened['state']['audio_speed'] == 0.75
    dependency = client.app.dependency_overrides[database.get_db]()
    db = next(dependency)
    try:
        assert db.get(PracticeSession, sid).audio == recording
    finally:
        dependency.close()
    checked = client.post(f'{url}/actions', json={'action': 'answers', 'revision': row['revision'], 'answers': [0, 0, 0, 0]}).json()
    finished = client.post(f'{url}/actions', json={'action': 'finish', 'revision': checked['revision']}).json()
    assert finished['status'] == 'completed'
    assert client.get(f'{url}/audio').content == recording
    assert client.post(f'{url}/audio').content == recording
    assert len(calls) == 1
    assert client.get(url).json()['state']['results'][0]['correct']
    replay = client.post(f'{url}/actions', json={'action': 'listening_progress', 'revision': finished['revision'], 'position': 0})
    assert replay.status_code == 200
    item = client.get(f'{path}/history-page').json()['items'][0]
    assert item['has_audio'] and item['correct'] == 4 and item['title'] == 'A train journey'
    assert item['audio_duration_seconds'] == 67.75
    assert client.get(f'{path}/history-page?status=active').json()['total'] == 0
    assert client.get(f'{path}/history-page?status=completed').json()['total'] == 1


def test_history_isolation_filter_pagination_and_delete(client, language, monkeypatch):
    path, url, sid = prepare(client, language, monkeypatch)
    for _ in range(5):
        client.post(path, json={'mode': 'listening', 'topic': 'Another exercise'})
    assert client.get(f'{path}/history-page?page_size=5').json()['total'] == 6
    assert len(client.get(f'{path}/history-page?page=2&page_size=5').json()['items']) == 1
    assert client.get(f'{path}/history-page?search=train').json()['items'][0]['id'] == sid
    assert client.get(f'{path}/history-page?search=%25').json()['total'] == 0
    assert client.get(f'{path}/history-page?mode=writing').json()['total'] == 0
    other = client.post('/languages', json={'target': {'code': 'de', 'name': 'German', 'native_name': 'Deutsch'},
        'native': {'code': 'tr', 'name': 'Turkish', 'native_name': 'Türkçe'}}).json()['id']
    assert client.get(f'/languages/{other}/practice/history-page').json()['total'] == 0
    assert client.get(f'/languages/{other}/practice/{sid}').status_code == 404
    assert client.get(f'/languages/{other}/practice/{sid}/audio').status_code == 404
    assert client.delete(f'/languages/{other}/practice/{sid}').status_code == 404
    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404
    assert client.get(f'{url}/audio').status_code == 404
    assert client.get(f'{path}/history-page').json()['total'] == 5


def test_progress_validation_and_completed_audio_does_not_spend_quota(client, language, monkeypatch):
    _, url, _ = prepare(client, language, monkeypatch)
    for selections in [[2], [-1], [], [0, 1]]:
        assert client.post(f'{url}/actions', json={'action': 'listening_progress', 'revision': 1, 'selections': selections}).status_code == 400
    assert client.post(f'{url}/actions', json={'action': 'listening_progress', 'revision': 1, 'position': -1}).status_code == 422
    checked = client.post(f'{url}/actions', json={'action': 'answers', 'revision': 1, 'answers': [0, 0, 0, 0]}).json()
    assert client.post(f'{url}/actions', json={'action': 'listening_progress', 'revision': checked['revision'], 'selections': [1]}).status_code == 400
    finished = client.post(f'{url}/actions', json={'action': 'finish', 'revision': checked['revision']}).json()
    monkeypatch.setattr(practice_ai, 'speech', lambda *args: (_ for _ in ()).throw(AssertionError('Must not generate')))
    assert client.post(f'{url}/audio').status_code == 409
    assert client.post(f'{url}/actions', json={'action': 'answers', 'revision': finished['revision'], 'answers': [1]}).status_code == 409
