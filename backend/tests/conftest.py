import os
os.environ["LINGUA_DATABASE_URL"] = "sqlite://"
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401 -- modelleri Base.metadata'ya kaydeder
from app.database import Base, get_db
from app.main import app
app.state.initialize_db = False
# Historical engine tests remain explicit compatibility tests, not production routes.
app.state.legacy_study = True


@pytest.fixture
def client():
    """Her test icin temiz, in-memory bir DB + ona bagli TestClient.

    StaticPool: in-memory SQLite'in tum baglantilarda ayni veriyi gormesini saglar.
    FK pragma'si database.py'deki global Engine event'i sayesinde burada da aktif.
    """
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture
def language(client):
    """Hazir bir kurs (hedef IT, ana dil TR, yardimci EN) — cogu test buna ihtiyac duyar.

    Test DB'si in-memory ve katalog tohumlanmadigi icin diller ad-hoc olarak yaratilir.
    Donen nesne bir kurs (LanguageRead): id, code='it' vb. icerir.
    """
    return client.post(
        "/languages",
        json={
            "target": {"code": "it", "name": "Italian", "native_name": "Italiano"},
            "native": {"code": "tr", "name": "Turkish", "native_name": "Türkçe"},
            "helpers": [{"code": "en", "name": "English", "native_name": "English"}],
        },
    ).json()


def seed_word_status(client, course_id, word_id, status="reviewing"):
    """Arrange schedule fixtures without bypassing the public learning contract."""
    from app.crud.word import apply_learning_status
    from app.models.word import Word
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    try:
        apply_learning_status(db.get(Word, word_id), status)
        db.commit()
    finally:
        dependency.close()
    return client.get(f"/languages/{course_id}/words/{word_id}")


def native_meaning(course, value="ornek"):
    return [{"language_id": course["native_language"]["id"], "value": value}]


def seed_legacy_entry(model, **fields):
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    try:
        row = model(**fields)
        db.add(row)
        db.commit()
        return row.id
    finally:
        dependency.close()
