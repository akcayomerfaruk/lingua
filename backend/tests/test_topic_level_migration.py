from sqlalchemy import create_engine, text

from app import database


def test_existing_topics_keep_their_data_and_start_without_level(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'old-topics.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE topics (id INTEGER PRIMARY KEY, title TEXT, status TEXT)"))
        conn.execute(text("INSERT INTO topics (id, title, status) VALUES (7, 'noun clause', 'learning')"))
    monkeypatch.setattr(database, "engine", engine)
    database._ensure_topic_level()
    database._ensure_topic_level()
    with engine.connect() as conn:
        assert conn.execute(text("SELECT id, title, status, level FROM topics")).all() == [(7, 'noun clause', 'learning', None)]
    engine.dispose()
