import copy
import json
import logging
import uuid
from datetime import date
import pytest
from app.services import practice_ai
from app.schemas.learning_path import Exercise, LessonExercises, AnswerJudgement, AnswerJudgementReview, SentenceHint, LessonQualityReview


@pytest.fixture
def english(client):
    return client.post('/languages', json={
        'target': {'code': 'en', 'name': 'English', 'native_name': 'English'},
        'native': {'code': 'tr', 'name': 'Turkish', 'native_name': 'Türkçe'},
    }).json()['id']


def path(cid):
    return f'/languages/{cid}/learning-path'


def new_word(client, cid):
    native = client.get(f'/languages/{cid}').json()['native_language']['id']
    return client.post(f'/languages/{cid}/words', json={'term': 'play', 'level': 'A1', 'part_of_speech': 'verb',
        'phonetic': '/pleɪ/', 'meanings': [{'language_id': native, 'value': 'oynamak'}]}).json()['id']


def exercise(sentence):
    return dict(sentence=sentence, translation='Türkçe cümle.', hint='Fiilin zamanını düşün.', accepted=[sentence])


ARRANGE = ['I played football yesterday.', 'She will play chess tomorrow.', 'We play football today.',
           'They have played tennis.', 'Although tired, I play basketball.']
WRITE = ['You play chess.', 'He plays football.', 'We played tennis yesterday.',
         'They will play football.', 'I have played basketball.']
CONTENT = dict(term='play', meaning='oynamak', part_of_speech='verb', note='Ana dilinde kullanım açıklaması.',
               teaching={'overview':'Ana dilinde kullanım açıklaması.', 'patterns':[{'form':'play + game', 'explanation':'Oyun veya spor adını fiilden sonra kullan.'}], 'usage_note':'', 'common_mistake':''},
               examples=[dict(sentence=s, translation='Türkçe anlam.', collocation='play') for s in [
                   'I played the piano at home.', 'She plays a role in this film.', 'We play cards on Sundays.',
                   'They play music together.', 'He will play against us.', 'You can play outside.']],
               arrange=[exercise(s) for s in ARRANGE], write=[exercise(s) for s in WRITE])


def judgement(verdict='try_again', explanation='Anlamı yeniden düşün.', **values):
    checks = ({'meaning':'uncertain','grammar':'uncertain','focus':'uncertain'} if verdict == 'uncertain' else
              {'meaning':'incomplete' if verdict == 'try_again' else 'complete','grammar':'correct','focus':'met'})
    return dict(verdict=verdict, explanation=explanation, checks=checks, issues=[], corrected='', **values)


def editorial_review(prompt, valid=True, issues=None):
    return {'valid':valid,'issues':issues or [],'native_texts':json.loads(prompt)['native_texts']}


@pytest.fixture
def provider(monkeypatch):
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append((prompt, kwargs))
        if schema == AnswerJudgement:
            return judgement(), 'selected-model'
        if schema == AnswerJudgementReview:
            return {'valid':True,'issues':[]}, 'selected-model'
        if schema == LessonQualityReview:
            return editorial_review(prompt), 'selected-model'
        if schema == SentenceHint:
            return {'hint': 'Önce eylemi yapanı, ardından geçmişteki eylemi belirt. Sonra nesneyi ve zaman ifadesini yerleştir.'}, 'selected-model'
        if schema == Exercise:
            return exercise(f'I play football for {len(calls)} hours.'), 'selected-model'
        if schema == LessonExercises:
            return {mode:[exercise(f'We play game {len(calls)} in room {index + offset}.') for index in range(5)]
                    for mode,offset in [('arrange',1),('write',6)]}, 'selected-model'
        return copy.deepcopy(CONTENT), 'selected-model'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    return calls


def start(client, cid, wid):
    result = client.post(path(cid) + '/lessons', json={'word_id': wid})
    assert result.status_code == 200, result.text
    return result.json()


def action(client, cid, lesson, name, **fields):
    return client.post(path(cid) + f"/lessons/{lesson['id']}/actions", json={
        'revision': lesson['revision'], 'request_id': str(uuid.uuid4()), 'action': name, **fields})


def ordered_indexes(lesson, sentence):
    tokens = lesson['exercise']['tokens']
    available = list(range(len(tokens)))
    result = []
    for word in sentence.split():
        index = next(i for i in available if tokens[i] == word)
        result.append(index); available.remove(index)
    return result


