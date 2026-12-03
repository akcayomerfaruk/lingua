import time
import pytest
from sqlalchemy import create_engine, select, func, text
from app import database
from app.models.practice import PracticeSession
from app.models.learning_path import PronunciationTake
from app.services import transient_practice, practice_ai
from sound_helpers import recording


@pytest.mark.parametrize('mode', sorted(transient_practice.MODES))
def test_opt_in_practice_history_reopens_only_saved_work(client, language, monkeypatch, mode):
    path = f"/languages/{language['id']}/practice"
    source = 'A short morning exercise.'
    session = client.post(path, json={'mode': mode, 'material': source, 'topic': 'Morning exercise'}).json()
    sid = session['id']
    if mode == 'speaking':
        session = client.post(f'{path}/{sid}/actions', json={
            'action': 'transcript', 'revision': session['revision'], 'text': 'My spoken answer.'}).json()
    if mode in ('shadowing', 'pronunciation'):
        monkeypatch.setattr(practice_ai, 'speech', lambda *args: (b'RIFF-reference', 'test'))
        assert client.post(f'{path}/{sid}/audio').content == b'RIFF-reference'
        if mode == 'pronunciation':
            saved = client.post(f'{path}/{sid}/recordings', content=recording(), headers={'content-type': 'audio/wav'})
            assert saved.status_code == 200
        session = client.get(f'{path}/{sid}').json()

    history = f'{path}/history-page?mode={mode}'
    assert client.get(history).json()['total'] == 0
    body = {'action': 'archive_finish', 'revision': session['revision'], 'text': 'Latest text.'}
    response = client.post(f'{path}/{sid}/actions', json=body)
    assert response.status_code == 200, response.text
    archive = response.json()
    assert archive['archive_id'] > 0 and archive['state'] == {}
    assert client.post(f'{path}/{sid}/actions', json=body).json() == archive
    assert client.get(f'{path}/{sid}').status_code == 404
    assert client.get(f'{path}/history-page').json()['total'] == 0
    assert client.get(history + '&search=morning').json()['total'] == 1
    assert client.get(history + '&status=active').json()['total'] == 0
    item = client.get(history).json()['items'][0]
    assert item['id'] == archive['archive_id']
    if mode == 'writing':
        assert item['word_count'] == 2
    if mode in ('shadowing', 'pronunciation'):
        assert item['word_count'] == 4
    if mode == 'speaking':
        assert item['speaking_duration_ms'] is None

    detail = f"{path}/{archive['archive_id']}"
    session = client.get(detail).json()
    assert session['status'] == 'completed'
    assert session['state']['input_material'] == source
    assert client.get(detail.replace(str(language['id']) + '/practice/', '999/practice/', 1)).status_code == 404
    assert client.post(detail + '/actions', json={'action': 'draft', 'revision': session['revision']}).status_code == 409
    if mode in ('writing', 'chat'):
        assert session['state']['draft'] == 'Latest text.'
    if mode == 'speaking':
        assert session['state']['messages'][0]['text'] == 'My spoken answer.'
    if mode in ('shadowing', 'pronunciation'):
        assert client.get(detail + '/audio').content == b'RIFF-reference'
    if mode == 'pronunciation':
        take = client.get(detail + '/recordings').json()[0]['id']
        assert client.get(f'{detail}/recordings/{take}').content == recording()
    assert client.delete(detail).status_code == 204
    assert client.get(history).json()['total'] == 0


