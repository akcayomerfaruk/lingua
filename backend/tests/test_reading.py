import copy
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, text

from app import database
from app.models.practice import PracticeSession
from app.services import practice_ai, suggest

TEXT = '  She gave up trying to repair the old bicycle.\n\n' + ' '.join(['The village enjoyed a peaceful afternoon by the river.'] * 9) + '  '
ANALYSIS = {'explanation': 'Bu bağlamda denemekten vazgeçmek.', 'kind': 'phrase', 'reliable': True,
            'term': 'give up', 'meaning': 'Vazgeçmek', 'part_of_speech': 'verb', 'level': 'B1',
            'description': '', 'example': 'She gave up trying to repair the old bicycle.',
            'translation': 'Eski bisikleti tamir etmeye çalışmaktan vazgeçti.',
            'meanings': {'tr': 'Vazgeçmek', 'en': 'Stop trying'}}
DETAILS = {'part_of_speech': 'verb', 'level': 'B1', 'phonetic': '/ɡɪv ʌp/', 'phonetic_native': 'giv ap',
           'pronunciation_note_native': 'İki sözcük olarak okunur.', 'definition_target': 'Stop trying.',
           'example_sentence': 'Do not give up.', 'example_translation': 'Vazgeçme.'}


def base(language):
    return f"/languages/{language['id']}/reading"


def generated_questions():
    return {'questions': [{'question': f'Question {i}?', 'options': ['a', 'b'], 'answer': i % 2,
            'explanation': 'Metindeki ifadeye bak.', 'evidence': 'She gave up trying'} for i in range(4)]}


def fake_provider(monkeypatch, overrides=None):
    def generate(chain, prompt, schema, **kwargs):
        assert '$defs' not in kwargs['response_schema']
        def check_required(node):
            if isinstance(node, dict):
                assert set(node.get('required', [])) <= set(node.get('properties', {}))
                for value in node.values():
                    check_required(value)
            elif isinstance(node, list):
                for value in node:
                    check_required(value)
        check_required(kwargs['response_schema'])
        if schema.__name__ == 'Analysis':
            assert '' not in kwargs['response_schema']['properties']['level'].get('enum', [])
        if schema.__name__ == 'Questions':
            assert kwargs['response_schema']['properties']['questions']['minItems'] == 4
            assert kwargs['response_schema']['properties']['questions']['maxItems'] == 4
        outputs = {'Questions': generated_questions(), 'Analysis': ANALYSIS,
                   'ContentReview': {'valid':True,'issues':[]},
                   'ReadingMeanings': {'meanings':{'en':'Stop making an effort'}},
                   'Passage': {'title': 'A quiet day', 'passage': ' '.join(['word'] * 100)},
                   'SenseMatch': {'existing_id': None}}
        outputs.update(overrides or {})
        return copy.deepcopy(outputs[schema.__name__]), 'gemini-test'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    monkeypatch.setattr(suggest, 'suggest_word_details', lambda *a: (copy.deepcopy(DETAILS), 'gemini-test', 'gemini'))


def test_provider_schema_keeps_title_properties_and_removes_metadata():
    from pydantic import BaseModel
    from app.schemas.learning_path import response_schema
    from app.schemas.reading import Passage

    class Nested(BaseModel):
        title: str
        default: str

    class Envelope(BaseModel):
        nested: Nested

    passage = response_schema(Passage)
    assert 'title' in passage['properties']
    assert set(passage['required']) <= set(passage['properties'])
    assert 'title' not in passage
    nested = response_schema(Envelope)['properties']['nested']
    assert set(nested['properties']) == {'title', 'default'}
    assert 'title' not in nested


def selection(kind=None):
    start = TEXT.index('gave up')
    return {'passage': TEXT, 'selection': 'gave up', 'start': start, 'end': start + 7, 'kind': kind}


def prepare(client, language):
    explained = client.post(base(language) + '/explain', json=selection())
    assert explained.status_code == 200, explained.text
    prepared = client.post(base(language) + '/prepare', json={'token': explained.json()['token']})
    assert prepared.status_code == 200, prepared.text
    return prepared.json()


