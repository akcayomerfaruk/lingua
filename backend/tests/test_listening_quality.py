import io
import wave

import pytest

from app.services import practice_ai
from app.services.listening_quality import narration, prepare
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


def test_listening_options_repair_the_text_before_review_and_narrate_title_first(client, language, monkeypatch):
    options = {'duration_seconds': 30, 'theme': 'science', 'format': 'news'}
    calls, speech_calls = [], []
    text = 'We meet at the station.' + ' We take the train and visit our friends.' * 7

    def generate(chain, prompt, schema, **kwargs):
        calls.append((schema.__name__, prompt))
        value, model = provider(chain, prompt, schema, **kwargs)
        if len(calls) == 2:
            value['passage'] = text
        return value, model

    def speech(chain, passage, **kwargs):
        speech_calls.append(passage)
        return b'RIFF-saved', 'test-tts'

    monkeypatch.setattr(practice_ai, 'generate', generate)
    monkeypatch.setattr(practice_ai, 'speech', speech)
    path = f"/languages/{language['id']}/practice"
    row = client.post(path, json={'mode': 'listening', 'listening_options': options}).json()
    url = f"{path}/{row['id']}"
    assert row['state']['listening_options'] == options
    response = client.post(url + '/actions', json={'action': 'generate', 'revision': row['revision']})
    assert response.status_code == 200
    saved = response.json()['state']['material']
    assert saved['title'] == 'A train journey' and saved['passage'] == text
    assert [name for name, _ in calls] == ['ListeningMaterial', 'ListeningMaterial', 'ContentReview']
    assert '55-80 whitespace-separated words' in calls[0][1]
    assert 'Theme: science; text format: news' in calls[0][1]
    assert 'combined text had 8 words' in calls[1][1]
    assert client.post(url + '/audio').content == b'RIFF-saved'
    assert client.get(url + '/audio').content == b'RIFF-saved'
    assert speech_calls == [f'A train journey.\n\n{text}']


def test_listening_rejects_an_unmet_duration_after_one_repair(monkeypatch):
    monkeypatch.setattr(practice_ai, 'generate', provider)
    with pytest.raises(practice_ai.AIUnavailable) as error:
        prepare({'models':['test']}, {}, options={'duration_seconds':300, 'theme':'auto', 'format':'auto'})
    assert error.value.code == 'listening_duration_unmet'


def test_listening_does_not_repeat_an_existing_first_line_title():
    text = 'A train journey\n\nWe meet at the station.'
    assert narration({'title':'A train journey', 'passage':text}) == text


