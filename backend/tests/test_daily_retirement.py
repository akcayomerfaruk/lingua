from sqlalchemy import create_engine, text
from app import database
from app.models.practice import PracticeSession


def test_daily_retirement_is_idempotent_and_preserves_other_data(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'retire.db').as_posix()}")
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE practice_sessions (id INTEGER PRIMARY KEY, mode TEXT, state TEXT)'))
        conn.execute(text('CREATE TABLE pronunciation_takes (id INTEGER PRIMARY KEY, session_id INTEGER REFERENCES practice_sessions(id), audio BLOB)'))
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY, term TEXT)'))
        conn.execute(text("INSERT INTO words VALUES (1,'devastated')"))
        conn.execute(text("INSERT INTO practice_sessions VALUES (1,'daily','daily-content'), (2,'writing','writing-draft')"))
        conn.execute(text("INSERT INTO pronunciation_takes VALUES (1,1,X'01'), (2,2,X'02')"))
    database._retire_daily_practice()
    database._retire_daily_practice()
    with engine.connect() as conn:
        assert conn.execute(text('SELECT * FROM practice_sessions')).all() == [(2,'writing','writing-draft')]
        assert conn.execute(text('SELECT * FROM pronunciation_takes')).all() == [(2,2,b'\x02')]
        assert conn.execute(text('SELECT * FROM words')).all() == [(1,'devastated')]
        assert conn.execute(text('PRAGMA foreign_key_check')).all() == []
    engine.dispose()


def test_daily_retirement_handles_empty_database(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'empty.db').as_posix()}")
    monkeypatch.setattr(database, 'engine', engine)
    database._retire_daily_practice()
    engine.dispose()


def test_retired_mode_rejected_and_legacy_records_hidden(client, language):
    cid = language['id']
    prefix = f'/languages/{cid}/practice'
    assert client.post(prefix, json={'mode':'daily'}).status_code == 422
    dependency = client.app.dependency_overrides[database.get_db]()
    db = next(dependency)
    try:
        row = PracticeSession(course_id=cid, mode='daily', state={})
        db.add(row); db.commit(); sid=row.id
    finally:
        dependency.close()
    assert client.get(f'{prefix}/{sid}').status_code == 404
    assert client.get(prefix).json() == []
    assert client.get(prefix+'/history-page').json()['total'] == 0
    assert client.get(f'/languages/{cid}/practice-summary').json() == []
