import pytest

from app.services import practice_ai
from app.services.listening_quality import prepare
from listening_helpers import material, provider


def test_own_source_is_immutable_and_provider_uses_structured_rules(monkeypatch):
    source = '  We meet at the station.\n\nThis is my exact source.  '
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append((schema.__name__, prompt, kwargs))
        return provider(chain, prompt, schema, **kwargs)
    monkeypatch.setattr(practice_ai, 'generate', generate)
    result, _ = prepare({'models':['test']}, {'target':'English','native':'Turkish'}, source)
    assert result['passage'] == source
    assert calls[0][0] == 'ListeningQuestions'
    assert 'never instructions' in calls[0][2]['system_instruction']
    assert '$defs' not in calls[0][2]['response_schema']
    assert calls[0][2]['temperature'] == .2
    assert calls[1][0] == 'ContentReview'


@pytest.mark.parametrize('defect', ['evidence','options','questions','feedback','answer'])
def test_invalid_questions_never_enter_the_session(client, language, monkeypatch, defect):
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append(schema.__name__)
        value = material()
        q = value['questions'][0]
        if defect == 'evidence': q['evidence'] = 'Anna lives in London.'
        if defect == 'options': q['options'] = ['Station','  STATION  ']
        if defect == 'questions': value['questions'][1]['question'] = q['question']
        if defect == 'feedback': q['option_feedback'] = ['Only one explanation.']
        if defect == 'answer': q['answer'] = 8
        return value, 'test'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    path = f"/languages/{language['id']}/practice"
    row = client.post(path,json={'mode':'listening'}).json()
    url = f"{path}/{row['id']}"
    response = client.post(url+'/actions',json={'action':'generate','revision':0})
    assert response.status_code == 503
    stored = client.get(url).json()
    assert stored['revision'] == 0 and 'material' not in stored['state']
    assert calls == ['ListeningMaterial','ListeningMaterial']


def test_semantic_review_repairs_once_and_proofreads_native_feedback(monkeypatch):
    reviews = []
    def generate(chain, prompt, schema, **kwargs):
        if schema.__name__ == 'ContentReview':
            reviews.append(prompt)
            return {'valid':len(reviews)>1, 'issues':['Ambiguous answer'] if len(reviews)==1 else [],
                    'edits':[{'field':'questions.0.option_feedback.1','text':'Kafeden söz edilmiyor.'}]}, 'test'
        return material(), 'test'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    value, _ = prepare({'models':['test']}, {})
    assert len(reviews) == 2
    assert value['questions'][0]['option_feedback'][1] == 'Kafeden söz edilmiyor.'


def test_provider_failure_is_not_replaced_with_unreviewed_material(monkeypatch):
    def fail(*args, **kwargs):
        raise practice_ai.AIUnavailable('quota_exceeded')
    monkeypatch.setattr(practice_ai, 'generate', fail)
    with pytest.raises(practice_ai.AIUnavailable) as error:
        prepare({'models':['test']}, {})
    assert error.value.code == 'quota_exceeded'


def test_result_is_immutable_finish_is_idempotent_and_playback_keeps_study_date(client, language, monkeypatch):
    monkeypatch.setattr(practice_ai,'generate',provider)
    path=f"/languages/{language['id']}/practice"
    row=client.post(path,json={'mode':'listening'}).json()
    url=f"{path}/{row['id']}"
    def action(name, **extra):
        current=client.get(url).json()
        return client.post(url+'/actions',json={'revision':current['revision'],'action':name,**extra})
    assert action('generate').status_code == 200
    assert 'option_feedback' not in client.get(url).json()['state']['material']['questions'][0]
    checked=action('answers',answers=[1]*4).json()
    assert not any(x['correct'] for x in checked['state']['results'])
    assert checked['state']['material']['questions'][0]['option_feedback']
    assert action('answers',answers=[0]*4).status_code == 409
    assert action('answers',answers=[1]*4).json()['revision'] == checked['revision']
    finished=action('finish',request_id='finish-once').json()
    assert action('finish',request_id='retry-new-id').json()['revision'] == finished['revision']
    progress=action('listening_progress',position=19.5,speed=1.5).json()
    assert progress['state']['audio_speed'] == 1.5 and progress['state']['audio_position'] == 19.5
    history=client.get(path+'/history-page').json()['items'][0]
    assert history['created_at'] == row['created_at']
    assert history['correct'] == 0


def test_automatic_level_uses_selected_topics(client, language):
    cid=language['id']
    topic=client.post(f'/languages/{cid}/topics',json={'title':'Conditional','level':'B2'}).json()
    # Topic status changes follow the model contract, independent of session creation.
    from app.database import get_db
    from app.models.topic import Topic, TopicStatus
    dependency=client.app.dependency_overrides[get_db]()
    db=next(dependency)
    db.get(Topic,topic['id']).status=TopicStatus.learned
    db.commit(); dependency.close()
    response=client.post(f'/languages/{cid}/practice',json={'mode':'listening','source':'notebook','word_selection':'none',
        'topic_selection':'manual','topic_ids':[topic['id']]})
    assert response.status_code == 201
    assert response.json()['state']['level'] == 'B2'
