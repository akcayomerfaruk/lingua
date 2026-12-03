import os
import json
import sqlite3
from collections.abc import Generator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.schema import CreateIndex, CreateTable

# SQLite dosyasi backend/ kokunde durur. Tek dosya = kolay yedek/tasima.
# Testler ayri bir DB kullanabilsin diye env ile gecersiz kilinabilir.
SQLALCHEMY_DATABASE_URL = os.getenv("LINGUA_DATABASE_URL", "sqlite:///./lingua.db")

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    # SQLite + FastAPI'nin thread havuzu icin gerekli.
    connect_args={"check_same_thread": False},
)


@event.listens_for(Engine, "connect")
def _enable_sqlite_fk(dbapi_connection, connection_record):
    """SQLite FK kisitlarini denetlemez; ON DELETE CASCADE icin acmamiz gerek."""
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Tum ORM modellerinin ortak tabani."""


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency: istek basina bir DB oturumu acar/kapatir."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Sistemi tohumladigimiz ~6 dil (ogrenme amacli). crud.language.CATALOG_SEED ile ayni;
# dongusel import olmasin diye burada da tutulur.
_CATALOG_SEED: list[tuple[str, str, str]] = [
    ("tr", "Turkish", "Türkçe"),
    ("en", "English", "English"),
    ("it", "Italian", "Italiano"),
    ("es", "Spanish", "Español"),
    ("de", "German", "Deutsch"),
    ("fr", "French", "Français"),
]


def _seed_catalog() -> None:
    """Katalogu seed'e gore tutarli tutar (idempotent).

    - Eksik standart dilleri ekler.
    - is_catalog'u seed uyelegine gore yeniden hesaplar: sadece standart 6 dil
      katalogta gorunur; kullanicinin ad-hoc/ozel kayitlari (orn. 'IELTS') gizlenir.
    """
    codes = [c for c, _, _ in _CATALOG_SEED]
    with engine.begin() as conn:
        for code, name, native in _CATALOG_SEED:
            exists = conn.execute(
                text("SELECT 1 FROM languages WHERE code = :c"), {"c": code}
            ).first()
            if not exists:
                conn.execute(
                    text(
                        "INSERT INTO languages (code, name, native_name, order_index, is_catalog) "
                        "VALUES (:c, :n, :nn, 0, 1)"
                    ),
                    {"c": code, "n": name, "nn": native},
                )
        placeholders = ",".join(f":c{i}" for i in range(len(codes)))
        params = {f"c{i}": c for i, c in enumerate(codes)}
        conn.execute(
            text(
                f"UPDATE languages SET is_catalog = CASE WHEN code IN ({placeholders}) "
                "THEN 1 ELSE 0 END"
            ),
            params,
        )


def ensure_schema() -> None:
    """Hafif otomatik gocum: var olan DB'de eksik kolonlari/verileri ekler (veri korunur).

    create_all yeni tablolari kurar ama mevcut tablolara kolon eklemez; SRS/Alembic
    gelene kadar bu kucuk yardimci tek tek eklemeleri ve tek seferlik veri gocunu ustlenir.
    """
    from app.models.activity import StudyActivity, UserPreferences, CompletionReceipt
    StudyActivity.__table__.create(engine, checkfirst=True)
    UserPreferences.__table__.create(engine, checkfirst=True)
    CompletionReceipt.__table__.create(engine, checkfirst=True)
    if 'archive_id' not in {column['name'] for column in inspect(engine).get_columns('completion_receipts')}:
        with engine.begin() as conn:
            conn.execute(text('ALTER TABLE completion_receipts ADD COLUMN archive_id INTEGER'))
    from app.models.course_deletion import CourseDeletion
    CourseDeletion.__table__.create(engine, checkfirst=True)
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if 'pronunciation_takes' in tables and 'details' not in {c['name'] for c in inspector.get_columns('pronunciation_takes')}:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE pronunciation_takes ADD COLUMN details JSON NOT NULL DEFAULT '{}'"))
    if 'practice_sessions' in tables:
        from app.models.sound import SoundReference
        SoundReference.__table__.create(engine, checkfirst=True)
    if 'courses' in tables:
        from app.models.reading_history import ReadingHistory
        ReadingHistory.__table__.create(engine, checkfirst=True)
        if 'reading_history' in tables and 'checked_answers' not in {c['name'] for c in inspector.get_columns('reading_history')}:
            with engine.begin() as conn:
                conn.execute(text('ALTER TABLE reading_history ADD COLUMN checked_answers JSON'))
    if "languages" not in tables:
        return

    if 'context_lessons' in tables and 'topic_id' not in {c['name'] for c in inspector.get_columns('context_lessons')}:
        with engine.begin() as conn:
            conn.execute(text('ALTER TABLE context_lessons ADD COLUMN topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL'))

    lang_cols = {c["name"] for c in inspector.get_columns("languages")}
    # native_language_id'nin yoklugu = kurs/anlam modeli oncesi eski sema -> tek seferlik gocum.
    legacy = "native_language_id" not in lang_cols

    if legacy:
        # Mevcut tum dil satirlari (kullanicinin ogrendigi hedef diller) = kurslar olacak.
        with engine.begin() as conn:
            legacy_course_ids = [r[0] for r in conn.execute(text("SELECT id FROM languages"))]

    with engine.begin() as conn:
        if "order_index" not in lang_cols:
            conn.execute(
                text("ALTER TABLE languages ADD COLUMN order_index INTEGER NOT NULL DEFAULT 0")
            )
        if "is_catalog" not in lang_cols:
            conn.execute(
                text("ALTER TABLE languages ADD COLUMN is_catalog BOOLEAN NOT NULL DEFAULT 1")
            )
        if "native_language_id" not in lang_cols:
            conn.execute(
                text("ALTER TABLE languages ADD COLUMN native_language_id INTEGER REFERENCES languages(id)")
            )

    # Katalogu her acilista tohumla (idempotent).
    _seed_catalog()
    _ensure_ai_suggestion_cache_table()
    _ensure_learning_session_indexes()

    word_cols: set[str] = set()
    if "words" in tables:
        word_cols = {c["name"] for c in inspector.get_columns("words")}
        word_additions = {
            "lexical_kind": "ALTER TABLE words ADD COLUMN lexical_kind VARCHAR(10) NOT NULL DEFAULT 'word'",
            "learning_status": "ALTER TABLE words ADD COLUMN learning_status VARCHAR(20) NOT NULL DEFAULT 'new'",
            "review_stage": "ALTER TABLE words ADD COLUMN review_stage INTEGER NOT NULL DEFAULT 0",
            "next_review_date": "ALTER TABLE words ADD COLUMN next_review_date DATE",
            "learned_at": "ALTER TABLE words ADD COLUMN learned_at DATETIME",
            "phonetic_native": "ALTER TABLE words ADD COLUMN phonetic_native VARCHAR(200)",
            "pronunciation_note_native": "ALTER TABLE words ADD COLUMN pronunciation_note_native TEXT",
            "level": "ALTER TABLE words ADD COLUMN level VARCHAR(2)",
            "synonyms": "ALTER TABLE words ADD COLUMN synonyms TEXT",
            "antonyms": "ALTER TABLE words ADD COLUMN antonyms TEXT",
            "word_family": "ALTER TABLE words ADD COLUMN word_family TEXT",
            "review_retry_anchor_date": "ALTER TABLE words ADD COLUMN review_retry_anchor_date DATE",
        }
        missing = [sql for col, sql in word_additions.items() if col not in word_cols]
        if missing:
            with engine.begin() as conn:
                for sql in missing:
                    conn.execute(text(sql))
            # phonetic_tr -> phonetic_native (eski kolondaki veriyi tasi).
            if "phonetic_native" not in word_cols and "phonetic_tr" in word_cols:
                with engine.begin() as conn:
                    conn.execute(text("UPDATE words SET phonetic_native = phonetic_tr"))

    if legacy:
        _migrate_legacy_courses(legacy_course_ids, word_cols)

    # 'Kurs = dil satiri' modelinden ayri Course tablosuna tek seferlik gocum.
    needs_course_migration = "words" in tables and "course_id" not in word_cols
    if needs_course_migration:
        _migrate_to_course_table()

    # Ayri, her zaman calisan, idempotent adim: course_id backfill'i daha once
    # (eksik bir surumde) yapilmis ama eski NOT NULL 'language_id' kolonu fiziksel
    # olarak kalmis olabilir -- bu durumda yeni INSERT'ler NOT NULL ihlaliyle patlar.
    # Bagimsiz calismasi, gecmiste yarim kalmis bir gocumu de kendiliginden onarir.
    _drop_legacy_language_id_columns()
    _ensure_review_session_schema()
    _ensure_attempt_feedback_schema()
    _ensure_word_list_indexes()
    _ensure_course_colors()
    _ensure_learning_lifecycle()
    _ensure_label_scopes()
    _ensure_topic_level()
    _ensure_entry_identity()
    with engine.begin() as conn:
        conn.execute(text('PRAGMA user_version=2'))
    _retire_context_capture_schema()
    _retire_curriculum_schema()
    _retire_word_accepted_answers()
    _retire_daily_practice()
    _retire_reading_practice()
    _retire_independent_practice()



def _retire_independent_practice() -> None:
    """Retire transient practice; preserve listening and notebook programs."""
    tables = set(inspect(engine).get_table_names())
    if 'practice_sessions' not in tables:
        return
    predicate = """mode IN ('writing','chat','speaking','shadowing','pronunciation')
        AND CASE WHEN json_valid(state) THEN
            coalesce(json_extract(state, '$.program'), 0) != 1
            AND NOT (status = 'completed' AND coalesce(json_extract(state, '$.saved_to_history'), 0) = 1)
        ELSE 1 END"""
    with engine.begin() as conn:
        if 'pronunciation_takes' in tables:
            conn.execute(text(f'DELETE FROM pronunciation_takes WHERE session_id IN (SELECT id FROM practice_sessions WHERE {predicate})'))
        conn.execute(text(f'DELETE FROM practice_sessions WHERE {predicate}'))


def _retire_reading_practice() -> None:
    """Reading is transient: remove old passages, answers and dependent audio only."""
    tables = set(inspect(engine).get_table_names())
    if 'practice_sessions' not in tables:
        return
    with engine.begin() as conn:
        if 'pronunciation_takes' in tables:
            conn.execute(text("DELETE FROM pronunciation_takes WHERE session_id IN (SELECT id FROM practice_sessions WHERE mode='reading')"))
        conn.execute(text("DELETE FROM practice_sessions WHERE mode='reading'"))


def _retire_daily_practice() -> None:
    """Retire only everyday-language sessions and their dependent audio."""
    tables = set(inspect(engine).get_table_names())
    if 'practice_sessions' not in tables:
        return
    with engine.begin() as conn:
        if 'pronunciation_takes' in tables:
            conn.execute(text("DELETE FROM pronunciation_takes WHERE session_id IN (SELECT id FROM practice_sessions WHERE mode='daily')"))
        conn.execute(text("DELETE FROM practice_sessions WHERE mode='daily'"))


def _retire_word_accepted_answers() -> None:
    """Erase retired word alternatives; retain the empty column for old servers."""
    inspector = inspect(engine)
    if "words" not in inspector.get_table_names():
        return
    if "accepted_answers" not in {c["name"] for c in inspector.get_columns("words")}:
        return
    with engine.begin() as conn:
        conn.execute(text("UPDATE words SET accepted_answers = NULL WHERE accepted_answers IS NOT NULL"))


def _retire_curriculum_schema() -> None:
    """Remove curriculum-only records/references without changing notebook or SRS data."""
    tables = set(inspect(engine).get_table_names())
    with engine.begin() as conn:
        conn.execute(text('DROP TABLE IF EXISTS skill_knowledge'))
        for table, column in [('context_lessons', 'content'), ('practice_sessions', 'state')]:
            if table not in tables:
                continue
            for row_id, raw in conn.execute(text(f'SELECT id, {column} FROM {table}')).all():
                value = json.loads(raw) if isinstance(raw, str) else raw
                if not isinstance(value, dict):
                    continue
                before = json.dumps(value, ensure_ascii=False)
                if table == 'context_lessons':
                    value.pop('scaffold', None)
                    value.pop('support_notes', None)
                    for example in value.get('examples', []):
                        example.pop('grammar', None)
                else:
                    value.pop('learning_profile', None)
                after = json.dumps(value, ensure_ascii=False)
                if before != after:
                    conn.execute(text(f'UPDATE {table} SET {column}=:value WHERE id=:id'),
                                 {'value': after, 'id': row_id})


def _retire_context_capture_schema() -> None:
    """Remove the retired popup's data and schema; keep ordinary word lessons."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if 'context_lessons' in tables:
        columns = {c['name'] for c in inspector.get_columns('context_lessons')}
        if 'usage_id' in columns:
            # The shared rebuild helper uses a dedicated SQLite file connection.
            if not engine.url.database or engine.url.database == ':memory:':
                return
            with engine.begin() as conn:
                conn.execute(text('DELETE FROM context_lessons WHERE usage_id IS NOT NULL'))
            _rebuild_table_without_legacy_column('context_lessons')
    with engine.begin() as conn:
        for table in ('learning_explanations', 'word_usages'):
            if table in tables:
                conn.execute(text(f'DROP TABLE {table}'))