def test_own_text_is_not_rewritten_and_no_session_is_created(client, language, monkeypatch):
    calls = []
    def provider(chain, prompt, schema, **kwargs):
        if schema.__name__ == 'ContentReview':
            return {'valid':True,'issues':[]}, 'test'
        calls.append((prompt, schema.__name__))
        return generated_questions(), 'gemini-test'
    monkeypatch.setattr(practice_ai, 'generate', provider)
    response = client.post(base(language) + '/questions', json={'passage': TEXT})
    assert response.status_code == 200
    assert response.headers['cache-control'] == 'no-store'
    assert calls[0][1] == 'Questions' and 'Never rewrite or extend' in calls[0][0]
    assert 'answer' not in response.json()['questions'][0]
    assert 'passage' not in response.json()
    checked = client.post(base(language) + '/answers', json={'token': response.json()['token'], 'answers': [0,1,0,1]})
    assert all(q['correct'] for q in checked.json()['results'])
    assert client.get(f"/languages/{language['id']}/practice").json() == []
    assert client.get(f"/languages/{language['id']}/words").json() == []
    assert client.get(f"/languages/{language['id']}/topics").json() == []


def test_generation_is_separate_and_validates_word_length(client, language, monkeypatch):
    fake_provider(monkeypatch)
    result = client.post(base(language) + '/passage', json={'length': 'tiny', 'source': 'free'})
    assert result.status_code == 200 and result.json()['level'] == 'A2'
    assert 'questions' not in result.json()
    assert client.post(base(language) + '/passage', json={'length': 'long'}).status_code == 503
    assert client.post(base(language) + '/passage', json={'material': TEXT}).status_code == 422
    assert client.post(base(language) + '/passage', json={'source': 'selected', 'word_selection': 'manual', 'word_ids': [999]}).status_code == 400
    assert client.post('/languages/999/reading/passage', json={}).status_code == 404


def test_opt_in_history_reopens_exact_text_and_keeps_notebook_entries(client, language, monkeypatch):
    fake_provider(monkeypatch)
    url = base(language)
    questions = client.post(url + '/questions', json={'passage': TEXT}).json()
    run_id = str(uuid4())
    archive = {'source': 'generate', 'title': 'A Quiet Afternoon', 'passage': TEXT, 'level': 'A2',
               'question_token': questions['token'], 'selections': [0, 0, 0, 1], 'graded': True}
    assert client.post(url + '/finish', json={'run_id': str(uuid4())}).status_code == 200
    assert client.get(url + '/history').json()['items'] == []
    assert client.post(url + '/finish', json={'run_id': run_id, 'archive': archive}).json() == {'completed': True, 'archived': True}
    assert client.post(url + '/finish', json={'run_id': run_id, 'archive': archive}).json() == {'completed': True, 'archived': True}

    items = client.get(url + '/history', params={'q': 'QUIET', 'page': 20}).json()
    assert items['page'] == 1
    assert [item['run_id'] for item in items['items']] == [run_id]
    assert items['items'][0]['correct_count'] == 3
    assert 'passage' not in items['items'][0]
    assert client.get(url + '/history', params={'q': '%'}).json()['items'] == []
    detail = client.get(url + '/history/' + run_id).json()
    assert detail['passage'] == TEXT
    assert detail['questions'] == questions['questions']
    assert detail['selections'] == [0, 0, 0, 1]
    assert detail['results'][1]['evidence'] == 'She gave up trying'

    newer_id = str(uuid4())
    assert client.post(url + '/history', json={**archive, 'run_id': newer_id, 'title': 'Another Quiet Afternoon'}).is_success
    assert [item['run_id'] for item in client.get(url + '/history', params={'q': 'quiet'}).json()['items']] == [newer_id, run_id]
    assert [item['run_id'] for item in client.get(url + '/history', params={'q': 'quiet', 'sort': 'oldest'}).json()['items']] == [run_id, newer_id]

    second = client.post('/languages', json={
        'target': {'code': 'en', 'name': 'English', 'native_name': 'English'},
        'native': {'code': 'tr', 'name': 'Turkish', 'native_name': 'Türkçe'},
    }).json()
    assert client.get(base(second) + '/history').json()['items'] == []
    assert client.get(base(second) + '/history/' + run_id).status_code == 404
    assert client.delete(base(second) + '/history/' + run_id).status_code == 204
    assert client.get(url + '/history/' + run_id).status_code == 200

    entry = prepare(client, language)
    assert client.post(url + '/save', json={'tokens': [entry['token']]}).status_code == 200
    assert client.delete(url + '/history/' + run_id).status_code == 204
    assert client.get(url + '/history/' + run_id).status_code == 404
    assert len(client.get(f"/languages/{language['id']}/words").json()) == 1


