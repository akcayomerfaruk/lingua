import time
from sqlalchemy import create_engine, select, func, text
from app import database
from app.models.practice import PracticeSession
from app.models.learning_path import PronunciationTake
from app.services import transient_practice, practice_ai


def test_audio_and_recordings_exist_only_during_live_session(client, language, monkeypatch):
    path = f"/languages/{language['id']}/practice"
    created = client.post(path, json={'mode': 'pronunciation', 'material': 'A short reference sentence.'}).json()
    sid = created['id']
    monkeypatch.setattr(practice_ai, 'speech', lambda *args: (b'RIFF-reference', 'test'))
    assert client.post(f'{path}/{sid}/audio').content == b'RIFF-reference'
    take = client.post(f'{path}/{sid}/recordings', content=b'voice-take', headers={'content-type': 'audio/webm'}).json()[0]
    assert client.get(f"{path}/{sid}/recordings/{take['id']}").content == b'voice-take'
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
        conn.execute(text('CREATE TABLE practice_sessions (id INTEGER PRIMARY KEY, mode TEXT, state TEXT)'))
        conn.execute(text('CREATE TABLE pronunciation_takes (id INTEGER PRIMARY KEY, session_id INTEGER REFERENCES practice_sessions(id), audio BLOB)'))
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY, term TEXT)'))
        conn.execute(text('CREATE TABLE topics (id INTEGER PRIMARY KEY, title TEXT)'))
        conn.execute(text("INSERT INTO words VALUES (1,'word')"))
        conn.execute(text("INSERT INTO topics VALUES (1,'topic')"))
        conn.exec_driver_sql("INSERT INTO practice_sessions VALUES (1,'writing','{}'),(2,'pronunciation','{}'),(3,'grammar','{\"program\":true}'),(4,'writing','{\"program\":true}'),(5,'listening','{}')")
        conn.execute(text("INSERT INTO pronunciation_takes VALUES (1,2,X'01')"))
    database._retire_independent_practice()
    database._retire_independent_practice()
    with engine.connect() as conn:
        assert conn.execute(text('SELECT id FROM practice_sessions ORDER BY id')).scalars().all() == [3,4,5]
        assert conn.execute(text('SELECT count(*) FROM pronunciation_takes')).scalar() == 0
        assert conn.execute(text('SELECT count(*) FROM words')).scalar() == 1
        assert conn.execute(text('SELECT count(*) FROM topics')).scalar() == 1
        assert conn.execute(text('PRAGMA foreign_key_check')).all() == []
    engine.dispose()