def _ensure_topic_level() -> None:
    """Add optional CEFR level without assigning a level to existing topics."""
    inspector = inspect(engine)
    if "topics" not in inspector.get_table_names():
        return
    if "level" in {column["name"] for column in inspector.get_columns("topics")}:
        return
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE topics ADD COLUMN level VARCHAR(2)"))


def _ensure_label_scopes() -> None:
    """Keep existing word labels and move topic associations to a separate catalog."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "labels" not in tables:
        return
    columns = {column["name"] for column in inspector.get_columns("labels")}
    with engine.begin() as conn:
        if "scope" in columns:
            return
        conn.execute(text("ALTER TABLE labels ADD COLUMN scope VARCHAR(10) NOT NULL DEFAULT 'word'"))
        if "topic_labels" in tables:
            shared = conn.execute(text("""
                SELECT DISTINCT l.id, l.course_id, l.name, l.color, l.order_index, l.created_at
                FROM labels l JOIN topic_labels tl ON tl.label_id = l.id
                WHERE EXISTS (SELECT 1 FROM word_labels wl WHERE wl.label_id = l.id)
            """)).fetchall() if "word_labels" in tables else []
            for label in shared:
                new_id = conn.execute(text("""
                    INSERT INTO labels (course_id, name, color, order_index, created_at, scope)
                    VALUES (:course_id, :name, :color, :order_index, :created_at, 'topic')
                    RETURNING id
                """), dict(label._mapping)).scalar_one()
                conn.execute(text("UPDATE topic_labels SET label_id = :new_id WHERE label_id = :old_id"),
                             {"new_id": new_id, "old_id": label.id})
            conn.execute(text("""
                UPDATE labels SET scope = 'topic'
                WHERE id IN (SELECT label_id FROM topic_labels)
            """))


def _ensure_learning_lifecycle() -> None:
    """One-way, transactional migration; old timestamps and active sessions survive."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    # Inspect before opening the write transaction (also safe with StaticPool).
    word_cols = {c['name'] for c in inspector.get_columns('words')} if 'words' in tables else set()
    topic_cols = {c['name'] for c in inspector.get_columns('topics')} if 'topics' in tables else set()
    with engine.begin() as conn:
        if 'practice_sessions' in tables:
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_study_active ON practice_sessions(course_id, json_extract(state, '$.kind')) WHERE status='active' AND json_extract(state, '$.program')=1"))
        conn.execute(text("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)"))
        if conn.execute(text("SELECT 1 FROM schema_migrations WHERE name='learning_lifecycle_v2'")).first():
            return
        if "words" in tables:
            if "review_completed_at" not in word_cols:
                conn.execute(text("ALTER TABLE words ADD COLUMN review_completed_at DATETIME"))
            conn.execute(text("UPDATE words SET learning_status='reviewing' WHERE learning_status='learned' AND next_review_date IS NOT NULL"))
        if "topics" in tables:
            for name, definition in {
                "review_stage": "INTEGER NOT NULL DEFAULT 0",
                "next_review_date": "DATE", "learned_at": "DATETIME",
                "lesson_json": "TEXT", "legacy_completed_at": "DATETIME",
            }.items():
                if name not in topic_cols:
                    conn.execute(text(f"ALTER TABLE topics ADD COLUMN {name} {definition}"))
            conn.execute(text("UPDATE topics SET legacy_completed_at=completed_at WHERE status='done'"))
            conn.execute(text("UPDATE topics SET status=CASE status WHEN 'not_started' THEN 'new' WHEN 'in_progress' THEN 'learning' WHEN 'done' THEN 'learned' ELSE status END"))
        conn.execute(text("INSERT INTO schema_migrations(name) VALUES ('learning_lifecycle_v2')"))