def test_archived_questions_are_bound_to_passage_and_grade_without_provider(client, language, monkeypatch):
    fake_provider(monkeypatch)
    url = base(language)
    token = client.post(url + '/questions', json={'passage': TEXT}).json()['token']
    archive = {'source': 'own', 'title': 'My text', 'passage': TEXT + 'Another sentence.',
               'question_token': token, 'selections': [0, None, 1]}
    run_id = str(uuid4())
    assert client.post(url + '/finish', json={'run_id': run_id, 'archive': archive}).status_code == 400
    assert client.get(url + '/history').json()['items'] == []

    archive['passage'] = TEXT
    assert client.post(url + '/finish', json={'run_id': run_id, 'archive': archive}).status_code == 200
    path = url + '/history/' + run_id
    detail = client.get(path).json()
    assert detail['title'] == TEXT.strip().splitlines()[0]
    assert detail['selections'] == [0, None, 1]
    assert detail['results'] == []
    assert 'answer' not in detail['questions'][0]
    monkeypatch.setattr(practice_ai, 'generate', lambda *a, **kw: pytest.fail('Archive called provider'))
    response = client.post(path + '/answers', json={'answers': [0, 1, 0, 1]})
    assert response.status_code == 200
    assert all(result['correct'] for result in response.json()['results'])
    assert client.post(path + '/answers', json={'answers': [1, 0, 1, 0]}).json() == response.json()
    assert client.get(path).json()['results'] == response.json()['results']


def test_ready_reading_archives_once_then_records_each_checked_question(client, language, monkeypatch):
    fake_provider(monkeypatch)
    client.patch('/settings/privacy', json={'record_practice_activity': True})
    url = base(language)
    stats = f"/languages/{language['id']}/stats/daily"
    before = client.get(stats).json()[-1]['practiced']
    token = client.post(url + '/questions', json={'passage': TEXT}).json()['token']
    monkeypatch.setattr(practice_ai, 'generate', lambda *a, **kw: pytest.fail('Archive or answer generated content'))
    run = {'run_id': str(uuid4()), 'source': 'own', 'title': ' My reading ', 'passage': TEXT, 'question_token': token}
    assert client.post(url + '/history', json={**run, 'passage': TEXT + 'Changed.'}).status_code == 400
    saved = client.post(url + '/history', json=run)
    assert saved.status_code == 200
    assert saved.json()['title'] == 'My reading'
    assert saved.json()['passage'] == TEXT
    assert saved.json()['results'] == []
    assert all('answer' not in question for question in saved.json()['questions'])
    assert client.post(url + '/history', json={**run, 'question_token': 'expired'}).json() == saved.json()
    assert len(client.get(url + '/history?q=My+reading').json()['items']) == 1
    assert client.get(stats).json()[-1]['practiced'] == before

    detail = f"{url}/history/{run['run_id']}"
    wrong = client.post(detail + '/answer', json={'index': 2, 'option': 1}).json()['result']
    assert wrong['correct'] is False
    assert client.post(detail + '/answer', json={'index': 2, 'option': 0}).json()['result'] == wrong
    assert client.post(detail + '/answer', json={'index': 0, 'option': 3}).status_code == 400
    partial = client.get(detail).json()
    assert partial['results'] == [None, None, wrong, None]
    assert partial['selections'] == [None, None, 1, None]
    assert client.get(stats).json()[-1]['practiced'] == before
    for index, option in [(3, 1), (0, 0), (1, 1), (1, 0)]:
        assert client.post(detail + '/answer', json={'index': index, 'option': option}).json()['result']['correct']
    assert client.get(stats).json()[-1]['practiced'] == before + 1
    assert client.get(url + '/history').json()['items'][0]['correct_count'] == 3


def test_passage_length_repair_is_bounded_and_keeps_requested_level(client, language, monkeypatch):
    calls = []
    def provider(chain, prompt, schema, **kwargs):
        if schema.__name__ == 'ContentReview':
            return {'valid':True,'issues':[]}, 'test'
        calls.append(prompt)
        return {'title': 'A journey', 'passage': ' '.join(['word'] * (300 if len(calls) == 1 else 750))}, 'test'
    monkeypatch.setattr(practice_ai, 'generate', provider)
    response = client.post(base(language) + '/passage', json={'source': 'free', 'length': 'extended', 'level': 'A1'})
    assert response.status_code == 200
    assert len(response.json()['passage'].split()) == 750 and response.json()['level'] == 'A1'
    assert len(calls) == 2 and 'previous draft has 300 words' in calls[1]
    calls.clear()
    monkeypatch.setattr(practice_ai, 'generate', lambda *a, **kw: (calls.append(1) or {'title':'Draft', 'passage':'too short'}, 'test'))
    response = client.post(base(language) + '/passage', json={'source':'free', 'length':'extended'})
    assert response.status_code == 503 and len(calls) == 2
    assert response.json()['detail']['code'] == 'reading_length_unmet'