def test_audio_and_recordings_exist_only_during_live_session(client, language, monkeypatch):
    path = f"/languages/{language['id']}/practice"
    created = client.post(path, json={'mode': 'pronunciation', 'material': 'A short reference sentence.'}).json()
    sid = created['id']
    monkeypatch.setattr(practice_ai, 'speech', lambda *args: (b'RIFF-reference', 'test'))
    assert client.post(f'{path}/{sid}/audio').content == b'RIFF-reference'
    take = client.post(f'{path}/{sid}/recordings', content=recording(), headers={'content-type': 'audio/wav'}).json()[0]
    assert client.get(f"{path}/{sid}/recordings/{take['id']}").content == recording()
    dependency = client.app.dependency_overrides[database.get_db]()
    db = next(dependency)
    try:
        assert db.scalar(select(func.count()).select_from(PracticeSession)) == 0
        assert db.scalar(select(func.count()).select_from(PronunciationTake)) == 0
    finally:
        dependency.close()
    revision = client.get(f'{path}/{sid}').json()['revision']
    assert client.post(f'{path}/{sid}/actions', json={'action': 'finish', 'revision': revision}).status_code == 200
    assert client.get(f'{path}/{sid}').status_code == 404
    assert client.get(f"{path}/{sid}/recordings/{take['id']}").status_code == 404


def test_discard_during_provider_call_cannot_resurrect_session(client, language, monkeypatch):
    path = f"/languages/{language['id']}/practice"
    sid = client.post(path, json={'mode': 'chat'}).json()['id']
    def provider(*args, **kwargs):
        assert client.post(f'{path}/{sid}/discard').status_code == 204
        return {'reply': 'Late reply', 'correction': ''}, 'test'
    monkeypatch.setattr(practice_ai, 'generate', provider)
    response = client.post(f'{path}/{sid}/actions', json={'action': 'message', 'revision': 0, 'text': 'Hello'})
    assert response.status_code == 404
    assert client.get(f'{path}/{sid}').status_code == 404


def test_idle_orphan_content_expires(client, language):
    path = f"/languages/{language['id']}/practice"
    sid = client.post(path, json={'mode': 'writing', 'material': 'Private draft'}).json()['id']
    assert client.post(f'{path}/{sid}/heartbeat').status_code == 204
    assert client.post(f'/languages/999/practice/{sid}/heartbeat').status_code == 404
    with transient_practice.lock:
        for k, row in transient_practice.rows.items():
            if row.id == sid:
                row.touched = time.monotonic() - transient_practice.IDLE_SECONDS - 1
    transient_practice.prune()
    assert client.get(f'{path}/{sid}').status_code == 404
    assert client.post(f'{path}/{sid}/heartbeat').status_code == 404


def test_retirement_removes_only_independent_practice(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'retire.db').as_posix()}")
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE practice_sessions (id INTEGER PRIMARY KEY, mode TEXT, state TEXT, status TEXT DEFAULT 'completed')"))
        conn.execute(text('CREATE TABLE pronunciation_takes (id INTEGER PRIMARY KEY, session_id INTEGER REFERENCES practice_sessions(id), audio BLOB)'))
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY, term TEXT)'))
        conn.execute(text('CREATE TABLE topics (id INTEGER PRIMARY KEY, title TEXT)'))
        conn.execute(text("INSERT INTO words VALUES (1,'word')"))
        conn.execute(text("INSERT INTO topics VALUES (1,'topic')"))
        conn.exec_driver_sql("INSERT INTO practice_sessions (id,mode,state) VALUES (1,'writing','{}'),(2,'pronunciation','{}'),(3,'grammar','{\"program\":true}'),(4,'writing','{\"program\":true}'),(5,'listening','{}'),(6,'pronunciation','{\"saved_to_history\":true}')")
        conn.execute(text("INSERT INTO pronunciation_takes VALUES (1,2,X'01')"))
        conn.execute(text("INSERT INTO pronunciation_takes VALUES (2,6,X'02')"))
    database._retire_independent_practice()
    database._retire_independent_practice()
    with engine.connect() as conn:
        assert conn.execute(text('SELECT id FROM practice_sessions ORDER BY id')).scalars().all() == [3,4,5,6]
        assert conn.execute(text('SELECT session_id FROM pronunciation_takes')).scalars().all() == [6]
        assert conn.execute(text('SELECT count(*) FROM words')).scalar() == 1
        assert conn.execute(text('SELECT count(*) FROM topics')).scalar() == 1
        assert conn.execute(text('PRAGMA foreign_key_check')).all() == []
    engine.dispose()