def _ensure_course_colors() -> None:
    inspector = inspect(engine)
    if "courses" not in inspector.get_table_names():
        return
    if "color" in {column["name"] for column in inspector.get_columns("courses")}:
        return
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE courses ADD COLUMN color VARCHAR(10) NOT NULL DEFAULT 'sage'"))
        ids = list(conn.execute(text("SELECT id FROM courses ORDER BY order_index, id")).scalars())
        for position, course_id in enumerate(ids):
            conn.execute(text("UPDATE courses SET color = :color WHERE id = :id"),
                         {"id": course_id, "color": ("sage", "sand", "blue")[position % 3]})


def _ensure_review_session_schema() -> None:
    """V3 review tablolari/indexi ve legacy review_events nullable kolonlari."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "review_sessions" in tables:
        with engine.begin() as conn:
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_review_sessions_active_course ON review_sessions(course_id) WHERE status = 'active'"))
    if "review_events" not in tables:
        return
    cols = {c["name"] for c in inspector.get_columns("review_events")}
    additions = {
        "session_id": "ALTER TABLE review_events ADD COLUMN session_id INTEGER REFERENCES review_sessions(id) ON DELETE CASCADE",
        "session_item_id": "ALTER TABLE review_events ADD COLUMN session_item_id INTEGER REFERENCES review_session_items(id) ON DELETE CASCADE",
        "scheduled_date": "ALTER TABLE review_events ADD COLUMN scheduled_date DATE",
        "completed_stage": "ALTER TABLE review_events ADD COLUMN completed_stage INTEGER",
        "next_stage": "ALTER TABLE review_events ADD COLUMN next_stage INTEGER",
        "resulting_review_date": "ALTER TABLE review_events ADD COLUMN resulting_review_date DATE",
        "meaning_result": "ALTER TABLE review_events ADD COLUMN meaning_result VARCHAR(24)",
        "context_result": "ALTER TABLE review_events ADD COLUMN context_result VARCHAR(24)",
        "failure_action": "ALTER TABLE review_events ADD COLUMN failure_action VARCHAR(24)",
    }
    with engine.begin() as conn:
        for name, sql in additions.items():
            if name not in cols:
                conn.execute(text(sql))


def _ensure_attempt_feedback_schema() -> None:
    """Yazma cevabının beklenen biçimini ve fark ölçülerini olaylarda sabitler."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    for table in ("learning_events", "review_attempts"):
        if table not in tables:
            continue
        cols = {column["name"] for column in inspector.get_columns(table)}
        additions = {
            "expected_answer": f"ALTER TABLE {table} ADD COLUMN expected_answer TEXT",
            "similarity_percent": f"ALTER TABLE {table} ADD COLUMN similarity_percent INTEGER",
            "edit_distance": f"ALTER TABLE {table} ADD COLUMN edit_distance INTEGER",
        }
        with engine.begin() as conn:
            for name, sql in additions.items():
                if name not in cols:
                    conn.execute(text(sql))