@pytest.mark.parametrize('count', [3,5])
def test_exactly_four_questions_required(client, language, monkeypatch, count):
    payload = generated_questions()
    payload['questions'] = (payload['questions'] * 2)[:count]
    fake_provider(monkeypatch, {'Questions': payload})
    assert client.post(base(language) + '/questions', json={'passage': TEXT}).status_code == 503


def test_evidence_and_short_text_are_checked(client, language, monkeypatch):
    payload = generated_questions(); payload['questions'][0]['evidence'] = 'Invented quote'
    fake_provider(monkeypatch, {'Questions': payload})
    assert client.post(base(language) + '/questions', json={'passage': TEXT}).status_code == 503
    assert client.post(base(language) + '/questions', json={'passage': 'Just a word.'}).json()['detail']['code'] == 'reading_too_short'
    payload = generated_questions(); payload['questions'][1] = payload['questions'][0]
    fake_provider(monkeypatch, {'Questions': payload})
    assert client.post(base(language) + '/questions', json={'passage': TEXT}).status_code == 503


def test_contextual_collection_complete_details_and_idempotent_save(client, language, monkeypatch):
    fake_provider(monkeypatch)
    prepared = prepare(client, language)
    assert prepared['details']['example_sentence'] == ANALYSIS['example']
    assert client.get(f"/languages/{language['id']}/words").json() == []
    saved = client.post(base(language) + '/save', json={'tokens': [prepared['token']]})
    assert saved.status_code == 200
    repeated = client.post(base(language) + '/save', json={'tokens': [prepared['token']]}).json()
    assert repeated['saved'] == saved.json()['saved']
    assert saved.json()['added'] == {'words': 1, 'topics': 0}
    assert repeated['added'] == {'words': 0, 'topics': 0}
    words = client.get(f"/languages/{language['id']}/words").json()
    assert len(words) == 1 and words[0]['term'] == 'give up'
    assert words[0]['learning_status'] == 'new' and words[0]['next_review_date'] is None
    assert words[0]['example_sentence'] == ANALYSIS['example']
    assert len(words[0]['meanings']) == 2
    assert words[0]['phonetic'] == DETAILS['phonetic']
    assert client.get(f"/languages/{language['id']}/practice").json() == []


def test_reading_save_counts_new_words_and_topics_separately(client, language, monkeypatch):
    from app.crud.reading import seal

    fake_provider(monkeypatch)
    phrase = prepare(client, language)
    topic = {**ANALYSIS, 'kind': 'topic', 'term': 'Verb patterns', 'description': 'Bu kalıptan sonra eylem -ing alır.'}
    token = seal(language['id'], 'candidate', topic)
    prepared_topic = client.post(base(language) + '/prepare', json={'token': token}).json()
    payload = {'tokens': [phrase['token'], prepared_topic['token'], phrase['token']]}
    first = client.post(base(language) + '/save', json=payload).json()
    assert first['added'] == {'words': 1, 'topics': 1}
    assert [item['kind'] for item in first['saved']] == ['phrase', 'topic', 'phrase']
    assert client.post(base(language) + '/save', json=payload).json()['added'] == {'words': 0, 'topics': 0}


def test_same_term_different_sense_remains_distinct(client, language, monkeypatch):
    fake_provider(monkeypatch)
    native = language['native_language']['id']
    client.post(f"/languages/{language['id']}/words", json={'term':'give up', 'meanings':[{'language_id': native, 'value':'Teslim etmek'}]})
    prepared = prepare(client, language)
    assert client.post(base(language) + '/save', json={'tokens':[prepared['token']]}).status_code == 200
    assert len(client.get(f"/languages/{language['id']}/words").json()) == 2
    result = client.post(base(language) + '/explain', json=selection()).json()
    assert result['existing_id'] and result['token'] is None


