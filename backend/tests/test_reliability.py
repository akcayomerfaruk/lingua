from conftest import native_meaning
import copy
import json
import os
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import pytest
from sqlalchemy import create_engine, select, func
from sqlalchemy.orm import Session
from app.database import Base, get_db
from app.main import app, create_app
from app.models.word import Word
from app.models.topic import Topic
from app.models.activity import StudyActivity
from app.models.learning_path import ContextLesson
from app.services import backups, practice_ai
from app.crud.learning_path import normal
from test_learning_path import english, provider, new_word, start, complete, action, ordered_indexes, ARRANGE, CONTENT
from test_study_program import update_row


@pytest.mark.parametrize('kind', ['word', 'topic'])
def test_complete_lifecycle_and_statistics(client, english, provider, kind):
    if kind == 'word':
        eid = new_word(client, english)
    else:
        eid = client.post(f'/languages/{english}/topics', json={'title':'Personal topic','description':'Study description'}).json()['id']
    model = Word if kind == 'word' else Topic
    for cycle in range(6):
        if cycle:
            update_row(model, eid, next_review_date=date.today())
        lesson = client.post(f'/languages/{english}/learning-path/lessons', json={f'{kind}_id':eid}).json()
        done = complete(client, english, lesson)
        assert done['stage'] == 3
    row = client.get(f'/languages/{english}/{kind}s/{eid}').json()
    assert row['learning_status' if kind == 'word' else 'status'] == 'learned'
    assert row['next_review_date'] is None
    today = client.get(f'/languages/{english}/stats/daily').json()[-1]
    assert today['learned'] == today['reviewed'] == 1
    gen = app.dependency_overrides[get_db](); db = next(gen)
    assert db.scalar(select(func.count()).select_from(StudyActivity)) == 6
    gen.close()
    details = client.get(f'/languages/{english}/stats/activity?day={date.today()}').json()
    assert details[f'reviewed_{kind}s'][0]['id'] == eid


def test_resume_and_explicit_restart(client, english, provider):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, ARRANGE[0])).json()
    opened = client.post(f"/languages/{english}/learning-path/lessons/{lesson['id']}/open").json()
    assert opened['progress'] == [1, 0] and opened['revision'] == lesson['revision']
    reset = action(client, english, opened, 'restart').json()
    assert reset['stage'] == 0 and reset['progress'] == [0, 0]


def test_word_picker_removes_completed_entries_and_schedules_their_return(client, english, provider):
    word_id = new_word(client, english)
    base = f'/languages/{english}/words/page'
    learn = {'status': ['new', 'learning'], 'search': 'play'}
    review = {'due_only': True, 'search': 'play', 'part_of_speech': 'verb'}
    assert client.get(base, params=learn).json()['total'] == 1
    lesson = start(client, english, word_id)
    assert client.get(base, params=learn).json()['total'] == 1
    complete(client, english, lesson)
    assert client.get(base, params=learn).json()['total'] == 0
    assert client.get(base, params=review).json()['total'] == 0
    update_row(Word, word_id, next_review_date=date.today())
    assert client.get(base, params=review).json()['items'][0]['id'] == word_id
    assert client.get(base, params={**review, 'part_of_speech': 'noun'}).json()['total'] == 0
    complete(client, english, start(client, english, word_id))
    assert client.get(base, params=review).json()['total'] == 0
    activity = client.get(f'/languages/{english}/stats/activity?day={date.today()}').json()
    for mode in ('learned', 'reviewed'):
        assert activity[f'{mode}_words'][0]['id'] == word_id
        assert datetime.fromisoformat(activity[f'{mode}_word_times'][str(word_id)]).tzinfo == timezone.utc
    update_row(Word, word_id, next_review_date=date.today())
    assert client.get(base, params=review).json()['items'][0]['id'] == word_id


