from sqlalchemy import create_engine, text

from app import database


def test_scope_migration_preserves_and_splits_existing_links(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'old-labels.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE labels (id INTEGER PRIMARY KEY, course_id INTEGER, name TEXT, color TEXT, order_index INTEGER, created_at TEXT)"))
        conn.execute(text("CREATE TABLE word_labels (word_id INTEGER, label_id INTEGER)"))
        conn.execute(text("CREATE TABLE topic_labels (topic_id INTEGER, label_id INTEGER)"))
        conn.execute(text("INSERT INTO labels VALUES (1, 1, 'shared', NULL, 0, '2026-09-29'), (2, 1, 'topic only', NULL, 1, '2026-09-29'), (3, 1, 'word only', NULL, 2, '2026-09-29')"))
        conn.execute(text("INSERT INTO word_labels VALUES (10, 1), (10, 3)"))
        conn.execute(text("INSERT INTO topic_labels VALUES (20, 1), (21, 2)"))

    monkeypatch.setattr(database, "engine", engine)
    database._ensure_label_scopes()
    database._ensure_label_scopes()
    with engine.connect() as conn:
        labels = conn.execute(text("SELECT name, scope FROM labels ORDER BY id")).all()
        word_links = conn.execute(text("SELECT label_id FROM word_labels ORDER BY label_id")).scalars().all()
        topic_links = conn.execute(text("SELECT l.name, l.scope FROM topic_labels tl JOIN labels l ON l.id = tl.label_id ORDER BY tl.topic_id")).all()
    assert labels == [('shared', 'word'), ('topic only', 'topic'), ('word only', 'word'), ('shared', 'topic')]
    assert word_links == [1, 3]
    assert topic_links == [('shared', 'topic'), ('topic only', 'topic')]
    engine.dispose()
