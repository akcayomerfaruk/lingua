from conftest import native_meaning, seed_legacy_entry
from datetime import date, timedelta
import uuid

from conftest import seed_word_status
from app.database import get_db
from app.main import app
from app.models.word import Word
from app.models.topic import Topic
from app.crud import topic_study, review_session


def update_row(model, id, **fields):
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    try:
        row = db.get(model, id)
        for field, value in fields.items():
            setattr(row, field, value)
        db.commit()
    finally:
        dependency.close()


def test_review_failure_retry_success_and_final_mastery(client, language):
    lid = language['id']
    word = {'id': seed_legacy_entry(Word, course_id=lid, term='cat')}
    seed_word_status(client, lid, word['id'])
    update_row(Word, word['id'], review_stage=1, next_review_date=date.today()-timedelta(days=1))
    root = f'/languages/{lid}/review-sessions'
    session = client.post(root+'/current').json()
    item = session['items'][0]
    assert item['item_status'] == 'awaiting_decision'  # missing data never advances
    assert client.get(f"/languages/{lid}/words/{word['id']}").json()['review_stage'] == 1
    endpoint = f"{root}/{session['id']}/items/{item['id']}/decision"
    result = client.post(endpoint, json={'action':'retry_tomorrow'}).json()
    stored = client.get(f"/languages/{lid}/words/{word['id']}").json()
    assert stored['review_stage'] == 1
    assert stored['next_review_date'] == str(date.today()+timedelta(days=1))
    assert client.post(endpoint, json={'action':'success'}).status_code == 409
    client.post(f"{root}/{session['id']}/complete")
    update_row(Word, word['id'], next_review_date=date.today())
    session = client.post(root+'/current').json()
    endpoint = f"{root}/{session['id']}/items/{session['items'][0]['id']}/decision"
    assert client.post(endpoint, json={'action':'success'}).status_code == 200
    stored = client.get(f"/languages/{lid}/words/{word['id']}").json()
    assert stored['next_review_date'] == str(date.today()+timedelta(days=7))
    assert stored['learning_status'] == 'reviewing'
    client.post(f"{root}/{session['id']}/complete")
    update_row(Word, word['id'], review_stage=4, next_review_date=date.today())
    session = client.post(root+'/current').json()
    client.post(f"{root}/{session['id']}/items/{session['items'][0]['id']}/decision", json={'action':'success'})
    stored = client.get(f"/languages/{lid}/words/{word['id']}").json()
    assert stored['learning_status'] == 'learned'
    assert stored['review_completed_at'] and stored['learned_at']
    assert stored['next_review_date'] is None


def test_topic_program_persists_requires_success_and_respects_revision(client, language, monkeypatch):
    lid = language['id']
    material = {'title':'Past tense', 'passage':'Use past forms for completed actions.', 'questions':[
        {'question':'Yesterday I ...', 'options':['walked','walk'], 'answer':0, 'explanation':'Past action.', 'evidence':''}]}
    monkeypatch.setattr(topic_study.practice_ai, 'generate', lambda *args: (material, 'test-model'))
    for n in range(6):
        client.post(f'/languages/{lid}/topics', json={'title':f'Past {n}', 'description':'Past events', 'status':'learning'})
    root = f'/languages/{lid}/topic-study'
    session = client.post(root+'/current?kind=learn').json()
    assert len(session['state']['items']) == 5
    assert client.post(root+'/current?kind=learn').json()['id'] == session['id']
    def act(action, answers=[]):
        nonlocal session
        payload = {'revision':session['revision'], 'request_id':str(uuid.uuid4()), 'action':action, 'answers':answers}
        response = client.post(f"{root}/{session['id']}/actions", json=payload)
        if response.status_code == 200:
            session = response.json()
        return response
    assert act('generate').status_code == 200
    assert 'answer' not in session['state']['items'][0]['material']['questions'][0]
    assert act('answers', [1]).status_code == 200
    assert act('success').status_code == 409
    topic_id = session['state']['items'][0]['topic_id']
    assert client.get(f'/languages/{lid}/topics/{topic_id}').json()['status'] == 'learning'
    assert act('retry').status_code == 200
    assert act('answers', [0]).status_code == 200
    assert act('success').status_code == 200
    topic = client.get(f'/languages/{lid}/topics/{topic_id}').json()
    assert topic['status'] == 'reviewing'
    assert topic['next_review_date'] == str(date.today()+timedelta(days=1))
    assert len(client.get(root+'/overview').json()['today']) == 1
    stale = client.post(f"{root}/{session['id']}/actions", json={'revision':0, 'request_id':str(uuid.uuid4()), 'action':'generate'})
    assert stale.status_code == 409
    # Ordinary practice actions cannot modify scheduled study sessions.
    assert client.post(f"/languages/{lid}/practice/{session['id']}/actions", json={'revision':session['revision'], 'action':'finish'}).status_code == 400