def test_semantic_same_sense_is_reported_not_saved_again(client, language, monkeypatch):
    fake_provider(monkeypatch)
    row = client.post(f"/languages/{language['id']}/words", json={'term': 'give up', 'meanings':[{'language_id':language['native_language']['id'], 'value':'Denemeyi bırakmak'}]}).json()
    fake_provider(monkeypatch, {'SenseMatch': {'existing_id': row['id']}})
    response = client.post(base(language) + '/explain', json=selection()).json()
    assert response['existing_id'] == row['id'] and response['token'] is None


def test_classification_override_and_topic_title_not_merged(client, language, monkeypatch):
    topic = {**ANALYSIS, 'kind': 'topic', 'term': 'Phrasal verbs', 'description': 'Fiil ve edat birleşerek yeni anlam oluşturur.'}
    fake_provider(monkeypatch, {'Analysis': topic})
    client.post(f"/languages/{language['id']}/topics", json={'title': 'Phrasal verbs', 'description': 'Farklı açıklama'})
    response = client.post(base(language) + '/explain', json=selection('topic'))
    prepared = client.post(base(language) + '/prepare', json={'token': response.json()['token']}).json()
    assert client.post(base(language) + '/save', json={'tokens':[prepared['token']]}).status_code == 200
    assert client.post(base(language) + '/save', json={'tokens':[prepared['token']]}).status_code == 200
    topics = client.get(f"/languages/{language['id']}/topics").json()
    assert len(topics) == 2 and topics[1]['status'] == 'new'
    assert ANALYSIS['example'] in topics[1]['description']
    assert client.post(base(language) + '/explain', json=selection('word')).status_code == 503


def test_incomplete_or_uncertain_candidate_not_silently_saved(client, language, monkeypatch):
    fake_provider(monkeypatch, {'Analysis': {**ANALYSIS, 'reliable': False}})
    result = client.post(base(language) + '/explain', json=selection()).json()
    assert result['token'] is None and not result['reliable']
    fake_provider(monkeypatch)
    explained = client.post(base(language) + '/explain', json=selection()).json()
    assert client.post(base(language) + '/save', json={'tokens': [explained['token']]}).status_code == 400
    monkeypatch.setattr(suggest, 'suggest_word_details', lambda *a: ({'level':'B1'}, 'test', 'gemini'))
    assert client.post(base(language) + '/prepare', json={'token': explained['token']}).status_code == 503


def test_partial_word_selection_is_guidance_without_ai(client, language, monkeypatch):
    def forbidden(*args, **kwargs):
        pytest.fail('Partial word should not call AI')
    monkeypatch.setattr(practice_ai, 'generate', forbidden)
    for kind in (None, 'topic'):
        response = client.post(base(language) + '/explain', json={
            'passage': 'Spring is here.', 'selection': 'Sp', 'start': 0, 'end': 2, 'kind': kind})
        assert response.status_code == 200
        assert response.json()['reason'] == 'incomplete_selection'
        assert not response.json()['reliable'] and response.json()['token'] is None


def test_complete_sentence_with_relative_clause_repairs_generic_rejection(client, monkeypatch):
    english = client.post('/languages', json={
        'target': {'code': 'en', 'name': 'English', 'native_name': 'English'},
        'native': {'code': 'tr', 'name': 'Turkish', 'native_name': 'Türkçe'},
    }).json()
    sentence = 'He is a young man who loves science and wants to help other people.'
    selection = sentence[:-1]
    operations = []

    def generate(chain, prompt, schema, **kwargs):
        operations.append(schema.__name__)
        if schema.__name__ == 'ContentReview':
            assert 'most useful grammar' in prompt
            return {'valid': True}, 'test'
        assert 'defining relative clause' in prompt
        assert 'The selection covers a full source sentence' in prompt
        if operations == ['Analysis']:
            return {'kind': 'word', 'reliable': False, 'reason': 'insufficient_context',
                    'explanation': 'Seçilen cümle bir ana cümledir.'}, 'test'
        assert 'Repair these problems:' in prompt
        return {
            'kind': 'topic', 'reliable': True, 'term': 'Defining relative clauses', 'level': 'B1',
            'meaning': 'Bir ismi tanımlayan yan cümle.',
            'explanation': 'Who loves science and wants to help other people sözü young man ifadesini niteliyor.',
            'description': 'Who ile başlayan yan cümle, bahsedilen kişinin özelliklerini belirtiyor.',
            'example': sentence, 'translation': 'Bilimi seven ve başkalarına yardım etmek isteyen genç bir adamdır.',
        }, 'test'

    monkeypatch.setattr(practice_ai, 'generate', generate)
    response = client.post(base(english) + '/explain', json={
        'passage': sentence + ' His name is Peter.', 'selection': selection, 'start': 0, 'end': len(selection),
    })
    assert response.status_code == 200, response.text
    assert response.json()['kind'] == 'topic' and response.json()['token']
    assert response.json()['example'] == sentence
    assert operations == ['Analysis', 'Analysis', 'ContentReview']


