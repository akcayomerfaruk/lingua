from sqlalchemy import create_engine, inspect, text

from app import database


def test_retirement_erases_word_alternatives_and_preserves_exercise_answers(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'legacy.db').as_posix()}")
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY, term TEXT, accepted_answers TEXT)'))
        conn.execute(text("INSERT INTO words VALUES (1, 'color', 'colour'), (2, 'play', NULL)"))
        conn.execute(text('CREATE TABLE context_lessons (id INTEGER PRIMARY KEY, content TEXT)'))
        conn.execute(text('INSERT INTO context_lessons VALUES (1, :content)'),
                     {'content': '{"accepted": ["I play football.", "I play soccer."]}'})
    database._retire_word_accepted_answers()
    database._retire_word_accepted_answers()
    with engine.connect() as conn:
        assert conn.execute(text('SELECT * FROM words ORDER BY id')).all() == [(1, 'color', None), (2, 'play', None)]
        assert conn.execute(text('SELECT content FROM context_lessons')).scalar_one() == '{"accepted": ["I play football.", "I play soccer."]}'
    engine.dispose()


def test_retirement_does_not_add_column_to_new_database(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'new.db').as_posix()}")
    monkeypatch.setattr(database, 'engine', engine)
    database._retire_word_accepted_answers()
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY, term TEXT)'))
    database._retire_word_accepted_answers()
    assert {column['name'] for column in inspect(engine).get_columns('words')} == {'id', 'term'}
    engine.dispose()
