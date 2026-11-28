from datetime import timedelta

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.database import Base, get_db
from app.main import app
from app.models.course import Course
from app.models.course_deletion import CourseDeletion
from app.models.word import Word
from app.models.topic import Topic
from app.models.practice import PracticeSession
from app.models.activity import StudyActivity
from app.crud import course as courses
from app.services import transient_practice


def session():
    return app.dependency_overrides[get_db]()


def test_notebook_undo_preserves_identity_and_all_study_data(client, language):
    cid = language['id']
    generator = session()
    db = next(generator)
    word = Word(course_id=cid, term='gatto', learning_status='reviewing', review_stage=2)
    topic = Topic(course_id=cid, title='Past tense')
    db.add_all([word, topic, PracticeSession(course_id=cid, mode='listening', audio=b'audio', state={}),
                StudyActivity(course_id=cid, kind='word', mode='learn', event_key='undo-test')])
    db.commit()
    identity = (word.id, word.uid)
    transient = transient_practice.create(db, cid, 'writing', {'draft': 'keep me'})
    generator.close()
    deletion = client.post(f'/languages/{cid}/deletion').json()
    assert client.get('/languages').json() == []
    assert client.get(f'/languages/{cid}/words').status_code == 404
    assert client.post(f'/languages/{cid}/deletion').json()['token'] == deletion['token']
    assert client.get('/languages/deletions').json()[0]['token'] == deletion['token']
    assert client.post(f"/languages/deletions/{deletion['token']}/undo").json()['id'] == cid
    assert client.post(f"/languages/deletions/{deletion['token']}/undo").status_code == 200
    assert client.get('/languages/deletions').json() == []
    generator = session()
    db = next(generator)
    restored = db.scalar(select(Word).where(Word.course_id == cid))
    assert (restored.id, restored.uid) == identity
    assert restored.review_stage == 2
    assert db.scalar(select(PracticeSession.audio)) == b'audio'
    assert db.scalar(select(func.count()).select_from(Topic)) == 1
    assert db.scalar(select(func.count()).select_from(StudyActivity)) == 1
    assert transient_practice.get(db, cid, transient.id).state == {'draft': 'keep me'}
    transient_practice.discard_course(db, cid)
    generator.close()


def test_expired_deletion_is_finalized_and_clears_transient_content(client, language):
    cid = language['id']
    token = client.post(f'/languages/{cid}/deletion').json()['token']
    generator = session()
    db = next(generator)
    transient = transient_practice.create(db, cid, 'writing', {'draft': 'remove me'})
    db.add(Word(course_id=cid, term='old'))
    db.get(CourseDeletion, token).expires_at = courses.utcnow() - timedelta(seconds=1)
    db.commit()
    assert client.post(f'/languages/deletions/{token}/undo').status_code == 410
    courses.finalize_deletions(db)
    assert db.get(Course, cid) is None
    assert db.scalar(select(func.count()).select_from(Word)) == 0
    assert transient_practice.key(db, transient.id) not in transient_practice.rows
    generator.close()


def test_pending_undo_survives_new_database_session(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'undo.db').as_posix())
    Base.metadata.create_all(engine)
    from app.schemas.language import CourseCreate
    with Session(engine) as db:
        course = courses.create_course(db, CourseCreate(target={'code': 'it', 'name': 'Italian'},
                                                        native={'code': 'tr', 'name': 'Turkish'}))
        token = courses.schedule_deletion(db, course.id).token
        cid = course.id
    engine.dispose()
    with Session(engine) as db:
        assert courses.get_courses(db) == []
        assert courses.undo_deletion(db, token).id == cid
        assert len(courses.get_courses(db)) == 1
    engine.dispose()


@pytest.mark.parametrize('ref', [{'code': 'xx'}, {'code': 'xx', 'name': '   '}])
def test_new_language_requires_name(client, ref):
    assert client.post('/languages', json={'target': ref, 'native': {'code':'tr', 'name':'Turkish'}}).status_code == 400


def test_new_language_native_name_is_optional(client):
    response = client.post('/languages', json={'target': {'code':'xx', 'name':'Example'},
                                               'native': {'code':'tr', 'name':'Turkish'}})
    assert response.status_code == 201
    assert response.json()['target_language']['native_name'] == 'Example'


def test_concurrent_delete_requests_share_one_undo_token(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from app.schemas.language import CourseCreate
    engine = create_engine('sqlite:///' + (tmp_path / 'concurrent.db').as_posix())
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        cid = courses.create_course(db, CourseCreate(target={'code':'it','name':'Italian'},
                                                     native={'code':'tr','name':'Turkish'})).id
    barrier = Barrier(2)

    def schedule(_):
        with Session(engine) as db:
            commit = db.commit
            def together():
                barrier.wait(timeout=10)
                commit()
            db.commit = together
            return courses.schedule_deletion(db, cid).token

    with ThreadPoolExecutor(max_workers=2) as pool:
        tokens = list(pool.map(schedule, range(2)))
    assert tokens[0] == tokens[1]
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(CourseDeletion)) == 1
    engine.dispose()


def test_deletion_schema_migration_is_additive_and_idempotent(tmp_path, monkeypatch):
    import app.database as database
    from app.schemas.language import CourseCreate
    engine = create_engine('sqlite:///' + (tmp_path / 'old.db').as_posix())
    Base.metadata.create_all(engine)
    monkeypatch.setattr(database, 'engine', engine)
    database.ensure_schema()
    # A pre-revision database already has the historical compatibility columns.
    # Remove only the new, empty table to recreate that actual upgrade baseline.
    CourseDeletion.__table__.drop(engine)
    with Session(engine) as db:
        cid = courses.create_course(db, CourseCreate(target={'code':'it','name':'Italian'},
                                                     native={'code':'tr','name':'Turkish'})).id
        word = Word(course_id=cid, term='keep', review_stage=3)
        db.add(word)
        db.commit()
        uid = word.uid
    database.ensure_schema()
    database.ensure_schema()
    with Session(engine) as db:
        assert db.scalar(select(Word.uid)) == uid
        assert db.scalar(select(Word.review_stage)) == 3
        assert db.scalar(select(func.count()).select_from(CourseDeletion)) == 0
    engine.dispose()