def _ensure_ai_suggestion_cache_table() -> None:
    """AI form-doldurma onerileri icin lokal cache tablosu.

    Bu tablo kullanici verisinin parcasi degil; Gemini/HF gibi kaynaklara ayni kelime
    ve anlam icin tekrar gitmemek amaciyla tutulur. Idempotent oldugu icin mevcut DB'ye
    zarar vermeden her acilista calisir.
    """
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS ai_suggestion_cache (
                    id INTEGER PRIMARY KEY,
                    cache_key TEXT NOT NULL UNIQUE,
                    kind TEXT NOT NULL,
                    term TEXT NOT NULL,
                    target_language_code TEXT NOT NULL,
                    native_language_code TEXT NOT NULL,
                    helper_language_codes TEXT,
                    sense_hint TEXT,
                    provider TEXT,
                    model TEXT,
                    payload_json TEXT NOT NULL,
                    prompt_version TEXT NOT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    last_used_at DATETIME,
                    hit_count INTEGER NOT NULL DEFAULT 0
                )
                """
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_ai_suggestion_cache_kind_term "
                "ON ai_suggestion_cache (kind, term)"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_ai_suggestion_cache_created_at "
                "ON ai_suggestion_cache (created_at)"
            )
        )


def _ensure_learning_session_indexes() -> None:
    """Kalici ogrenme oturumunun SQLite'a ozel kismi: kurs basina tek aktif session."""
    if "learning_sessions" not in inspect(engine).get_table_names():
        return
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_learning_sessions_active_course "
                "ON learning_sessions(course_id) WHERE status = 'active'"
            )
        )