@pytest.mark.parametrize(('first', 'correction', 'expected'), [(240, None, 240), (205, 245, 245), (205, 198, 205)])
def test_long_listening_keeps_ready_audio_when_questions_are_retried(client, language, monkeypatch, first, correction, expected):
    original = 'We meet at the station. The train leaves after lunch.'
    revised = 'We meet at the station. The train leaves at noon.'
    calls = []
    audio_calls = []
    fail_questions = True

    def generate(chain, prompt, schema, **kwargs):
        nonlocal fail_questions
        calls.append(schema.__name__)
        if schema.__name__ == 'ListeningPassage':
            body = revised if 'previous narration lasted' in prompt else original
            return {'title':'A train journey', 'passage':body}, 'test-text'
        if schema.__name__ == 'ListeningQuestionReferences':
            if fail_questions:
                fail_questions = False
                raise practice_ai.AIUnavailable('provider_unavailable')
            data, model = provider(chain, prompt, schema, **kwargs)
            for question in data['questions']:
                question.pop('evidence')
                question['evidence_sentence'] = 2
            return {'questions':data['questions']}, model
        return provider(chain, prompt, schema, **kwargs)

    def speech(chain, passage, **kwargs):
        seconds = correction if audio_calls else first
        audio_calls.append(passage)
        output = io.BytesIO()
        with wave.open(output, 'wb') as wav:
            wav.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
            wav.writeframes(b'\0\0' * 8000 * seconds)
        return output.getvalue(), 'test-tts'

    monkeypatch.setattr(practice_ai, 'generate', generate)
    monkeypatch.setattr(practice_ai, 'speech', speech)
    path = f"/languages/{language['id']}/practice"
    row = client.post(path, json={'mode':'listening', 'publish_when_ready':True,
                                 'listening_options':{'duration_seconds':300}}).json()
    url = f"{path}/{row['id']}"

    def action(name, **kwargs):
        current = client.get(url).json()
        return client.post(url + '/actions', json={'action':name, 'revision':current['revision'], **kwargs})

    assert action('generate').json()['state']['material']['questions'] == []
    assert client.get(path + '/history-page').json()['items'] == []
    recording = client.post(url + '/audio')
    assert recording.status_code == 200
    state = client.get(url).json()['state']
    expected_source = revised if expected == correction else original
    assert state['material']['passage'] == expected_source
    assert state['listening_duration_check'] == ({'target':300,'actual':expected} if expected < 240 else None)
    assert client.get(path + '/history-page').json()['items'] == []
    assert action('listening_questions').status_code == 503
    assert client.get(path + '/history-page').json()['items'] == []
    assert len(action('listening_questions').json()['state']['material']['questions']) == 4
    assert client.get(path + '/history-page').json()['items'][0]['audio_duration_seconds'] == expected
    assert client.post(url + '/audio').content == recording.content
    assert len(audio_calls) == (2 if correction else 1)
    assert calls.count('ListeningPassage') == len(audio_calls)
    checked = action('listening_answer', question_index=0, option_index=0).json()
    assert checked['state']['material']['questions'][0]['evidence'] == expected_source.split('. ', 1)[1]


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
    topic=client.post(f'/languages/{cid}/topics',json={'title':'Conditional','description':'Conditional clauses','level':'B2'}).json()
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


def test_ready_listening_is_published_and_each_answer_is_saved(client, language, monkeypatch):
    monkeypatch.setattr(practice_ai, 'generate', provider)
    monkeypatch.setattr(practice_ai, 'speech', lambda *_: (b'RIFF-saved', 'test-tts'))
    path = f"/languages/{language['id']}/practice"
    passage = 'We meet at the station.\n\nThe train leaves after lunch.'
    row = client.post(path, json={'mode': 'listening', 'material': passage,
                                 'listening_title': 'Our train', 'publish_when_ready': True}).json()
    url = f"{path}/{row['id']}"

    def action(name, **kwargs):
        revision = client.get(url).json()['revision']
        return client.post(url + '/actions', json={'action': name, 'revision': revision, **kwargs})

    assert client.get(path + '/history-page').json()['items'] == []
    prepared = action('generate').json()
    assert prepared['state']['material']['title'] == 'Our train'
    assert prepared['state']['material']['passage'] == passage
    assert client.get(path + '/history-page').json()['items'] == []
    assert client.post(url + '/audio').content == b'RIFF-saved'
    item = client.get(path + '/history-page').json()['items'][0]
    assert item['title'] == 'Our train'
    assert item['word_count'] == len(passage.split())

    first = action('listening_answer', question_index=0, option_index=1).json()
    assert first['status'] == 'active'
    assert first['state']['listening_checks'] == {'0': {'selected': 1, 'correct': False}}
    first_question, next_question, *_ = client.get(url).json()['state']['material']['questions']
    assert first_question['answer'] == 0 and first_question['option_feedback']
    assert 'answer' not in next_question and 'option_feedback' not in next_question
    assert action('listening_answer', question_index=0, option_index=1).json()['revision'] == first['revision']
    assert action('listening_answer', question_index=0, option_index=0).status_code == 409
    assert action('listening_progress', selections=[0, None, None, None]).json()['state']['selections'][0] == 1

    for index in range(1, 4):
        finished = action('listening_answer', question_index=index, option_index=0).json()
    assert finished['status'] == 'completed'
    assert finished['state']['selections'] == [1, 0, 0, 0]
    assert action('listening_answer', question_index=3, option_index=0).json()['revision'] == finished['revision']
    assert client.get(path + '/history-page').json()['items'][0]['correct'] == 3