def complete(client, cid, lesson, hint=False):
    lesson = action(client, cid, lesson, 'next').json()
    for sentence in ARRANGE:
        if hint:
            lesson = action(client, cid, lesson, 'help').json()
        result = action(client, cid, lesson, 'answer', token_indexes=ordered_indexes(lesson, sentence))
        assert result.status_code == 200, result.text
        lesson = result.json()
        lesson = action(client, cid, lesson, 'next').json()
    assert lesson['stage'] == 2 and lesson['progress'] == [5, 0]
    from app.main import app
    from app.database import get_db
    from app.models.learning_path import ContextLesson
    gen = app.dependency_overrides[get_db](); db = next(gen)
    sentences = [item['sentence'] for item in db.get(ContextLesson, lesson['id']).content['run']['queues'][1]]
    gen.close()
    for sentence in sentences:
        if hint:
            lesson = action(client, cid, lesson, 'help').json()
        result = action(client, cid, lesson, 'answer', answer=sentence)
        assert result.status_code == 200, result.text
        lesson = result.json()
        lesson = action(client, cid, lesson, 'next').json()
    return lesson


def test_unrestricted_content_uses_saved_sense_and_hides_all_future_answers(client, english, provider):
    wid = new_word(client, english)
    lesson = start(client, english, wid)
    assert lesson['content']['meaning'] == 'oynamak'
    assert lesson['content']['phonetic'] == '/pleɪ/'
    assert 'played' in lesson['content']['examples'][0]['sentence']
    assert 'arrange' not in lesson['content'] and 'write' not in lesson['content'] and 'run' not in lesson['content']
    assert 'accepted' not in str(lesson)
    _, options = provider[0]
    prompt = options['system_instruction']
    assert 'vocabulary whitelist' in prompt and 'No curriculum' in prompt
    assert 'allowed_grammar' not in prompt and 'support_tokens' not in prompt
    assert len(lesson['content']['examples']) == 6
    assert 'exactly SIX natural examples' in prompt
    assert options['response_schema']['properties']['examples']['minItems'] == 6
    assert options['response_schema']['properties']['examples']['maxItems'] == 6
    assert options['response_schema']['properties']['arrange']['minItems'] == 5
    lesson = action(client, english, lesson, 'next').json()
    assert lesson['exercise']['hint'] is None and lesson['exercise']['revealed'] is None
    assert 'note' not in lesson['content'] and 'examples' not in lesson['content']
    assert client.get(f'/languages/{english}/words/{wid}').json()['learning_status'] == 'learning'


def test_ten_correct_answers_including_hints_move_word_to_review(client, english, provider):
    wid = new_word(client, english)
    lesson = complete(client, english, start(client, english, wid), hint=True)
    assert lesson['stage'] == 3 and lesson['progress'] == [5, 5]
    assert lesson['assisted'] == 10 and lesson['next_review']
    word = client.get(f'/languages/{english}/words/{wid}').json()
    assert word['learning_status'] == 'reviewing' and word['next_review_date'] == lesson['next_review']


def test_unknown_irregular_inflection_is_not_prohibited(client, english, monkeypatch):
    native = client.get(f'/languages/{english}').json()['native_language']['id']
    wid = client.post(f'/languages/{english}/words', json={'term': 'drink', 'part_of_speech': 'verb',
        'meanings': [{'language_id': native, 'value': 'içmek'}]}).json()['id']
    content = copy.deepcopy(CONTENT)
    content.update(term='drink', meaning='içmek')
    for index, item in enumerate(content['examples'] + content['arrange'] + content['write']):
        item['sentence'] = f'I drank water at {index + 1} places yesterday.'
        if 'accepted' in item:
            item['accepted'] = [item['sentence']]
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append(schema)
        return (editorial_review(prompt) if schema == LessonQualityReview else content), 'selected-model'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    lesson = start(client, english, wid)
    assert 'drank' in lesson['content']['examples'][0]['sentence']
    assert LessonQualityReview in calls


def test_reveal_never_counts_and_replacement_keeps_progress(client, english, provider):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    lesson = action(client, english, lesson, 'reveal').json()
    assert lesson['exercise']['revealed'] == ARRANGE[0] and lesson['progress'] == [0, 0]
    assert action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, ARRANGE[0])).status_code == 400
    result = action(client, english, lesson, 'replace')
    assert result.status_code == 200, result.text
    assert result.json()['progress'] == [0, 0] and result.json()['exercise']['revealed'] is None
    assert result.json()['exercise']['tokens'] != lesson['exercise']['tokens']


def test_legacy_lesson_regeneration_preserves_earned_review_date(client, english, provider):
    from datetime import date, timedelta
    from app.database import get_db
    from app.main import app
    from app.models.learning_path import ContextLesson
    from app.models.word import Word
    wid = new_word(client, english)
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    due = date.today() + timedelta(days=14)
    try:
        word = db.get(Word, wid)
        word.learning_status = 'reviewing'
        word.next_review_date = due
        word.review_stage = 2
        legacy = ContextLesson(course_id=english, word_id=wid,
                               content={'term': 'play', 'meaning': 'oynamak'},
                               review_stage=3, next_review=due)
        db.add(legacy); db.commit()
        old_id = legacy.id
    finally:
        dependency.close()
    lesson = start(client, english, wid)
    assert lesson['id'] != old_id and lesson['content']['version'] == 2
    assert lesson['next_review'] == str(due) and lesson['review_stage'] == 3


