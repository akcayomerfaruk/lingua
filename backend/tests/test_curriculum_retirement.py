import json

from sqlalchemy import create_engine, inspect, text

from app import database


def test_curriculum_retirement_preserves_notebook_and_review_state(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'curriculum.db').as_posix()}")
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE skill_knowledge (id INTEGER PRIMARY KEY)'))
        conn.execute(text('INSERT INTO skill_knowledge VALUES (1)'))
        conn.execute(text('CREATE TABLE topics (id INTEGER PRIMARY KEY, title TEXT)'))
        conn.execute(text("INSERT INTO topics VALUES (1, 'My own topic')"))
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY, term TEXT)'))
        conn.execute(text("INSERT INTO words VALUES (1, 'play')"))
        conn.execute(text('CREATE TABLE context_lessons (id INTEGER PRIMARY KEY, content JSON, stage INTEGER, review_stage INTEGER, next_review TEXT)'))
        content = {'term': 'play', 'note': 'Local usage note', 'scaffold': ['subjects'],
                   'support_notes': [{'id': 'subjects'}], 'examples': [{'sentence': 'I play.', 'grammar': ['present']}]}
        conn.execute(text('INSERT INTO context_lessons VALUES (1,:value,2,3,"2026-10-08")'), {'value': json.dumps(content)})
        conn.execute(text('CREATE TABLE practice_sessions (id INTEGER PRIMARY KEY, state JSON, revision INTEGER)'))
        conn.execute(text('INSERT INTO practice_sessions VALUES (1,:value,4)'),
                     {'value': json.dumps({'level': 'A2', 'material': {'passage': 'My text'}, 'learning_profile': {'known_grammar': ['past']}})})
    database._retire_curriculum_schema()
    database._retire_curriculum_schema()
    assert 'skill_knowledge' not in inspect(engine).get_table_names()
    with engine.connect() as conn:
        assert conn.execute(text('SELECT title FROM topics')).scalar() == 'My own topic'
        assert conn.execute(text('SELECT term FROM words')).scalar() == 'play'
        assert conn.execute(text('SELECT stage,review_stage,next_review FROM context_lessons')).one() == (2, 3, '2026-10-08')
        content = json.loads(conn.execute(text('SELECT content FROM context_lessons')).scalar())
        assert content == {'term': 'play', 'note': 'Local usage note', 'examples': [{'sentence': 'I play.'}]}
        assert json.loads(conn.execute(text('SELECT state FROM practice_sessions')).scalar()) == {'level': 'A2', 'material': {'passage': 'My text'}}
        assert conn.execute(text('SELECT revision FROM practice_sessions')).scalar() == 4
        assert conn.execute(text('PRAGMA foreign_key_check')).all() == []
    engine.dispose()