@pytest.mark.parametrize('choice,progress', [('preserve',[1,0]),('reset',[0,0])])
def test_edit_requires_choice_and_refreshes_content(client, english, provider, choice, progress):
    wid = new_word(client, english)
    lesson = action(client, english, start(client, english, wid), 'next').json()
    lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, ARRANGE[0])).json()
    endpoint = f'/languages/{english}/words/{wid}'
    native = client.get(f'/languages/{english}').json()['native_language']['id']
    body = {'meanings':[{'language_id':native,'value':'new saved sense'}]}
    assert client.patch(endpoint,json=body).json()['detail']['code'] == 'study_progress_choice'
    assert client.get(endpoint).json()['meanings'][0]['value'] == 'oynamak'
    assert client.patch(endpoint,json={**body,'study_progress':choice}).status_code == 200
    path = f"/languages/{english}/learning-path/lessons/{lesson['id']}"
    assert client.get(path).status_code == 409
    assert action(client, english, lesson, 'help').status_code == 409
    updated = client.post(path+'/open').json()
    assert updated['content']['meaning'] == 'new saved sense'
    assert updated['progress'] == progress


def test_failed_refresh_never_serves_old_content(client, english, provider, monkeypatch):
    wid = new_word(client,english); lesson=start(client,english,wid)
    assert client.patch(f'/languages/{english}/words/{wid}',json={'level':'B2'}).status_code == 200
    def failed(*a,**kw): raise practice_ai.AIUnavailable()
    monkeypatch.setattr(practice_ai,'generate',failed)
    path=f"/languages/{english}/learning-path/lessons/{lesson['id']}"
    assert client.post(path+'/open').status_code == 503
    assert client.get(path).status_code == 409


@pytest.mark.parametrize('kind,model', [('word',Word),('topic',Topic)])
def test_difficult_review_follows_normal_plan(client, english, provider, kind, model):
    eid = (new_word(client, english) if kind == 'word' else
           client.post(f'/languages/{english}/topics', json={'title':'Past tense','description':'Past events'}).json()['id'])
    base = f'/languages/{english}'
    body = {f'{kind}_id':eid}
    complete(client, english, client.post(f'{base}/learning-path/lessons', json=body).json())
    update_row(model, eid, review_stage=2, next_review_date=date.today())
    done = complete(client, english, client.post(f'{base}/learning-path/lessons', json=body).json(), hint=True)
    assert done['stage'] == 3 and done['assisted'] >= 3
    row = client.get(f'{base}/{kind}s/{eid}').json()
    assert row['review_stage'] == 3 and (date.fromisoformat(row['next_review_date'])-date.today()).days == 14


@pytest.mark.parametrize('left,right,equal', [("We're here.",'Were here.',False),('I play.','i play!',True),("I’m here", "I'm here",True),('re-sign','resign',False),('café','cafe',False)])
def test_meaning_sensitive_comparison(left,right,equal):
    assert (normal(left)==normal(right)) is equal


def test_privacy_opt_in_records_metadata_only(client,english):
    base=f'/languages/{english}/practice'
    for enabled in (False,True):
        client.patch('/settings/privacy',json={'record_practice_activity':enabled})
        row=client.post(base,json={'mode':'writing','material':'private secret draft'}).json()
        assert client.post(f"{base}/{row['id']}/actions",json={'action':'finish','revision':row['revision']}).status_code==200
    gen=app.dependency_overrides[get_db]();db=next(gen)
    events=list(db.scalars(select(StudyActivity)))
    assert len(events)==1 and events[0].mode=='writing'
    assert 'private' not in repr(events[0].__dict__)
    gen.close()
    assert client.get(f'/languages/{english}/stats/daily').json()[-1]['practiced']==1


def test_backup_restore_round_trip_and_invalid_file(tmp_path):
    engine=create_engine(f"sqlite:///{(tmp_path/'original.db').as_posix()}")
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.exec_driver_sql("INSERT INTO languages(code,name,native_name,order_index,is_catalog) VALUES ('en','English','English',0,1)")
    saved=backups.snapshot(engine)
    info=backups.stage(engine,saved.read_bytes())
    assert info['courses']==0
    with pytest.raises(Exception):backups.stage(engine,b'not sqlite')
    with engine.begin() as conn:conn.exec_driver_sql("UPDATE languages SET name='changed'")
    backups.queue_restore(engine,info['token']);backups.prepare_startup(engine)
    with engine.connect() as conn:assert conn.exec_driver_sql('SELECT name FROM languages').scalar()=='English'
    assert len(list((tmp_path/'backups').glob('before-restore-*')))==1
    engine.dispose()