def test_first_wrong_allows_correction_without_revealing_reference(client, english, provider):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, ARRANGE[0])).json()
    lesson = action(client, english, lesson, 'next').json()
    result = action(client, english, lesson, 'answer', token_indexes=list(range(len(lesson['exercise']['tokens']))))
    assert result.status_code == 200, result.text
    assert result.json()['progress'] == [1, 0]
    first = result.json()
    assert first['retry'] and first['feedback'] is None
    assert first['exercise'] == lesson['exercise']
    assert ARRANGE[1] not in result.text
    assert action(client, english, first, 'next').status_code == 400
    fixed = action(client, english, first, 'answer', token_indexes=ordered_indexes(first, ARRANGE[1])).json()
    assert fixed['progress'] == [2, 0] and fixed['mistakes'] == 1 and fixed['retry'] is None
    assert fixed['exercise']['result']['answer'] == ARRANGE[1]


def test_valid_alternative_order_is_accepted(client, english, provider, monkeypatch):
    original = practice_ai.generate
    def generate(chain, prompt, schema, **kwargs):
        if schema == AnswerJudgement:
            return judgement('valid_alternative', 'Geçerli sıra.'), 'selected-model'
        return original(chain, prompt, schema, **kwargs)
    monkeypatch.setattr(practice_ai, 'generate', generate)
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    lesson = action(client, english, lesson, 'answer',
                    token_indexes=ordered_indexes(lesson, 'yesterday. I played football')).json()
    assert lesson['progress'] == [1, 0]


def test_uncertain_or_network_failure_preserves_question_and_progress(client, english, provider, monkeypatch):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    monkeypatch.setattr(practice_ai, 'generate', lambda *a, **kw: (judgement('uncertain', 'Belirsiz.'), 'model'))
    result = action(client, english, lesson, 'answer', token_indexes=list(range(len(lesson['exercise']['tokens']))))
    assert result.json()['exercise'] == lesson['exercise'] and result.json()['progress'] == [0, 0]
    lesson = result.json()
    def unavailable(*a, **kw):
        raise practice_ai.AIUnavailable('provider_unavailable')
    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    assert action(client, english, lesson, 'answer', token_indexes=list(range(len(lesson['exercise']['tokens'])))).status_code == 503
    refreshed = client.get(path(english) + f"/lessons/{lesson['id']}").json()
    assert refreshed['revision'] == lesson['revision']


def test_reopening_restarts_both_sets_and_preserves_schedule(client, english, provider):
    wid = new_word(client, english)
    lesson = complete(client, english, start(client, english, wid))
    opened = client.post(path(english) + f"/lessons/{lesson['id']}/open").json()
    assert opened['stage'] == 0 and opened['progress'] == [0, 0]
    assert opened['next_review'] == lesson['next_review']
    assert start(client, english, wid)['id'] == lesson['id']
    repeated = complete(client, english, start(client, english, wid), hint=True)
    assert repeated['next_review'] == lesson['next_review'] and repeated['review_stage'] == lesson['review_stage']


def test_today_refresh_after_completion_and_entry_schedule_overrides_stale_lesson(client, english, provider):
    from datetime import date, timedelta
    from app.database import get_db
    from app.main import app
    from app.models.learning_path import ContextLesson
    from app.models.word import Word
    wid = new_word(client, english)
    lesson = start(client, english, wid)
    dep = app.dependency_overrides[get_db]()
    db = next(dep)
    try:
        row = db.get(ContextLesson, lesson['id'])
        row.next_review = date.today() + timedelta(days=30)
        row.review_stage = 4
        db.commit()
    finally:
        dep.close()
    lesson = start(client, english, wid)
    assert lesson['next_review'] is None and lesson['review_stage'] == 0
    complete(client, english, lesson)
    root = path(english) + '/agenda'
    assert client.get(root,params={'group':'word_learning','day':str(date.today())}).json()['total'] == 0
    assert client.get(root,params={'group':'word_review','day':str(date.today())}).json()['total'] == 0
    assert client.get(root,params={'group':'word_review','day':str(date.today()+timedelta(days=1))}).json()['items'][0]['id'] == wid
    # A changed notebook date is authoritative when the same exercise is reopened.
    dep = app.dependency_overrides[get_db]()
    db = next(dep)
    try:
        word = db.get(Word,wid)
        word.next_review_date = date.today()
        word.review_stage = 2
        db.commit()
    finally:
        dep.close()
    lesson = start(client,english,wid)
    assert lesson['next_review'] == str(date.today()) and lesson['review_stage'] == 3
    repeated = complete(client,english,lesson)
    assert repeated['next_review'] == str(date.today()+timedelta(days=14))
    word = client.get(f'/languages/{english}/words/{wid}').json()
    assert word['review_stage'] == 3 and word['next_review_date'] == repeated['next_review']


