from datetime import date, timedelta
import pytest
from app.database import get_db
from app.main import app
from app.models.learning_path import ContextLesson
from app.models.practice import PracticeSession
from app.models.word import Word
from app.models.topic import Topic, TopicStatus


@pytest.fixture
def english(client):
    return client.post('/languages',json={'target':{'code':'en','name':'English','native_name':'English'},'native':{'code':'tr','name':'Turkish','native_name':'Türkçe'}}).json()['id']


def seed(client, cid, *, term='play', status='learning', due=None, topic=False):
    if topic:
        row = client.post(f'/languages/{cid}/topics', json={'title':term,'description':'Personal notes'}).json()
    else:
        native = client.get(f'/languages/{cid}').json()['native_language']['id']
        row = client.post(f'/languages/{cid}/words', json={'term':term,'meanings':[{'language_id':native,'value':'oynamak'}]}).json()
    dep = app.dependency_overrides[get_db]()
    db = next(dep)
    try:
        entry = db.get(Topic if topic else Word, row['id'])
        if topic:
            entry.status = TopicStatus(status)
        else:
            entry.learning_status = status
        entry.next_review_date = due
        db.commit()
    finally:
        dep.close()
    return row['id']


def agenda(client, cid, group, **params):
    return client.get(f'/languages/{cid}/learning-path/agenda', params={'group':group,'day':str(date.today()),**params})


def test_agenda_uses_entry_status_not_legacy_lessons(client, english):
    wid = seed(client, english, due=date.today()-timedelta(days=3))
    dep = app.dependency_overrides[get_db]()
    db = next(dep)
    try:
        for _ in range(4):
            db.add(ContextLesson(course_id=english, word_id=wid, content={'term':'old play','meaning':'old'}, next_review=date.today()-timedelta(days=7)))
        db.commit()
    finally:
        dep.close()
    assert agenda(client, english, 'word_review').json()['total'] == 0
    learning = agenda(client, english, 'word_learning').json()
    assert learning['total'] == 1 and learning['items'][0]['id'] == wid
    assert learning['items'][0]['title'] == 'play' and learning['items'][0]['detail'] == 'oynamak'
    assert learning['items'][0]['next_review'] is None


def test_four_groups_filter_due_dates_and_course_before_pagination(client, english):
    today = date.today()
    wold = seed(client, english, term='old',status='reviewing',due=today-timedelta(days=2))
    wnow = seed(client, english, term='now',status='reviewing',due=today)
    wfuture = seed(client, english, term='future',status='reviewing',due=today+timedelta(days=1))
    seed(client, english, term='undated',status='reviewing')
    seed(client, english, term='new',status='new')
    seed(client, english, term='learned',status='learned',due=today)
    learning = seed(client, english, term='learn')
    tr = seed(client, english, term='Past tense',status='reviewing',due=today,topic=True)
    told = seed(client, english, term='Earlier topic',status='reviewing',due=today-timedelta(days=2),topic=True)
    tl = seed(client, english, term='Questions',topic=True)
    tfuture = seed(client, english,term='Future',status='reviewing',due=today+timedelta(days=1),topic=True)
    seed(client, english,term='Undated',status='reviewing',topic=True)
    other = client.post('/languages',json={'target':{'code':'fr','name':'French','native_name':'Français'},'native':{'code':'tr','name':'Turkish','native_name':'Türkçe'}}).json()['id']
    seed(client,other,status='reviewing',due=today)
    first = agenda(client,english,'word_review',page_size=1).json()
    second = agenda(client,english,'word_review',page_size=1,page=2).json()
    assert first['total'] == second['total'] == 2
    assert first['items'][0]['id'] == wold and second['items'][0]['id'] == wnow
    assert agenda(client,english,'word_learning').json()['items'][0]['id'] == learning
    due_topics = agenda(client,english,'topic_review').json()
    assert [item['id'] for item in due_topics['items']] == [told, tr]
    topic_picker = client.get(f'/languages/{english}/topics/page', params={'mode':'review','page_size':1}).json()
    assert topic_picker['total'] == 2
    assert [item['id'] for item in topic_picker['items']] == [told]
    next_page = client.get(f'/languages/{english}/topics/page', params={'mode':'review','page_size':1,'page':2}).json()
    assert [item['id'] for item in next_page['items']] == [tr]
    local_day = (today + timedelta(days=1)).isoformat()
    for group, resource, query, expected in [
        ('word_review', 'words', {'due_only': 'true'}, {wold, wnow, wfuture}),
        ('topic_review', 'topics', {'mode': 'review'}, {told, tr, tfuture}),
    ]:
        dashboard = agenda(client, english, group, day=local_day).json()
        picker = client.get(f'/languages/{english}/{resource}/page', params={**query, 'due_on': local_day}).json()
        assert dashboard['total'] == picker['total'] == len(expected)
        assert {item['id'] for item in dashboard['items']} == {item['id'] for item in picker['items']} == expected
    assert agenda(client,english,'topic_learning').json()['items'][0]['id'] == tl
    assert agenda(client,english,'word_review',page=3,page_size=1).json()['items'] == []
    assert agenda(client,999,'word_review').status_code == 404
    assert agenda(client,english,'invalid').status_code == 422
    assert agenda(client,english,'word_review',page=0).status_code == 422
    assert agenda(client,english,'word_review',day='not-a-date').status_code == 422


def test_retired_archives_and_transient_practice_are_not_history(client, english):
    dep = app.dependency_overrides[get_db]()
    db = next(dep)
    try:
        db.add(PracticeSession(course_id=english,mode='grammar',state={'program':True}))
        db.add(PracticeSession(course_id=english,mode='grammar',state={}))
        db.commit()
    finally:
        dep.close()
    current = client.post(f'/languages/{english}/practice',json={'mode':'chat'}).json()
    assert client.get(f'/languages/{english}/learning-path/archive').status_code == 404
    assert client.get(f'/languages/{english}/learning-path/archive/learn/1').status_code == 404
    history = client.get(f'/languages/{english}/practice').json()
    assert history == []
    assert client.get(f"/languages/{english}/practice/{current['id']}").status_code == 200
    page = client.get(f'/languages/{english}/practice/history-page').json()
    assert page['total'] == 0 and page['items'] == []
