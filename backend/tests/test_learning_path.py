import copy
import uuid
import pytest
from app.services import practice_ai
from app.schemas.learning_path import Exercise, AnswerJudgement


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
               examples=[dict(sentence=s, translation='Türkçe anlam.', collocation='play') for s in [*ARRANGE, WRITE[0]]],
               arrange=[exercise(s) for s in ARRANGE], write=[exercise(s) for s in WRITE])


@pytest.fixture
def provider(monkeypatch):
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append((prompt, kwargs))
        if schema == AnswerJudgement:
            return {'verdict': 'try_again', 'explanation': 'Anlamı yeniden düşün.'}, 'selected-model'
        if schema == Exercise:
            return exercise(f'I play football for {len(calls)} hours.'), 'selected-model'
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
    return lesson


def test_unrestricted_content_uses_saved_sense_and_hides_all_future_answers(client, english, provider):
    wid = new_word(client, english)
    lesson = start(client, english, wid)
    assert lesson['content']['meaning'] == 'oynamak'
    assert lesson['content']['phonetic'] == '/pleɪ/'
    assert 'played' in lesson['content']['examples'][0]['sentence']
    assert 'arrange' not in lesson['content'] and 'write' not in lesson['content'] and 'run' not in lesson['content']
    assert 'accepted' not in str(lesson)
    prompt, options = provider[0]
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
    from app.schemas.learning_path import TargetPresence
    native = client.get(f'/languages/{english}').json()['native_language']['id']
    wid = client.post(f'/languages/{english}/words', json={'term': 'drink', 'part_of_speech': 'verb',
        'meanings': [{'language_id': native, 'value': 'içmek'}]}).json()['id']
    content = copy.deepcopy(CONTENT)
    content.update(term='drink', meaning='içmek')
    for item in content['examples'] + content['arrange'] + content['write']:
        item['sentence'] = 'I drank water yesterday.'
        if 'accepted' in item:
            item['accepted'] = [item['sentence']]
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append(schema)
        return ({'all_present': True} if schema == TargetPresence else content), 'selected-model'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    lesson = start(client, english, wid)
    assert lesson['content']['examples'][0]['sentence'] == 'I drank water yesterday.'
    assert TargetPresence in calls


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


def test_wrong_answer_replaces_only_current_exercise(client, english, provider):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, ARRANGE[0])).json()
    result = action(client, english, lesson, 'answer', token_indexes=list(range(len(lesson['exercise']['tokens']))))
    assert result.status_code == 200, result.text
    assert result.json()['progress'] == [1, 0]
    assert result.json()['feedback']['verdict'] == 'try_again'
    assert result.json()['feedback']['expected'] == ARRANGE[1]


def test_valid_alternative_order_is_accepted(client, english, provider, monkeypatch):
    original = practice_ai.generate
    def generate(chain, prompt, schema, **kwargs):
        if schema == AnswerJudgement:
            return {'verdict': 'valid_alternative', 'explanation': 'Geçerli sıra.'}, 'selected-model'
        return original(chain, prompt, schema, **kwargs)
    monkeypatch.setattr(practice_ai, 'generate', generate)
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    lesson = action(client, english, lesson, 'answer',
                    token_indexes=ordered_indexes(lesson, 'yesterday. I played football')).json()
    assert lesson['progress'] == [1, 0]


def test_uncertain_or_network_failure_preserves_question_and_progress(client, english, provider, monkeypatch):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    monkeypatch.setattr(practice_ai, 'generate', lambda *a, **kw: ({'verdict': 'uncertain', 'explanation': 'Belirsiz.'}, 'model'))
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


def test_removed_capture_and_curriculum_remain_unavailable(client, english):
    for route in ['/usages', '/catalog']:
        assert client.get(path(english) + route).status_code == 404
    assert client.post(path(english) + '/explain', json={'selection':'play'}).status_code == 404


def test_recordings_are_explicit_course_scoped_and_removable(client, english):
    p = f'/languages/{english}/practice'
    session = client.post(p, json={'mode': 'pronunciation'}).json()
    rp = p + f"/{session['id']}/recordings"
    assert client.get(rp).json() == []
    response = client.post(rp, content=b'example-audio', headers={'Content-Type': 'audio/webm'})
    assert response.status_code == 200
    tid = response.json()[0]['id']
    assert client.get(rp + f'/{tid}').content == b'example-audio'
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
    assert lesson['stage'] == 1 and lesson['progress'] == [0, 5]
    assert client.get(f'/languages/{english}/words/{wid}').json()['learning_status'] == 'learning'
    for sentence in ARRANGE:
        lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, sentence)).json()
    assert lesson['stage'] == 3 and lesson['progress'] == [5, 5]
    assert client.get(f'/languages/{english}/words/{wid}').json()['learning_status'] == 'reviewing'


def test_completed_section_can_be_inspected_but_cannot_score_again(client, english, provider, monkeypatch):
    monkeypatch.setattr("app.crud.learning_path.DEVELOPMENT_STAGE_SWITCH", True)
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    for sentence in ARRANGE:
        lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, sentence)).json()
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