def _ensure_word_list_indexes() -> None:
    """Sayfali kelime listesi filtre ve siralamalari icin birlesik indeksler."""
    if "words" not in inspect(engine).get_table_names():
        return
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_words_course_created_id "
                "ON words(course_id, created_at, id)"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_words_course_status_created_id "
                "ON words(course_id, learning_status, created_at, id)"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_words_course_level "
                "ON words(course_id, level)"
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_words_course_part_of_speech "
                "ON words(course_id, part_of_speech)"
            )
        )


def _migrate_to_course_table() -> None:
    """'Kurs = dil satiri' modelinden ayri Course tablosuna gocer.

    Her Language satiri (native_language_id NOT NULL = eski 'kurs') icin yeni bir
    Course satiri olusturur, yardimci dillerini tasir, ve words/topics/labels/
    review_events uzerindeki eski 'language_id' kolonunu yeni 'course_id'ye esler.
    Eski 'language_id' kolonu NOT NULL oldugu icin (ve ORM artik onu hic doldurmadigi
    icin) yerinde birakilamaz -- yeni INSERT'ler bu kisiti ihlal eder. Bu yuzden
    backfill sonrasi DROP COLUMN ile gercekten kaldirilir (SQLite 3.35+ destekler).
    """
    inspector = inspect(engine)
    target_tables = ["words", "topics", "labels", "review_events"]
    existing = set(inspector.get_table_names())
    cols_before = {
        tbl: {c["name"] for c in inspector.get_columns(tbl)}
        for tbl in target_tables
        if tbl in existing
    }

    with engine.begin() as conn:
        for tbl, cols in cols_before.items():
            if "course_id" not in cols:
                conn.execute(
                    text(
                        f"ALTER TABLE {tbl} ADD COLUMN course_id INTEGER "
                        "REFERENCES courses(id) ON DELETE CASCADE"
                    )
                )

        old_courses = conn.execute(
            text(
                "SELECT id, native_language_id, order_index FROM languages "
                "WHERE native_language_id IS NOT NULL"
            )
        ).mappings().all()

        old_to_new: dict[int, int] = {}
        for row in old_courses:
            result = conn.execute(
                text(
                    "INSERT INTO courses (target_language_id, native_language_id, order_index) "
                    "VALUES (:t, :n, :o)"
                ),
                {"t": row["id"], "n": row["native_language_id"], "o": row["order_index"]},
            )
            new_id = result.lastrowid
            old_to_new[row["id"]] = new_id

            for helper_id, position in conn.execute(
                text(
                    "SELECT helper_language_id, position FROM language_helpers "
                    "WHERE course_language_id = :c"
                ),
                {"c": row["id"]},
            ).all():
                conn.execute(
                    text(
                        "INSERT OR IGNORE INTO course_helpers (course_id, language_id, position) "
                        "VALUES (:c, :h, :p)"
                    ),
                    {"c": new_id, "h": helper_id, "p": position},
                )

        for tbl, cols in cols_before.items():
            if "language_id" not in cols:
                continue
            for old_id, new_id in old_to_new.items():
                conn.execute(
                    text(
                        f"UPDATE {tbl} SET course_id = :new "
                        "WHERE language_id = :old AND course_id IS NULL"
                    ),
                    {"new": new_id, "old": old_id},
                )
    # NOT NULL kisitli eski kolonu kaldir (ayri, her zaman calisan, idempotent adim --
    # bkz. _drop_legacy_language_id_columns).