def test_manual_topic_uses_identical_five_plus_five_flow(client, english, provider):
    topic = client.post(f'/languages/{english}/topics', json={'title':'Past tense', 'description':'Geçmiş olaylar.', 'level':'A2'}).json()
    result = client.post(path(english) + '/lessons', json={'topic_id':topic['id']})
    assert result.status_code == 200, result.text
    assert result.json()['topic_id'] == topic['id'] and result.json()['content']['kind'] == 'topic'
    lesson = complete(client, english, result.json(), hint=True)
    topic = client.get(f"/languages/{english}/topics/{topic['id']}").json()
    assert lesson['stage'] == 3 and topic['status'] == 'reviewing'
    assert topic['next_review_date'] == lesson['next_review']
    activity = client.get(f'/languages/{english}/stats/activity', params={'day':date.today().isoformat()}).json()
    assert [entry['id'] for entry in activity['learned_topics']] == [topic['id']]
    assert activity['learned_topic_times'][str(topic['id'])].endswith('Z')


def test_reason_why_replaces_off_topic_cached_lesson(client, english, provider, monkeypatch):
    from app.crud import learning_path

    topic = client.post(f'/languages/{english}/topics', json={
        'title': 'reason why', 'description': 'Because, since ve as bağlaçları.', 'level': 'A2',
    }).json()
    url = path(english) + '/lessons'
    body = {'topic_id': topic['id'], 'new_attempt': True}
    with monkeypatch.context() as legacy:
        legacy.setattr(learning_path, 'is_reason_why_topic', lambda *args: False)
        old = client.post(url, json=body)
    assert old.status_code == 200, old.text

    focused = copy.deepcopy(CONTENT)
    focused['teaching']['patterns'][0]['form'] = 'the reason why + clause'
    focused['teaching']['overview'] = 'Bir olayın nedeninden söz etmek için the reason why kalıbını kullan.'
    endings = iter([
        'I stayed', 'she left', 'we called', 'he waited', 'they moved', 'you stopped',
        'I opened the window', 'he missed the bus', 'we chose this place', 'they left early',
        'she changed jobs', 'you came back', 'he bought the book', 'I kept walking',
        'we closed the door', 'they chose the train',
    ])
    for group in ('examples', 'arrange', 'write'):
        for item in focused[group]:
            sentence = f'That is the reason why {next(endings)}.'
            item['sentence'] = sentence
            if 'accepted' in item:
                item['accepted'] = [sentence]
    first = copy.deepcopy(focused)
    first['arrange'][0] = exercise('I opened the window because the room felt stuffy.')
    requests = []

    def generate(chain, prompt, schema, **kwargs):
        if schema == LessonQualityReview:
            return editorial_review(prompt), 'selected'
        requests.append(json.loads(prompt))
        return copy.deepcopy(first if len(requests) == 1 else focused), 'selected'

    monkeypatch.setattr(practice_ai, 'generate', generate)
    response = client.post(url, json=body)
    assert response.status_code == 200, response.text
    repaired = response.json()
    assert repaired['id'] == old.json()['id']
    assert repaired['stage'] == 0 and repaired['progress'] == [0, 0]
    assert not repaired['practice_pending']
    assert repaired['content']['examples'][0]['sentence'] == focused['examples'][0]['sentence']
    assert len(requests) == 2 and 'reason why' in requests[1]['repair']['issues'][0]
    arranged = action(client, english, repaired, 'next').json()
    assert 'why' in arranged['exercise']['tokens']

    reopened = client.post(url, json=body).json()
    assert reopened['practice_pending']
    assert reopened['content']['examples'] == repaired['content']['examples']
    assert len(requests) == 2


@pytest.mark.parametrize('body', [{}, {'word_id': 1, 'topic_id': 1}, {'usage_id':1}])
def test_exactly_one_source_required(client, english, body):
    assert client.post(path(english) + '/lessons', json=body).status_code == 422


def test_ownership_stale_requests_and_duplicate_tiles(client, english, provider):
    wid = new_word(client, english)
    lesson = start(client, english, wid)
    assert client.get('/languages/999/learning-path/lessons/' + str(lesson['id'])).status_code == 404
    lesson = action(client, english, lesson, 'next').json()
    assert action(client, english, lesson, 'answer', token_indexes=[0] * len(lesson['exercise']['tokens'])).status_code == 400
    assert client.post(path(english) + f"/lessons/{lesson['id']}/actions", json={
        'revision': 999, 'request_id':'stale', 'action':'help'}).status_code == 409
    request = {'revision':lesson['revision'], 'request_id':'repeat-request', 'action':'help'}
    url = path(english) + f"/lessons/{lesson['id']}/actions"
    first = client.post(url, json=request).json()
    assert client.post(url, json=request).json()['revision'] == first['revision']