def test_import_does_not_create_database(tmp_path):
    path=tmp_path/'must-not-exist.db'
    env={**os.environ,'LINGUA_DATABASE_URL':f'sqlite:///{path.as_posix()}'}
    subprocess.run([sys.executable,'-c','import app.main'],env=env,check=True,timeout=20)
    assert not path.exists()


def test_production_retires_legacy_mutation(client, monkeypatch):
    monkeypatch.setattr(app.state,'legacy_study',False)
    assert client.post('/languages/1/review-sessions/current').status_code==410
    assert client.post('/languages/1/topic-study/current').status_code==410
    assert client.post('/languages/1/words/1/review',json={'result':'known'}).status_code==410


def test_production_development_switch_disabled(client,english,provider):
    lesson=action(client,english,start(client,english,new_word(client,english)),'next').json()
    assert action(client,english,lesson,'dev_write').status_code==400


def test_blank_notebook_input_rejected(client,english):
    assert client.post(f'/languages/{english}/words',json={'term':'  '}).status_code==422
    assert client.post(f'/languages/{english}/topics',json={'title':'  '}).status_code==422


@pytest.mark.parametrize('choice,stage', [('preserve',1),('reset',0)])
def test_topic_edit_refresh(client, english, provider, choice, stage):
    topic=client.post(f'/languages/{english}/topics',json={'title':'Topic','description':'Old description'}).json()
    lesson=client.post(f'/languages/{english}/learning-path/lessons',json={'topic_id':topic['id']}).json()
    lesson=action(client,english,lesson,'next').json()
    path=f"/languages/{english}/topics/{topic['id']}"
    assert client.patch(path,json={'description':'New description'}).status_code==409
    assert client.patch(path,json={'description':'New description','study_progress':choice}).status_code==200
    updated=client.post(f"/languages/{english}/learning-path/lessons/{lesson['id']}/open").json()
    assert updated['content']['meaning']=='New description' and updated['stage']==stage


def test_reading_metadata_is_opt_in_and_idempotent(client,english):
    import uuid
    path=f'/languages/{english}/reading/finish'
    assert client.post(path,json={'run_id':str(uuid.uuid4())}).status_code==200
    assert client.get(f'/languages/{english}/stats/daily').json()[-1]['practiced']==0
    client.patch('/settings/privacy',json={'record_practice_activity':True})
    run=str(uuid.uuid4())
    for _ in range(2): assert client.post(path,json={'run_id':run}).status_code==200
    assert client.get(f'/languages/{english}/stats/daily').json()[-1]['practiced']==1


def test_deleted_word_keeps_activity_and_backfill_is_idempotent(client,english,provider):
    from app.services.study import backfill
    wid=new_word(client,english);complete(client,english,start(client,english,wid))
    gen=app.dependency_overrides[get_db]();db=next(gen)
    backfill(db);db.commit();backfill(db);db.commit()
    assert db.scalar(select(func.count()).select_from(StudyActivity))==1
    gen.close()
    assert client.delete(f'/languages/{english}/words/{wid}').status_code==204
    assert client.get(f'/languages/{english}/stats/daily').json()[-1]['learned']==1


def test_create_does_not_publish_content_if_source_changes_during_generation(client,english,provider,monkeypatch):
    wid=new_word(client,english)
    original=practice_ai.generate
    def edited(*args,**kwargs):
        result=original(*args,**kwargs)
        update_row(Word,wid,term='changed')
        return result
    monkeypatch.setattr(practice_ai,'generate',edited)
    assert client.post(f'/languages/{english}/learning-path/lessons',json={'word_id':wid}).status_code==409
    assert client.get(f'/languages/{english}/learning-path/lessons').json()==[]