def _drop_legacy_language_id_columns() -> None:
    """Eski 'kurs = dil satiri' modelinden kalan NOT NULL 'language_id' kolonlarini
    kaldirir. course_id backfill'inin yapilip yapilmadigindan bagimsiz, sadece
    kolonun fiziksel varligina bakar -- bu yuzden yarim kalmis bir gocumu da
    kendiliginden tamamlar (idempotent: kolon yoksa hicbir sey yapmaz).

    SQLite, bir FOREIGN KEY kisitina dahil kolonu duz ALTER TABLE DROP COLUMN ile
    silmeye izin vermez ('language_id' eski FK'siydi). Bu yuzden tabloyu mevcut ORM
    modeline (artik language_id icermiyor) gore yeniden olusturup veriyi tasiriz.
    """
    inspector = inspect(engine)
    target_tables = ["words", "topics", "labels", "review_events"]
    existing = set(inspector.get_table_names())
    for tbl in target_tables:
        if tbl not in existing:
            continue
        cols = {c["name"] for c in inspector.get_columns(tbl)}
        if "language_id" in cols:
            _rebuild_table_without_legacy_column(tbl)


def _rebuild_table_without_legacy_column(table_name: str) -> None:
    """Base.metadata'daki guncel tablo tanimina gore tabloyu yeniden olusturur
    (gecici adla), ortak kolonlardaki veriyi tasir, eskisini silip yeni adini
    eskisiyle degistirir. Indexler de ayrica yeniden olusturulur.

    SQLite'ta PRAGMA foreign_keys, acik bir islem (transaction) icindeyken
    degistirilemez (sessizce yok sayilir). engine.begin() ile kapanmis bir
    SQLAlchemy baglantisi kullanirsak FK denetimi kapanmadan tablo silinip
    yeniden kurulur -- bu da ON DELETE CASCADE'li iliskili satirlarin (orn.
    review_events, word_meanings) yanlislikla silinmesi riskini tasir. Bu yuzden
    burada islemi tamamen SQLAlchemy pool'unun disinda, ham bir sqlite3
    baglantisiyla ve PRAGMA'yi gercekten islem disinda kapatarak yapiyoruz.
    """
    db_path = engine.url.database
    if not db_path:
        return  # in-memory DB (testler ensure_schema'yi hic cagirmaz, ama yine de guvenlik)

    target = Base.metadata.tables[table_name]
    tmp_name = f"{table_name}__rebuild"
    # Bos bir MetaData'ya kopyalarsak FK'lerin hedefledigi diger tablolar (orn.
    # 'courses') bulunamaz; bu yuzden ayni Base.metadata'ya gecici adla ekleyip
    # isimiz bitince kaldiriyoruz.
    tmp_table = target.to_metadata(Base.metadata, name=tmp_name)
    old_columns = {c['name'] for c in inspect(engine).get_columns(table_name)}
    keep_columns = ", ".join(c.name for c in target.columns if c.name in old_columns)
    create_sql = str(CreateTable(tmp_table).compile(dialect=engine.dialect))
    index_sqls = [str(CreateIndex(idx).compile(dialect=engine.dialect)) for idx in tmp_table.indexes]

    raw = sqlite3.connect(db_path)
    raw.isolation_level = None  # autocommit; BEGIN/COMMIT'i elle yonetelim
    try:
        raw.execute("PRAGMA foreign_keys=OFF")  # islem disinda -- gercekten etkili olur
        raw.execute("BEGIN")
        raw.execute(f"DROP TABLE IF EXISTS {tmp_name}")
        raw.execute(create_sql)
        raw.execute(
            f"INSERT INTO {tmp_name} ({keep_columns}) SELECT {keep_columns} FROM {table_name}"
        )
        # Indexleri RENAME'den once, hala gecici adliyken olustur (sql'ler o ada gore
        # derlendi); aksi halde 'CREATE INDEX ... ON {tmp_name}' artik var olmayan
        # bir tabloyu hedefler.
        for sql in index_sqls:
            raw.execute(sql)
        raw.execute(f"DROP TABLE {table_name}")
        raw.execute(f"ALTER TABLE {tmp_name} RENAME TO {table_name}")
        raw.execute("COMMIT")
    except Exception:
        raw.execute("ROLLBACK")
        raise
    finally:
        raw.execute("PRAGMA foreign_keys=ON")
        raw.close()
        Base.metadata.remove(tmp_table)  # gecici tablo tanimini metadata'dan temizle