@pytest.mark.parametrize('change', ['wrong_term', 'missing_target', 'incomplete'])
def test_invalid_ai_content_never_saves_or_changes_status(client, english, monkeypatch, change):
    wid = new_word(client, english)
    content = copy.deepcopy(CONTENT)
    if change == 'wrong_term':
        content['term'] = 'other'
    elif change == 'missing_target':
        content['examples'][0]['sentence'] = 'I read books.'
    else:
        content['write'] = []
    monkeypatch.setattr(practice_ai, 'generate', lambda *a, **kw: (content, 'model'))
    assert client.post(path(english) + '/lessons', json={'word_id':wid}).status_code == 503
    assert client.get(path(english) + '/lessons').json() == []
    assert client.get(f'/languages/{english}/words/{wid}').json()['learning_status'] == 'new'


def test_local_duplicate_logs_positions_and_repairs_without_logging_text(client, english, provider, monkeypatch, caplog):
    rule, field, related = 'duplicate_sentence', 'arrange[0].sentence', 'examples[0].sentence'
    original = practice_ai.generate
    generated = []
    caplog.set_level(logging.INFO, logger='uvicorn.error')

    def generate(chain, prompt, schema, **kwargs):
        if schema.__name__ == 'LessonContent':
            generated.append(json.loads(prompt))
            if len(generated) == 1:
                draft = copy.deepcopy(CONTENT)
                draft['examples'][0]['sentence'] = draft['arrange'][0]['sentence']
                draft['examples'][0]['translation'] = 'PRIVATE_TRANSLATION'
                return draft, 'selected-model'
        return original(chain, prompt, schema, **kwargs)

    monkeypatch.setattr(practice_ai, 'generate', generate)
    word_id = new_word(client, english)
    lesson = start(client, english, word_id)
    assert lesson['stage'] == 0 and len(generated) == 2
    repair = generated[1]['repair']
    assert field in repair['issues'][0] and related in repair['issues'][0]
    assert repair['previous']['examples'][0]['translation'] == 'PRIVATE_TRANSLATION'
    rejected = next(row.getMessage() for row in caplog.records if 'AI_LESSON_REJECTED' in row.getMessage())
    assert f'rule={rule}' in rejected and f'field={field}' in rejected and f'related={related}' in rejected
    assert f'entry_id={word_id}' in rejected and 'stage=local_validation' in rejected
    assert 'round=1' in rejected and 'will_repair=True' in rejected
    accepted = next(row.getMessage() for row in caplog.records if 'AI_LESSON_ACCEPTED' in row.getMessage())
    assert 'round=2' in accepted and accepted.split('request_id=')[1].split()[0] == rejected.split('request_id=')[1].split()[0]
    assert 'PRIVATE_' not in caplog.text and ARRANGE[0] not in caplog.text


@pytest.mark.parametrize('alternatives', [None, [], ['Yesterday I played football.']])
def test_server_supplies_canonical_answer_before_editor_without_regenerating(
    client, english, provider, monkeypatch, caplog, alternatives,
):
    original = practice_ai.generate
    schemas = []
    caplog.set_level(logging.INFO, logger='uvicorn.error')

    def generate(chain, prompt, schema, **kwargs):
        schemas.append(schema.__name__)
        if schema.__name__ == 'LessonContent':
            draft = copy.deepcopy(CONTENT)
            if alternatives is None:
                draft['arrange'][0].pop('accepted')
            else:
                draft['arrange'][0]['accepted'] = alternatives
            assert 'accepted' not in kwargs['response_schema']['properties']['arrange']['items']['required']
            return draft, 'selected-model'
        if schema is LessonQualityReview:
            exercise = json.loads(prompt)['content']['arrange'][0]
            assert exercise['accepted'] == [ARRANGE[0], *(alternatives or [])]
        return original(chain, prompt, schema, **kwargs)

    monkeypatch.setattr(practice_ai, 'generate', generate)
    lesson = start(client, english, new_word(client, english))
    assert lesson['stage'] == 0 and schemas == ['LessonContent', 'LessonQualityReview']
    assert 'AI_LESSON_NORMALIZED' in caplog.text and 'canonical_answers_added=1' in caplog.text
    assert 'AI_LESSON_REJECTED' not in caplog.text


def test_removed_capture_and_curriculum_remain_unavailable(client, english):
    for route in ['/usages', '/catalog']:
        assert client.get(path(english) + route).status_code == 404
    assert client.post(path(english) + '/explain', json={'selection':'play'}).status_code == 404