def test_completed_schedule_survives_source_refresh(client,english,provider):
    wid=new_word(client,english);complete(client,english,start(client,english,wid))
    update_row(Word,wid,review_stage=2,next_review_date=date.today())
    done=complete(client,english,start(client,english,wid),hint=True)
    assert client.patch(f'/languages/{english}/words/{wid}',json={'level':'B2'}).status_code==200
    refreshed=client.post(f"/languages/{english}/learning-path/lessons/{done['id']}/open").json()
    assert refreshed['stage']==0 and refreshed['next_review']==done['next_review']


def test_restore_rejects_future_schema_and_invalid_structure(tmp_path):
    from contextlib import closing
    import sqlite3
    path=tmp_path/'future.db'
    engine=create_engine(f'sqlite:///{path.as_posix()}');Base.metadata.create_all(engine);engine.dispose()
    with closing(sqlite3.connect(path)) as conn:conn.execute('PRAGMA user_version=999')
    with pytest.raises(Exception,match='invalid_backup'):backups.inspect_backup(path)


def test_production_legacy_reads_also_retired(client,monkeypatch):
    monkeypatch.setattr(app.state,'legacy_study',False)
    assert client.get('/languages/1/review-sessions/overview').status_code==410


def test_expired_transient_session_returns_not_found(client,english,monkeypatch):
    from app.services import transient_practice
    row=client.post(f'/languages/{english}/practice',json={'mode':'writing','material':'short private draft'}).json()
    now=transient_practice.time.monotonic()
    monkeypatch.setattr(transient_practice.time,'monotonic',lambda:now+transient_practice.IDLE_SECONDS+1)
    assert client.get(f"/languages/{english}/practice/{row['id']}").status_code==404


@pytest.mark.parametrize('case', json.loads((Path(__file__).parent/'fixtures/answer_reference.json').read_text(encoding='utf-8')), ids=lambda c:c['id'])
def test_reference_exact_matching(case):
    assert (normal(case['sentence'])==normal(case['answer'])) is case['exact']


def test_reveal_is_assistance_but_never_correct_progress(client,english,provider):
    lesson=action(client,english,start(client,english,new_word(client,english)),'next').json()
    result=action(client,english,lesson,'reveal').json()
    assert result['assisted']==1 and result['progress']==[0,0]


@pytest.mark.parametrize('kind', ['word', 'topic'])
def test_recreated_entry_never_inherits_deleted_history(client, english, provider, kind):
    def create():
        return new_word(client, english) if kind == 'word' else client.post(f'/languages/{english}/topics', json={'title':'Topic','description':'Study description'}).json()['id']
    eid = create()
    lesson = client.post(f'/languages/{english}/learning-path/lessons', json={f'{kind}_id':eid}).json()
    complete(client, english, lesson)
    assert client.delete(f'/languages/{english}/{kind}s/{eid}').status_code == 204
    replacement = create()
    assert replacement == eid  # Exercise SQLite rowid reuse, not merely different IDs.
    details = client.get(f'/languages/{english}/stats/activity?day={date.today()}').json()
    assert details[f'learned_{kind}s'] == []
    lesson = client.post(f'/languages/{english}/learning-path/lessons', json={f'{kind}_id':replacement}).json()
    complete(client, english, lesson)
    assert client.get(f'/languages/{english}/stats/daily').json()[-1]['learned'] == 2


@pytest.mark.parametrize('field', ['meanings', 'term'])
def test_word_null_required_fields_are_validation_errors(client, english, field):
    wid = new_word(client, english)
    assert client.patch(f'/languages/{english}/words/{wid}', json={field:None}).status_code == 422


def test_phonetic_update_refreshes_open_lesson_without_reset(client, english, provider):
    wid = new_word(client, english)
    lesson = action(client, english, start(client, english, wid), 'next').json()
    assert client.patch(f'/languages/{english}/words/{wid}', json={'phonetic':'new IPA'}).status_code == 200
    opened = client.post(f"/languages/{english}/learning-path/lessons/{lesson['id']}/open").json()
    assert opened['content']['phonetic'] == 'new IPA'
    assert opened['stage'] == lesson['stage']
    assert action(client, english, lesson, 'help').status_code == 409