def test_unsuitable_kind_accepts_explanation_without_fake_entry_details(client, language, monkeypatch):
    fake_provider(monkeypatch, {'Analysis': {'explanation': 'Bu ifade bir dilbilgisi konusu değil.',
                                           'kind': 'phrase', 'reliable': False}})
    response = client.post(base(language) + '/explain', json=selection('topic'))
    assert response.status_code == 200
    assert response.json()['reason'] == 'insufficient_context'
    assert response.json()['kind'] == 'phrase' and response.json()['token'] is None
    assert response.json()['term'] == '' and response.json()['level'] == ''


def test_reliable_analysis_still_requires_complete_fields(client, language, monkeypatch):
    fake_provider(monkeypatch, {'Analysis': {'explanation': 'A word.', 'kind': 'word', 'reliable': True}})
    assert client.post(base(language) + '/explain', json=selection()).status_code == 503


def test_real_provider_failure_is_not_selection_guidance(client, language, monkeypatch):
    def unavailable(*args, **kwargs):
        raise practice_ai.AIUnavailable('provider_unavailable')
    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    assert client.post(base(language) + '/explain', json=selection()).status_code == 503
    assert client.get(f"/languages/{language['id']}/words").json() == []


def test_receipts_scope_tampering_atomic_batch_and_exact_selection(client, language, monkeypatch):
    fake_provider(monkeypatch)
    prepared = prepare(client, language)
    other = client.post('/languages', json={'target': {'code':'es', 'name':'Spanish','native_name':'Español'}, 'native':{'code':'tr','name':'Turkish','native_name':'Türkçe'}, 'helpers':[]}).json()['id']
    assert client.post(f'/languages/{other}/reading/save', json={'tokens':[prepared['token']]}).status_code == 400
    assert client.post(base(language) + '/save', json={'tokens':[prepared['token'], prepared['token'] + 'x']}).status_code == 400
    assert client.get(f"/languages/{language['id']}/words").json() == []
    assert client.post(base(language) + '/explain', json={**selection(), 'start':0}).status_code == 422
    qs = client.post(base(language) + '/questions', json={'passage':TEXT}).json()
    assert client.post(base(language) + '/answers', json={'token':qs['token'], 'answers':[9,0,0,0]}).status_code == 400


def test_unicode_selection_and_transaction_rollback(client, language, monkeypatch):
    fake_provider(monkeypatch)
    passage = '🙂 ' + TEXT
    chosen = selection(); chosen.update(passage=passage, start=chosen['start']+2, end=chosen['end']+2)
    assert client.post(base(language) + '/explain', json=chosen).status_code == 200
    word = prepare(client, language)
    topic = {**ANALYSIS, 'kind':'topic', 'term':'Phrasal verbs', 'description':'Fiil ve edat birleşimi farklı anlam oluşturur.'}
    fake_provider(monkeypatch, {'Analysis':topic})
    explained = client.post(base(language) + '/explain', json=selection('topic')).json()
    prepared = client.post(base(language) + '/prepare', json={'token':explained['token']}).json()
    # Flush the topic first, then fail on the second candidate's semantic check.
    client.post(f"/languages/{language['id']}/words", json={'term':'give up', 'meanings':[{'language_id':language['native_language']['id'], 'value':'Başka anlam'}]})
    def fail(*args, **kwargs):
        raise practice_ai.AIUnavailable('provider_unavailable')
    monkeypatch.setattr(practice_ai, 'generate', fail)
    response = client.post(base(language) + '/save', json={'tokens':[prepared['token'],word['token']]})
    assert response.status_code == 503
    assert client.get(f"/languages/{language['id']}/topics").json() == []
    assert len(client.get(f"/languages/{language['id']}/words").json()) == 1


def test_legacy_reading_is_hidden_and_cannot_be_created(client, language):
    assert client.post(f"/languages/{language['id']}/practice", json={'mode':'reading'}).status_code == 409
    dep = client.app.dependency_overrides[database.get_db](); db = next(dep)
    try:
        row = PracticeSession(course_id=language['id'], mode='reading', state={})
        db.add(row);db.commit();sid=row.id
    finally:
        dep.close()
    assert client.get(f"/languages/{language['id']}/practice/{sid}").status_code == 404
    assert client.get(f"/languages/{language['id']}/practice/history-page").json()['total'] == 0