def test_recordings_are_explicit_course_scoped_and_removable(client, english, monkeypatch):
    from sound_helpers import recording
    monkeypatch.setattr(practice_ai, 'speech', lambda *a: (b'RIFF-reference','test-tts'))
    p = f'/languages/{english}/practice'
    session = client.post(p, json={'mode': 'pronunciation','material':'A reference sentence.'}).json()
    assert client.post(p+f"/{session['id']}/audio").status_code==200
    rp = p + f"/{session['id']}/recordings"
    assert client.get(rp).json() == []
    response = client.post(rp, content=recording(), headers={'Content-Type': 'audio/wav'})
    assert response.status_code == 200
    tid = response.json()[0]['id']
    assert client.get(rp + f'/{tid}').content == recording()
    assert client.get(f"/languages/999/practice/{session['id']}/recordings/{tid}").status_code == 404
    assert client.delete(rp + f'/{tid}').status_code == 204
    assert client.get(rp).json() == []
    shadow = client.post(p, json={'mode': 'shadowing'}).json()
    assert client.post(p + f"/{shadow['id']}/recordings", content=b'audio', headers={'Content-Type': 'audio/webm'}).status_code == 400



def test_sound_modes_preserve_requested_passage_without_generation(client, english, monkeypatch):
    monkeypatch.setattr(practice_ai, 'generate', lambda *args, **kwargs: pytest.fail('Do not rewrite supplied sound text'))
    for mode in ('shadowing', 'pronunciation'):
        text = 'I play the guitar.\nWe play together.'
        response = client.post(f'/languages/{english}/practice', json={'mode': mode, 'material': text})
        assert response.status_code == 201
        assert response.json()['state']['material']['passage'] == text
        assert response.json()['state']['material']['questions'] == []



def test_new_learning_tables_can_be_created_twice_without_rewriting_words(tmp_path):
    from sqlalchemy import create_engine, text
    from app.database import Base
    import app.models
    engine = create_engine('sqlite:///' + str(tmp_path / 'migration.db'))
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO languages (id, code, name, native_name, order_index, is_catalog) VALUES (1,'en','English','English',0,1),(2,'tr','Turkish','Türkçe',0,1)"))
        conn.execute(text('INSERT INTO courses (id,target_language_id,native_language_id,order_index,color) VALUES (1,1,2,0,\'sage\')'))
        conn.execute(text("INSERT INTO words (id,course_id,term,learning_status,review_stage) VALUES (1,1,'play','new',0)"))
    Base.metadata.create_all(engine)
    with engine.connect() as conn:
        assert conn.execute(text('SELECT term FROM words WHERE id=1')).scalar() == 'play'
        assert conn.execute(text('PRAGMA foreign_key_check')).all() == []
    engine.dispose()




@pytest.mark.parametrize('count', [3, 5, 7, 9])
def test_lesson_rejects_non_six_example_count(client, english, monkeypatch, count):
    wid = new_word(client, english)
    content = copy.deepcopy(CONTENT)
    content['examples'] = [copy.deepcopy(CONTENT['examples'][0]) for _ in range(count)]
    monkeypatch.setattr(practice_ai, 'generate', lambda *args, **kwargs: (content, 'selected-model'))
    response = client.post(path(english) + '/lessons', json={'word_id': wid})
    assert response.status_code == 503
    assert response.json()['detail']['code'] == 'invalid_response'
    assert client.get(path(english) + '/lessons').json() == []
    assert client.get(f'/languages/{english}/words/{wid}').json()['learning_status'] == 'new'


def test_development_stage_switch_preserves_progress_and_revealed_question(client, english, provider, monkeypatch):
    monkeypatch.setattr("app.crud.learning_path.DEVELOPMENT_STAGE_SWITCH", True)
    lesson = start(client, english, new_word(client, english))
    lesson = action(client, english, lesson, 'next').json()
    lesson = action(client, english, lesson, 'reveal').json()
    tokens = lesson['exercise']['tokens']
    lesson = action(client, english, lesson, 'dev_write').json()
    assert lesson['stage'] == 2 and lesson['progress'] == [0, 0]
    assert lesson['exercise']['revealed'] is None
    lesson = action(client, english, lesson, 'dev_arrange').json()
    assert lesson['exercise']['revealed'] == ARRANGE[0]
    assert lesson['exercise']['tokens'] == tokens
    assert lesson['progress'] == [0, 0]


