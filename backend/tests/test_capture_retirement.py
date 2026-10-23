from sqlalchemy import create_engine, inspect, text

from app import database


def test_retirement_removes_popup_schema_but_preserves_word_lessons(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'legacy.db').as_posix()}")
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE courses (id INTEGER PRIMARY KEY)'))
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY)'))
        conn.execute(text('CREATE TABLE topics (id INTEGER PRIMARY KEY)'))
        conn.execute(text('INSERT INTO courses VALUES (1)'))
        conn.execute(text('INSERT INTO words VALUES (1)'))
        conn.execute(text('CREATE TABLE word_usages (id INTEGER PRIMARY KEY)'))
        conn.execute(text('INSERT INTO word_usages VALUES (1)'))
        conn.execute(text('CREATE TABLE learning_explanations (id INTEGER PRIMARY KEY)'))
        conn.execute(text('INSERT INTO learning_explanations VALUES (1)'))
        conn.execute(text('''CREATE TABLE context_lessons (
            id INTEGER PRIMARY KEY, course_id INTEGER NOT NULL, word_id INTEGER,
            usage_id INTEGER REFERENCES word_usages(id), content JSON NOT NULL,
            stage INTEGER NOT NULL, revision INTEGER NOT NULL, attempts JSON NOT NULL,
            review_stage INTEGER NOT NULL, next_review DATE, created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL)'''))
        conn.execute(text("""INSERT INTO context_lessons VALUES
            (1,1,1,NULL,'{}',2,4,'[]',1,'2026-10-08','2026-10-07','2026-10-07'),
            (2,1,1,1,'{}',0,0,'[]',0,NULL,'2026-10-07','2026-10-07')"""))
    database._retire_context_capture_schema()
    database._retire_context_capture_schema()
    inspector = inspect(engine)
    assert 'word_usages' not in inspector.get_table_names()
    assert 'learning_explanations' not in inspector.get_table_names()
    assert 'usage_id' not in {c['name'] for c in inspector.get_columns('context_lessons')}
    assert 'topic_id' in {c['name'] for c in inspector.get_columns('context_lessons')}
    with engine.connect() as conn:
        assert conn.execute(text('SELECT id,stage,revision,review_stage,next_review FROM context_lessons')).all() == [(1,2,4,1,'2026-10-08')]
        assert conn.execute(text('SELECT id FROM words')).scalars().all() == [1]
        assert conn.execute(text('PRAGMA foreign_key_check')).all() == []
    engine.dispose()