def test_finish_receipt_survives_content_release_and_process_memory_loss(client, english):
    from app.services import transient_practice
    client.patch('/settings/privacy',json={'record_practice_activity':True})
    row = client.post(f'/languages/{english}/practice', json={'mode':'writing','material':'private text'}).json()
    path = f"/languages/{english}/practice/{row['id']}"
    body = {'action':'finish','revision':row['revision'],'request_id':'original'}
    first = client.post(path+'/actions', json=body)
    assert first.status_code == 200 and first.json()['state'] == {}
    transient_practice.rows.clear()
    retry = client.post(path+'/actions', json={**body, 'request_id':'retry'})
    assert retry.status_code == 200 and retry.json() == first.json()
    assert client.get(path).status_code == 404
    assert client.post(path+'/heartbeat').status_code in (200,204)
    assert client.get(f'/languages/{english}/stats/daily').json()[-1]['practiced'] == 1


def test_identity_migration_is_idempotent_and_does_not_guess_old_links(monkeypatch):
    import app.database as database
    from sqlalchemy import text
    engine = create_engine('sqlite://')
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY)'))
        conn.execute(text('INSERT INTO words VALUES (1)'))
        conn.execute(text('CREATE TABLE study_activities (id INTEGER PRIMARY KEY, course_id INTEGER, kind TEXT, entry_id INTEGER)'))
        conn.execute(text("INSERT INTO study_activities VALUES (1,1,'word',1)"))
    database._ensure_entry_identity()
    with engine.connect() as conn:
        uid = conn.execute(text('SELECT uid FROM words')).scalar()
        assert conn.execute(text('SELECT entry_uid FROM study_activities')).scalar() != uid
    database._ensure_entry_identity()
    with engine.connect() as conn:
        assert conn.execute(text('SELECT uid FROM words')).scalar() == uid
    engine.dispose()


@pytest.mark.parametrize('field,value', [('native',None),('helpers',[]),('target',{'id':1}),('color','blue'),('order_index',None)])
def test_course_structure_is_immutable(client, english, field, value):
    path = f'/languages/{english}'
    before = client.get(path).json()
    assert client.patch(path, json={field:value}).status_code == 422
    assert client.get(path).json() == before


def test_recall_counts_distinguish_assisted_completion(client, english, provider):
    wid = new_word(client,english)
    done = complete(client,english,start(client,english,wid),hint=True)
    assert done['recall_correct'] == 0 and done['recall_attempts'] == 5
    fresh = start(client,english,wid)
    gen = app.dependency_overrides[get_db](); db = next(gen)
    queue = db.get(ContextLesson, fresh['id']).content['run']['queues'][1]
    assert queue[-1]['sentence'] not in [e['sentence'] for e in CONTENT['write']]
    assert 'review_sentences' not in fresh['content']
    gen.close()
    done = complete(client,english,fresh)
    assert done['recall_correct'] == 5 and done['recall_attempts'] == 5


def test_production_edits_do_not_invoke_retired_engines(client, english, monkeypatch):
    from app.crud import learning_session, review_session
    def forbidden(*args, **kwargs): raise AssertionError('retired engine called')
    monkeypatch.setattr(app.state,'legacy_study',False)
    monkeypatch.setattr(learning_session,'invalidate_word_attempts',forbidden)
    monkeypatch.setattr(review_session,'reconcile_word_leaving_review',forbidden)
    wid = new_word(client,english)
    assert client.patch(f'/languages/{english}/words/{wid}',json={'term':'updated'}).status_code == 200
    assert client.delete(f'/languages/{english}/words/{wid}').status_code == 204


def test_topic_page_filters_sorting_and_clamps_page(client, english):
    for title,level in [('Zulu','A2'),('Alpha','A1'),('Beta','A1')]:
        client.post(f'/languages/{english}/topics',json={'title':title,'level':level,'description':'Study description'})
    url = f'/languages/{english}/topics/page?level=A1&sort=term_desc&page_size=1'
    data = client.get(url).json()
    assert data['total'] == 2 and data['items'][0]['title'] == 'Beta'
    data = client.get(url+'&page=99').json()
    assert data['page'] == 2 and data['items'][0]['title'] == 'Alpha'
    assert client.get(url+'&search=%25').json()['total'] == 0