def test_development_writing_first_still_requires_all_ten_answers(client, english, provider, monkeypatch):
    monkeypatch.setattr("app.crud.learning_path.DEVELOPMENT_STAGE_SWITCH", True)
    wid = new_word(client, english)
    lesson = action(client, english, start(client, english, wid), 'next').json()
    lesson = action(client, english, lesson, 'dev_write').json()
    for sentence in WRITE:
        lesson = action(client, english, lesson, 'answer', answer=sentence).json()
        lesson = action(client, english, lesson, 'next').json()
    assert lesson['stage'] == 1 and lesson['progress'] == [0, 5]
    assert client.get(f'/languages/{english}/words/{wid}').json()['learning_status'] == 'learning'
    for sentence in ARRANGE:
        lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, sentence)).json()
        lesson = action(client, english, lesson, 'next').json()
    assert lesson['stage'] == 3 and lesson['progress'] == [5, 5]
    assert client.get(f'/languages/{english}/words/{wid}').json()['learning_status'] == 'reviewing'


def test_completed_section_can_be_inspected_but_cannot_score_again(client, english, provider, monkeypatch):
    monkeypatch.setattr("app.crud.learning_path.DEVELOPMENT_STAGE_SWITCH", True)
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    for sentence in ARRANGE:
        lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, sentence)).json()
        lesson = action(client, english, lesson, 'next').json()
    lesson = action(client, english, lesson, 'dev_arrange').json()
    assert lesson['stage'] == 1 and lesson['progress'] == [5, 0]
    assert lesson['exercise']['translation']
    assert action(client, english, lesson, 'help').status_code == 400
    lesson = action(client, english, lesson, 'dev_write').json()
    assert lesson['stage'] == 2 and lesson['progress'] == [5, 0]


def test_stage_switch_can_be_disabled_to_restore_sequential_flow(client, english, provider, monkeypatch):
    from app.crud import learning_path
    monkeypatch.setattr(learning_path, 'DEVELOPMENT_STAGE_SWITCH', False)
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    assert not lesson['development_stage_switch']
    assert action(client, english, lesson, 'dev_write').status_code == 400


def test_correct_result_survives_reload_and_cannot_score_twice(client, english, provider):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    indexes = ordered_indexes(lesson, ARRANGE[0])
    body = {'action': 'answer', 'token_indexes': indexes, 'revision': lesson['revision'], 'request_id': 'correct-once'}
    url = path(english) + f"/lessons/{lesson['id']}"
    checked = client.post(url + '/actions', json=body).json()
    assert checked['stage'] == 1 and checked['progress'] == [1, 0]
    assert checked['exercise']['tokens'] == lesson['exercise']['tokens']
    assert checked['exercise']['result']['answer'] == ARRANGE[0]
    assert checked['exercise']['result']['token_indexes'] == indexes
    assert client.post(url + '/actions', json=body).json() == checked
    assert client.post(url + '/open').json() == checked
    assert action(client, english, checked, 'answer', token_indexes=indexes).status_code == 400
    for name in ('help', 'reveal', 'replace'):
        assert action(client, english, checked, name).status_code == 400
    next_body = {'action':'next', 'revision':checked['revision'], 'request_id':'next-once'}
    advanced = client.post(url + '/actions', json=next_body).json()
    assert advanced['exercise']['result'] is None and advanced['feedback'] is None
    assert advanced['progress'] == [1, 0]
    assert client.post(url + '/actions', json=next_body).json() == advanced
    assert action(client, english, advanced, 'next').status_code == 400


@pytest.mark.parametrize('kind', ['word', 'topic'])
def test_last_correct_answer_commits_once_while_review_stays_open(client, english, provider, kind):
    eid = (new_word(client, english) if kind == 'word' else
           client.post(f'/languages/{english}/topics', json={'title':'Past tense','description':'Past actions'}).json()['id'])
    entry_url = f'/languages/{english}/{kind}s/{eid}'
    status = 'learning_status' if kind == 'word' else 'status'
    lesson = client.post(path(english) + '/lessons', json={f'{kind}_id':eid}).json()
    lesson = action(client, english, lesson, 'next').json()
    for sentence in ARRANGE:
        lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, sentence)).json()
        assert lesson['stage'] == 1
        assert lesson['exercise']['result']['answer'] == sentence
        lesson = action(client, english, lesson, 'next').json()
    assert lesson['stage'] == 2 and lesson['progress'] == [5, 0]
    for sentence in WRITE:
        answered = action(client, english, lesson, 'answer', answer=sentence, request_id=sentence)
        previous = lesson
        lesson = answered.json()
        assert lesson['stage'] == 2 and lesson['exercise']['result']['answer'] == sentence
        assert client.get(entry_url).json()[status] == ('reviewing' if sentence == WRITE[-1] else 'learning')
        if sentence == WRITE[-1]:
            assert lesson['completed']
            assert action(client, english, previous, 'answer', answer=sentence, request_id=sentence).json() == lesson
            assert action(client, english, lesson, 'restart').status_code == 400
            day = client.get(f'/languages/{english}/stats/daily').json()[-1]
            assert day['learned'] == 1
        lesson = action(client, english, lesson, 'next').json()
    assert lesson['stage'] == 3 and lesson['recall_correct'] == lesson['recall_attempts'] == 5
    assert client.get(entry_url).json()[status] == 'reviewing'