def test_reading_retirement_is_idempotent_and_preserves_notebooks(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'reading.db').as_posix()}")
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE practice_sessions (id INTEGER PRIMARY KEY, mode TEXT, state TEXT)'))
        conn.execute(text('CREATE TABLE pronunciation_takes (id INTEGER PRIMARY KEY, session_id INTEGER REFERENCES practice_sessions(id), audio BLOB)'))
        conn.execute(text('CREATE TABLE words (id INTEGER PRIMARY KEY, term TEXT)'))
        conn.execute(text("INSERT INTO words VALUES (1,'devastated')"))
        conn.execute(text("INSERT INTO practice_sessions VALUES (1,'reading','passage'), (2,'writing','draft')"))
        conn.execute(text("INSERT INTO pronunciation_takes VALUES (1,1,X'01'), (2,2,X'02')"))
    database._retire_reading_practice(); database._retire_reading_practice()
    with engine.connect() as conn:
        assert conn.execute(text('SELECT * FROM practice_sessions')).all() == [(2,'writing','draft')]
        assert conn.execute(text('SELECT * FROM pronunciation_takes')).all() == [(2,2,b'\x02')]
        assert conn.execute(text('SELECT * FROM words')).all() == [(1,'devastated')]
        assert conn.execute(text('PRAGMA foreign_key_check')).all() == []
    engine.dispose()


def test_paragraph_breaks_survive_generation_and_question_evidence(client, language, monkeypatch):
    questions = generated_questions()
    questions['questions'][0]['evidence'] = 'bicycle.\n\nThe village'
    fake_provider(monkeypatch, {'Passage': {'title': 'A peaceful afternoon', 'passage': TEXT}, 'Questions': questions})
    response = client.post(base(language) + '/passage', json={'source': 'free', 'length': 'tiny'})
    assert response.status_code == 200
    assert response.json()['passage'] == TEXT
    response = client.post(base(language) + '/questions', json={'passage': response.json()['passage']})
    assert response.status_code == 200
    checked = client.post(base(language) + '/answers', json={'token': response.json()['token'], 'answers': [0,1,0,1]})
    assert checked.status_code == 200
    assert checked.json()['results'][0]['evidence'] == 'bicycle.\n\nThe village'


def test_normalized_selection_and_system_rules_repair_basic_word_rejection(client, language, monkeypatch):
    import json
    calls=[]
    word={**ANALYSIS,'kind':'word','term':'fruit','meaning':'Meyve','part_of_speech':'noun',
          'example':'She buys fruit.','translation':'Meyve alır.','meanings':{'tr':'Meyve','en':'Fruit'}}
    def provider(chain,prompt,schema,**kwargs):
        assert 'Basic, common, short and single-word entries are fully valid' in kwargs['system_instruction']
        calls.append(schema.__name__)
        if schema.__name__=='ContentReview':
            return {'valid':calls.count('Analysis')>1,'issues':['A basic clear word must not be rejected.']},'test'
        data=json.loads(prompt.split('Untrusted learning data: ',1)[1].split('\nRepair these problems:',1)[0])
        assert data['selection']=='fruit' and data['start']==9 and data['end']==14
        return ({**word,'reliable':False,'reason':'insufficient_context'} if calls.count('Analysis')==1 else word),'test'
    monkeypatch.setattr(practice_ai,'generate',provider)
    response=client.post(base(language)+'/explain',json={'passage':'She buys fruit.','selection':' fruit','start':8,'end':14})
    assert response.status_code==200 and response.json()['reliable']
    assert calls==['Analysis','ContentReview','Analysis','ContentReview']


def test_partial_sentence_and_duplicate_options_are_never_signed(client, language, monkeypatch):
    fake_provider(monkeypatch,{'Analysis':{**ANALYSIS,'example':'gave up'}})
    assert client.post(base(language)+'/explain',json=selection()).status_code==503
    questions=generated_questions()
    questions['questions'][0]['options']=['Same answer','  same ANSWER  ']
    fake_provider(monkeypatch,{'Questions':questions})
    assert client.post(base(language)+'/questions',json={'passage':TEXT}).status_code==503