def _migrate_legacy_courses(course_ids: list[int], word_cols: set[str]) -> None:
    """Eski semadaki verileri yeni modele tasir: kurslara ana dil=TR/yardimci=EN ata,
    eski meaning_native/meaning_english kolonlarini word_meanings tablosuna gocur."""
    with engine.begin() as conn:
        tr_id = conn.execute(text("SELECT id FROM languages WHERE code = 'tr'")).scalar()
        en_id = conn.execute(text("SELECT id FROM languages WHERE code = 'en'")).scalar()
        if tr_id is None:
            return

        for cid in course_ids:
            if cid == tr_id:  # ana dilin kendisi kurs degil
                continue
            conn.execute(
                text(
                    "UPDATE languages SET native_language_id = :tr "
                    "WHERE id = :id AND native_language_id IS NULL"
                ),
                {"tr": tr_id, "id": cid},
            )
            if en_id is not None and en_id != cid:
                conn.execute(
                    text(
                        "INSERT OR IGNORE INTO language_helpers "
                        "(course_language_id, helper_language_id, position) VALUES (:c, :h, 0)"
                    ),
                    {"c": cid, "h": en_id},
                )

        # Kelime anlamlarini gocur (eski kolonlar hala fiziksel olarak duruyorsa).
        has_native = "meaning_native" in word_cols
        has_english = "meaning_english" in word_cols
        if has_native or has_english:
            select_cols = "id" + (", meaning_native" if has_native else "") + (
                ", meaning_english" if has_english else ""
            )
            for row in conn.execute(text(f"SELECT {select_cols} FROM words")).mappings():
                wid = row["id"]
                if has_native and (row["meaning_native"] or "").strip():
                    conn.execute(
                        text(
                            "INSERT OR IGNORE INTO word_meanings (word_id, language_id, value) "
                            "VALUES (:w, :l, :v)"
                        ),
                        {"w": wid, "l": tr_id, "v": row["meaning_native"]},
                    )
                if has_english and en_id is not None and (row["meaning_english"] or "").strip():
                    conn.execute(
                        text(
                            "INSERT OR IGNORE INTO word_meanings (word_id, language_id, value) "
                            "VALUES (:w, :l, :v)"
                        ),
                        {"w": wid, "l": en_id, "v": row["meaning_english"]},
                    )