def test_failed_new_question_preserves_wrong_result(client, english, provider, monkeypatch):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    indexes = list(range(len(lesson['exercise']['tokens'])))
    first = action(client, english, lesson, 'answer', token_indexes=indexes).json()
    wrong = action(client, english, first, 'answer', token_indexes=indexes).json()
    assert wrong['exercise']['result']['verdict'] == 'try_again'
    def unavailable(*args, **kwargs):
        raise practice_ai.AIUnavailable('provider_unavailable')
    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    assert action(client, english, wrong, 'next').status_code == 503
    assert client.get(path(english) + f"/lessons/{wrong['id']}").json() == wrong


def test_hint_model_override_is_scoped_to_one_request(client, english, provider, monkeypatch):
    original = practice_ai.generate
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        if schema is SentenceHint:
            calls.append(chain['models'][0])
            if len(calls) == 1:
                raise practice_ai.AIUnavailable('quota_exceeded')
        return original(chain, prompt, schema, **kwargs)
    monkeypatch.setattr(practice_ai, 'generate', generate)
    settings = client.get('/settings/ai').json()
    selected = settings['text']['models'][0]
    override = next(model for model in settings['catalog']['text'] if model != selected)
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    failed = action(client, english, lesson, 'help', request_id='hint-1')
    assert failed.status_code == 503 and failed.json()['detail']['code'] == 'quota_exceeded'
    accepted = action(client, english, lesson, 'help', request_id='hint-1', text_model=override).json()
    assert accepted['assisted'] == 1 and calls == [selected, override]
    assert action(client, english, lesson, 'help', request_id='hint-1').json() == accepted
    assert client.get('/settings/ai').json()['text'] == settings['text']


@pytest.mark.parametrize('kind', ['word', 'topic'])
def test_old_source_can_be_repaired_before_opening(client, english, provider, kind):
    from conftest import native_meaning, seed_legacy_entry
    from app.models.topic import Topic
    from app.models.word import Word

    if kind == 'word':
        eid = seed_legacy_entry(Word, course_id=english, term='play')
        fields = {'meanings':native_meaning(client.get(f'/languages/{english}').json(), 'oynamak')}
    else:
        eid = seed_legacy_entry(Topic, course_id=english, title='Past tense')
        fields = {'description':'Past events'}
    url = path(english) + '/lessons'
    source = {f'{kind}_id':eid, 'new_attempt':True}
    failure = client.post(url, json=source)
    assert failure.status_code == 400 and failure.json()['detail']['entry_id'] == eid
    assert not provider
    assert client.patch(f'/languages/{english}/{kind}s/{eid}', json=fields).status_code == 200
    assert client.post(url, json=source).status_code == 200


def test_structure_hint_is_generated_once_for_existing_lessons(client, english, provider):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    before = len(provider)
    hinted = action(client, english, lesson, 'help').json()
    assert hinted['exercise']['hint'].startswith('Önce eylemi yapanı')
    assert hinted['assisted'] == 1
    assert action(client, english, hinted, 'help').json()['assisted'] == 1
    assert len(provider) == before + 1
    assert ARRANGE[0] in provider[-1][0]
    assert client.post(path(english) + f"/lessons/{lesson['id']}/open").json()['exercise']['hint'] == hinted['exercise']['hint']


def test_generated_lesson_cannot_supply_complete_answer_as_hint(client, english, monkeypatch):
    content = copy.deepcopy(CONTENT)
    content['arrange'][0]['hint'] = 'I (özne) played (fiil) football (nesne) yesterday (zaman).'
    monkeypatch.setattr(practice_ai, 'generate', lambda *args, **kwargs: (content, 'test'))
    result = client.post(path(english) + '/lessons', json={'word_id': new_word(client, english)})
    assert result.status_code == 503
    assert client.get(path(english) + '/lessons').json() == []


def test_old_cached_hint_is_hidden_and_replaced_without_double_assistance(client, english, provider):
    from app.database import get_db
    from app.main import app
    from app.models.learning_path import ContextLesson
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    try:
        row = db.get(ContextLesson, lesson['id'])
        content = copy.deepcopy(row.content)
        content['run'].update(hint=True, hint_text=ARRANGE[0], assisted=1)
        row.content = content
        db.commit()
    finally:
        dependency.close()
    reopened = client.post(path(english) + f"/lessons/{lesson['id']}/open").json()
    assert reopened['exercise']['hint'] is None
    corrected = action(client, english, reopened, 'help').json()
    assert corrected['exercise']['hint'].startswith('Önce eylemi yapanı')
    assert corrected['assisted'] == 1