def test_restore_failure_after_copy_rolls_back_on_next_start(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path/'live.db').as_posix()}")
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.exec_driver_sql("INSERT INTO languages(code,name,native_name,order_index,is_catalog) VALUES ('en','Backup','English',0,1)")
    info = backups.stage(engine, backups.snapshot(engine).read_bytes())
    with engine.begin() as conn: conn.exec_driver_sql("UPDATE languages SET name='Live' WHERE code='en'")
    backups.queue_restore(engine,info['token'])
    backups.prepare_startup(engine)
    # Simulate process death before finish_startup, including partial migration writes.
    with engine.begin() as conn: conn.exec_driver_sql("UPDATE languages SET name='Partial' WHERE code='en'")
    backups.prepare_startup(engine)
    with engine.connect() as conn:
        assert conn.exec_driver_sql("SELECT name FROM languages WHERE code='en'").scalar() == 'Live'
    assert not (tmp_path/'backups/pending.json').exists()
    engine.dispose()


def test_restore_commit_does_not_rollback_on_next_start(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path/'live.db').as_posix()}")
    Base.metadata.create_all(engine)
    info = backups.stage(engine,backups.snapshot(engine).read_bytes())
    backups.queue_restore(engine,info['token']);backups.prepare_startup(engine)
    backups.finish_startup(engine)
    with engine.begin() as conn: conn.exec_driver_sql("UPDATE languages SET name='Post restore' WHERE code='en'")
    backups.prepare_startup(engine)
    with engine.connect() as conn:
        assert conn.exec_driver_sql("SELECT name FROM languages WHERE code='en'").scalar() == 'Post restore'
    engine.dispose()


def test_failed_automatic_backup_does_not_block_startup(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path/'live.db').as_posix()}")
    Base.metadata.create_all(engine)
    def full(*args, **kwargs): raise OSError('disk full')
    monkeypatch.setattr(backups,'snapshot',full)
    backups.prepare_startup(engine)
    engine.dispose()


def test_automatic_backups_share_daily_limit_and_keep_five_copies(tmp_path, monkeypatch):
    clock = datetime(2026, 10, 23, 9, tzinfo=timezone.utc)

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return clock.astimezone(tz)

    monkeypatch.setattr(backups, 'datetime', Clock)
    engine = create_engine(f"sqlite:///{(tmp_path/'live.db').as_posix()}")
    Base.metadata.create_all(engine)
    root = tmp_path / 'backups'
    try:
        manual = backups.snapshot(engine)
        backups.prepare_startup(engine)
        first = list(root.glob('automatic-*.sqlite3'))
        assert len(first) == 1
        os.utime(first[0], (clock.timestamp(), clock.timestamp()))
        for _ in range(10):
            backups.prepare_startup(engine)
            backups.periodic_snapshot(engine)
        clock += timedelta(hours=23, minutes=59)
        backups.prepare_startup(engine)
        backups.periodic_snapshot(engine)
        assert list(root.glob('automatic-*.sqlite3')) == first

        clock += timedelta(minutes=1)
        for day in range(1, 7):
            if day > 1:
                clock += timedelta(days=1)
            backups.periodic_snapshot(engine)
            newest = max(root.glob('automatic-*.sqlite3'))
            os.utime(newest, (clock.timestamp(), clock.timestamp()))
            backups.prepare_startup(engine)
            assert len(list(root.glob('automatic-*.sqlite3'))) == min(day + 1, 5)
        remaining = sorted(root.glob('automatic-*.sqlite3'))
        assert remaining[0].name.startswith('automatic-20261025T')
        assert remaining[-1].name.startswith('automatic-20261029T')
        assert manual.exists()
        for saved in remaining:
            backups.inspect_backup(saved)
    finally:
        engine.dispose()