def test_free_practice_only_selects_reviewing_and_learned(client, language):
    lid = language['id']
    new = client.post(f'/languages/{lid}/words', json={'term':'new', 'meanings':native_meaning(language)}).json()
    ready = client.post(f'/languages/{lid}/words', json={'term':'ready', 'meanings':native_meaning(language)}).json()
    seed_word_status(client, lid, ready['id'])
    root = f'/languages/{lid}/practice'
    assert client.post(root,json={'mode':'listening','source':'selected','word_ids':[new['id']]}).status_code == 400
    result = client.post(root,json={'mode':'chat','source':'notebook','word_selection':'manual','word_ids':[ready['id']], 'topic_selection':'none'}).json()
    assert result['state']['words'] == ['ready']
    assert result['state']['topics'] == []
    result = client.post(root,json={'mode':'listening','source':'free','word_ids':[ready['id']]}).json()
    assert result['state']['words'] == []


def test_missing_initial_word_data_cannot_graduate(client, language):
    lid = language['id']
    word = {'id': seed_legacy_entry(Word, course_id=lid, term='unknown')}
    client.patch(f"/languages/{lid}/words/{word['id']}/status", json={'status':'learning'})
    root = f'/languages/{lid}/learning-sessions'
    session = client.post(root+'/current').json()
    task = session['current_task']
    response = client.post(f"{root}/{session['id']}/answer", json={'attempt_token':task['attempt_token'], 'question_type':'intro'})
    assert response.status_code == 200
    assert response.json()['session']['summary_items'] == []
    assert client.post(f"{root}/{session['id']}/complete", json={'learned_word_ids':[word['id']]}).status_code == 409
    assert client.get(f"/languages/{lid}/words/{word['id']}").json()['learning_status'] == 'learning'


def test_topic_review_decision_and_replay(client, language, monkeypatch):
    lid = language['id']
    material = {'title':'Review', 'passage':'A rule.', 'questions':[{'question':'Choose', 'options':['a','b'], 'answer':0, 'explanation':'a is correct', 'evidence':''}]}
    monkeypatch.setattr(topic_study.practice_ai, 'generate', lambda *args:(material,'test-model'))
    topic = client.post(f'/languages/{lid}/topics', json={'title':'Topic','description':'Past events'}).json()
    update_row(Topic, topic['id'], status='reviewing', review_stage=1, next_review_date=date.today()-timedelta(days=1))
    root = f'/languages/{lid}/topic-study'
    session = client.post(root+'/current?kind=review').json()
    for action, answers in [('generate',[]),('answers',[1])]:
        session = client.post(f"{root}/{session['id']}/actions", json={'revision':session['revision'],'request_id':str(uuid.uuid4()),'action':action,'answers':answers}).json()
    assert client.get(f"/languages/{lid}/topics/{topic['id']}").json()['review_stage'] == 1
    payload = {'revision':session['revision'],'request_id':str(uuid.uuid4()),'action':'success'}
    endpoint = f"{root}/{session['id']}/actions"
    assert client.post(endpoint, json=payload).status_code == 200
    assert client.post(endpoint, json=payload).status_code == 200
    stored = client.get(f"/languages/{lid}/topics/{topic['id']}").json()
    assert stored['review_stage'] == 2
    assert stored['next_review_date'] == str(date.today()+timedelta(days=7))
    assert client.get(f'/languages/999/topic-study/{session["id"]}').status_code == 404