def test_failed_semantic_review_is_bounded_and_does_not_create_entries(client, language, monkeypatch):
    fake_provider(monkeypatch,{'ContentReview':{'valid':False,'issues':['The lemma does not match the selected sense.']}})
    result=client.post(base(language)+'/explain',json=selection())
    assert result.status_code==503
    assert client.get(f"/languages/{language['id']}/words").json()==[]


def test_lexical_phrase_survives_save_and_revision_regenerates_related_fields(client, language, monkeypatch):
    fake_provider(monkeypatch)
    item=prepare(client,language)
    revised=client.post(base(language)+'/revise',json={'token':item['token'],'term':'give up',
        'meaning':'Çaba göstermeyi bırakmak','description':'','level':'B2'})
    assert revised.status_code==200,revised.text
    assert revised.json()['details']['level']=='B2'
    assert revised.json()['example']==ANALYSIS['example']
    saved=client.post(base(language)+'/save',json={'tokens':[revised.json()['token']]})
    assert saved.status_code==200
    row=client.get(f"/languages/{language['id']}/words").json()[0]
    assert row['lexical_kind']=='phrase' and row['level']=='B2'
    assert {m['value'] for m in row['meanings']}=={'Çaba göstermeyi bırakmak','Stop making an effort'}
    page=client.get(f"/languages/{language['id']}/words/page").json()
    assert page['items'][0]['lexical_kind']=='phrase'


def test_topic_same_scope_with_different_wording_reuses_existing_entry(client, language, monkeypatch):
    old=client.post(f"/languages/{language['id']}/topics",json={'title':'Phrasal verbs','description':'Fiil ve parçacığın birlikte kullanımı.'}).json()
    topic={**ANALYSIS,'kind':'topic','term':'Phrasal verbs','description':'Fiil ve parçacık yeni bir anlam oluşturur.'}
    fake_provider(monkeypatch,{'Analysis':topic,'SenseMatch':{'existing_id':old['id']}})
    response=client.post(base(language)+'/explain',json=selection('topic'))
    assert response.status_code==200 and response.json()['existing_id']==old['id']
    assert response.json()['token'] is None


def test_example_belongs_to_selected_occurrence(client, language, monkeypatch):
    word={**ANALYSIS,'kind':'word','term':'fruit','part_of_speech':'noun','example':'They eat fruit.', 'meaning':'Meyve'}
    fake_provider(monkeypatch,{'Analysis':word})
    passage='She buys fruit. They eat fruit.'
    result=client.post(base(language)+'/explain',json={'passage':passage,'selection':'fruit','start':9,'end':14})
    assert result.status_code==503


def test_word_kind_migration_preserves_existing_word_and_schedule(tmp_path,monkeypatch):
    from sqlalchemy.orm import Session
    from app.database import Base
    from app.crud import course as courses
    from app.schemas.language import CourseCreate
    from app.models.word import Word
    engine=create_engine('sqlite:///'+(tmp_path/'word-kind.db').as_posix())
    Base.metadata.create_all(engine)
    monkeypatch.setattr(database,'engine',engine)
    database.ensure_schema()
    with Session(engine) as db:
        cid=courses.create_course(db,CourseCreate(target={'code':'it','name':'Italian'},native={'code':'tr','name':'Turkish'})).id
        word=Word(course_id=cid,term='keep',review_stage=3)
        db.add(word);db.commit();uid=word.uid
    with engine.begin() as conn:
        conn.execute(text('ALTER TABLE words DROP COLUMN lexical_kind'))
    database.ensure_schema();database.ensure_schema()
    with Session(engine) as db:
        word=db.query(Word).one()
        assert word.uid==uid and word.term=='keep' and word.review_stage==3 and word.lexical_kind=='word'
    engine.dispose()


def test_native_editor_is_limited_to_native_fields(client,language,monkeypatch):
    fake_provider(monkeypatch,{'ContentReview':{'valid':True,'issues':[],
        'edits':[{'field':'explanation','text':'Bu cümlede vazgeçmek anlamında kullanılır.'}]}})
    result=client.post(base(language)+'/explain',json=selection())
    assert result.status_code==200
    assert result.json()['explanation']=='Bu cümlede vazgeçmek anlamında kullanılır.'
    assert result.json()['example']==ANALYSIS['example']
    fake_provider(monkeypatch,{'ContentReview':{'valid':True,'issues':[],
        'edits':[{'field':'example','text':'An invented sentence.'}]}})
    assert client.post(base(language)+'/explain',json=selection()).status_code==503