def test_production_lifespan_initializes_and_preserves_database(tmp_path, monkeypatch):
    import app.database as database
    import app.main as main
    from sqlalchemy.orm import sessionmaker
    from fastapi.testclient import TestClient
    engine = create_engine(f"sqlite:///{(tmp_path/'production.db').as_posix()}",connect_args={'check_same_thread':False})
    monkeypatch.setattr(database,'engine',engine)
    monkeypatch.setattr(main,'engine',engine)
    monkeypatch.setattr(database,'SessionLocal',sessionmaker(bind=engine))
    production = main.create_app()
    with TestClient(production) as client:
        cid = client.post('/languages',json={'target':{'code':'en'},'native':{'code':'tr'}}).json()['id']
        word = client.post(f'/languages/{cid}/words',json={'term':'persisted','meanings':native_meaning(client.get(f'/languages/{cid}').json())}).json()
        assert client.post(f'/languages/{cid}/learning-sessions/current').status_code == 410
    with TestClient(production) as client:
        assert client.get(f"/languages/{cid}/words/{word['id']}").json()['term'] == 'persisted'
    engine.dispose()


@pytest.mark.parametrize('kind,field', [('topics','title'),('topics','label_ids'),('topics','order_index'),('topics','status'),('labels','name'),('labels','order_index')])
def test_explicit_null_cannot_clear_required_fields(client, english, kind, field):
    body = {'title':'Topic','description':'Study description'} if kind == 'topics' else {'name':'Label'}
    created = client.post(f'/languages/{english}/{kind}',json=body).json()
    path = f"/languages/{english}/{kind}/{created['id']}"
    assert client.patch(path,json={field:None}).status_code == 422
    assert client.patch(path,json={}).status_code == 200


def test_missing_meaning_language_is_validation_error(client, english):
    body = {'term':'word','meanings':[{'language_id':99999,'value':'meaning'}]}
    assert client.post(f'/languages/{english}/words',json=body).status_code == 422
    wid = new_word(client,english)
    assert client.patch(f'/languages/{english}/words/{wid}',json={'meanings':body['meanings']}).status_code == 422
    assert client.patch(f'/languages/{english}/words/{wid}',json={'meanings':[]}).json()['detail']['code'] == 'missing_meaning'


def test_invalid_restore_releases_write_gate(client, english):
    assert client.post('/settings/restore',json={'token':'invalid'}).status_code == 400
    assert client.post(f'/languages/{english}/topics',json={'title':'After failed restore','description':'Study description'}).status_code == 201


def test_topic_counts_are_course_scoped(client, english):
    client.post(f'/languages/{english}/topics',json={'title':'One','description':'Study description'})
    assert client.get(f'/languages/{english}/topics/counts').json() == {'total':1,'new':1,'learning':0,'reviewing':0,'learned':0}



def test_restore_drains_inflight_writes_and_blocks_new_ones(client, english, monkeypatch):
    import threading
    import time
    from concurrent.futures import ThreadPoolExecutor
    from app.crud import topic
    entered, release, committed = threading.Event(), threading.Event(), threading.Event()
    original = topic.create_topic
    def delayed(*args, **kwargs):
        entered.set()
        assert release.wait(10)
        result = original(*args, **kwargs)
        committed.set()
        return result
    def queue(*args):
        assert committed.is_set()
    monkeypatch.setattr(topic,'create_topic',delayed)
    monkeypatch.setattr(backups,'queue_restore',queue)
    monkeypatch.setattr(app.state,'restore_pending',False)
    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(client.post,f'/languages/{english}/topics',json={'title':'In flight','description':'Study description'})
        assert entered.wait(5)
        restoring = pool.submit(client.post,'/settings/restore',json={'token':'0'*32})
        try:
            deadline = time.monotonic()+5
            while not app.state.restore_pending and time.monotonic() < deadline:
                time.sleep(.01)
            assert app.state.restore_pending and not restoring.done()
            assert client.post(f'/languages/{english}/topics',json={'title':'Blocked','description':'Study description'}).status_code == 409
        finally:
            release.set()
        assert first.result(timeout=10).status_code == 201
        assert restoring.result(timeout=10).status_code == 200
