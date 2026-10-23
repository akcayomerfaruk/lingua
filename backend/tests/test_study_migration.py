from sqlalchemy import create_engine, text
import app.database as database


def test_lifecycle_migration_preserves_schedule_history_and_is_idempotent(monkeypatch):
    engine = create_engine('sqlite://')
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY, learning_status TEXT, review_stage INTEGER, next_review_date DATE, learned_at DATETIME, review_retry_anchor_date DATE)'))
        conn.execute(text("INSERT INTO words VALUES (1,'learned',2,'2026-10-01','2026-09-01','2026-09-24'),(2,'learned',5,NULL,'2026-08-01',NULL),(3,'learning',0,NULL,NULL,NULL)"))
        conn.execute(text('CREATE TABLE topics (id INTEGER PRIMARY KEY, status TEXT, completed_at DATETIME)'))
        conn.execute(text("INSERT INTO topics VALUES (1,'not_started',NULL),(2,'in_progress',NULL),(3,'done','2026-09-10')"))
    database._ensure_learning_lifecycle()
    with engine.connect() as conn:
        first = list(conn.execute(text('SELECT * FROM words')))
        assert tuple(first[0])[:6] == (1,'reviewing',2,'2026-10-01','2026-09-01','2026-09-24')
        assert first[1].learning_status == 'learned'
        assert conn.execute(text('SELECT status FROM topics ORDER BY id')).scalars().all() == ['new','learning','learned']
        assert conn.execute(text('SELECT legacy_completed_at FROM topics WHERE id=3')).scalar() == '2026-09-10'
    database._ensure_learning_lifecycle()
    with engine.connect() as conn:
        assert list(conn.execute(text('SELECT * FROM words'))) == first
    engine.dispose()
