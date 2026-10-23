import copy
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


def test_passage_length_repair_is_bounded_and_keeps_requested_level(client, language, monkeypatch):
    calls = []
    def provider(chain, prompt, schema, **kwargs):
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
    assert client.post(base(language) + '/save', json={'tokens': [prepared['token']]}).json() == saved.json()
    words = client.get(f"/languages/{language['id']}/words").json()
    assert len(words) == 1 and words[0]['term'] == 'give up'
    assert words[0]['learning_status'] == 'new' and words[0]['next_review_date'] is None
    assert words[0]['example_sentence'] == ANALYSIS['example']
    assert len(words[0]['meanings']) == 2
    assert words[0]['phonetic'] == DETAILS['phonetic']
    assert client.get(f"/languages/{language['id']}/practice").json() == []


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


def test_unsuitable_kind_accepts_explanation_without_fake_entry_details(client, language, monkeypatch):
    fake_provider(monkeypatch, {'Analysis': {'explanation': 'Bu ifade bir dilbilgisi konusu değil.',
                                           'kind': 'phrase', 'reliable': False}})
    response = client.post(base(language) + '/explain', json=selection('topic'))
    assert response.status_code == 200
    assert response.json()['reason'] == 'kind_mismatch'
    assert response.json()['kind'] == 'topic' and response.json()['token'] is None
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