def _ensure_entry_identity():
    """Never infer an old numeric activity reference is the current entry."""
    from uuid import uuid4
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    with engine.begin() as conn:
        for table in ('words', 'topics'):
            if table not in tables:
                continue
            if 'uid' not in {c['name'] for c in inspector.get_columns(table)}:
                conn.execute(text(f'ALTER TABLE {table} ADD COLUMN uid VARCHAR(36)'))
            for row in conn.execute(text(f'SELECT id FROM {table} WHERE uid IS NULL')).all():
                conn.execute(text(f'UPDATE {table} SET uid=:uid WHERE id=:id'), {'uid': str(uuid4()), 'id': row.id})
            conn.execute(text(f'CREATE UNIQUE INDEX IF NOT EXISTS ix_{table}_uid ON {table}(uid)'))
        if 'study_activities' in tables:
            columns = {c['name'] for c in inspector.get_columns('study_activities')}
            for column in ('recall_correct', 'recall_attempts'):
                if column not in columns:
                    conn.execute(text(f'ALTER TABLE study_activities ADD COLUMN {column} INTEGER'))
            if 'entry_uid' not in {c['name'] for c in inspector.get_columns('study_activities')}:
                conn.execute(text('ALTER TABLE study_activities ADD COLUMN entry_uid VARCHAR(80)'))
            # Preserve legacy grouping/counts but deliberately detach uncertain links.
            conn.execute(text("UPDATE study_activities SET entry_uid='legacy:' || course_id || ':' || kind || ':' || entry_id WHERE entry_uid IS NULL AND entry_id IS NOT NULL"))
            conn.execute(text('CREATE INDEX IF NOT EXISTS ix_study_activities_entry_uid ON study_activities(entry_uid)'))
