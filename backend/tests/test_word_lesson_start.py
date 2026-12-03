"""Saved teaching opens immediately; each new attempt prepares fresh exercises."""
import copy
import pytest

from app.database import get_db
from app.main import app
from app.models.learning_path import ContextLesson
from app.services import practice_ai
from test_learning_path import english, provider, new_word, start, action, ordered_indexes, ARRANGE, complete


def legacy_content(lesson):
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    row = db.get(ContextLesson, lesson['id'])
    content = copy.deepcopy(row.content)
    content.pop('content_policy', None)
    row.content = content
    db.commit()
    dependency.close()


@pytest.mark.parametrize('route', ['create', 'open'])
@pytest.mark.parametrize('kind', ['word', 'topic'])
def test_new_attempt_reuses_content_and_resets_progress_without_provider(client, english, provider, monkeypatch, route, kind):
    url = f'/languages/{english}/learning-path/lessons'
    if kind == 'word':
        source = {'word_id': new_word(client, english)}
    else:
        topic = client.post(f'/languages/{english}/topics', json={'title':'Present tense','description':'Present tense usage', 'level':'A2'}).json()
        source = {'topic_id': topic['id']}
    initial = client.post(url, json=source).json()
    lesson = action(client, english, initial, 'next').json()
    lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, ARRANGE[0])).json()
    old_question = lesson['exercise']['question_id']
    original_generate = practice_ai.generate
    legacy_content(lesson)
    def unavailable(*args, **kwargs):
        raise AssertionError('Opening cached teaching must not call the provider')
    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    response = client.post(url if route == 'create' else f"{url}/{lesson['id']}/open",
                           json={**(source if route == 'create' else {}), 'new_attempt':True})
    assert response.status_code == 200, response.text
    fresh = response.json()
    assert fresh['id'] == lesson['id']
    assert fresh['stage'] == 0 and fresh['progress'] == [0, 0]
    assert fresh['mistakes'] == fresh['assisted'] == 0
    assert fresh['next_review'] == lesson['next_review']
    assert fresh['practice_pending']
    assert action(client, english, fresh, 'next').status_code == 400
    monkeypatch.setattr(practice_ai, 'generate', original_generate)
    prepared = action(client, english, fresh, 'prepare')
    assert prepared.status_code == 200, prepared.text
    assert prepared.json()['content'] == fresh['content']
    begun = action(client, english, prepared.json(), 'next').json()
    assert begun['exercise']['question_id'] != old_question
    assert begun['exercise']['result'] is None
    assert sorted(begun['exercise']['tokens']) != sorted(lesson['exercise']['tokens'])


def test_new_batches_preserve_teaching_and_exclude_previous_tasks(client, english, provider):
    wid = new_word(client, english)
    initial = start(client, english, wid)
    seen = set(ARRANGE)
    previous_attempt = initial['attempt_id']
    for _ in range(2):
        fresh = client.post(f'/languages/{english}/learning-path/lessons', json={'word_id':wid,'new_attempt':True}).json()
        assert fresh['attempt_id'] != previous_attempt
        assert fresh['content'] == initial['content']
        assert fresh['progress'] == [0,0] and fresh['practice_pending']
        prepared = action(client, english, fresh, 'prepare')
        assert prepared.status_code == 200, prepared.text
        prepared = prepared.json()
        assert not prepared['practice_pending'] and prepared['content'] == initial['content']
        # A second prepare request after success neither generates nor changes revision.
        calls = len(provider)
        assert action(client, english, prepared, 'prepare').json()['revision'] == prepared['revision']
        assert len(provider) == calls
        dependency = app.dependency_overrides[get_db](); db = next(dependency)
        row = db.get(ContextLesson, initial['id'])
        sentences = {item['sentence'] for queue in row.content['run']['queues'] for item in queue}
        dependency.close()
        assert len(sentences) == 10 and not seen.intersection(sentences)
        seen.update(sentences)
        previous_attempt = fresh['attempt_id']


def test_preparation_outage_preserves_readable_teaching_and_allows_retry(client, english, provider, monkeypatch):
    initial = start(client, english, new_word(client, english))
    fresh = action(client, english, initial, 'review').json()
    generate = practice_ai.generate
    def unavailable(*args, **kwargs):
        raise practice_ai.AIUnavailable('quota_exceeded')
    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    failed = action(client, english, fresh, 'prepare')
    assert failed.status_code == 503 and 'quota_exceeded' in failed.text
    current = client.get(f"/languages/{english}/learning-path/lessons/{fresh['id']}").json()
    assert current == fresh and current['content'] == initial['content']
    assert action(client, english, current, 'next').status_code == 400
    monkeypatch.setattr(practice_ai, 'generate', generate)
    retried = action(client, english, current, 'prepare')
    assert retried.status_code == 200 and not retried.json()['practice_pending']


def test_preparation_rejects_reused_questions_without_changing_attempt(client, english, provider, monkeypatch):
    from app.schemas.learning_path import LessonExercises
    from test_learning_path import CONTENT
    lesson = start(client, english, new_word(client, english))
    fresh = action(client, english, lesson, 'review').json()
    generate = practice_ai.generate
    def repeated(chain, prompt, schema, **kwargs):
        if schema == LessonExercises:
            return {key:copy.deepcopy(CONTENT[key]) for key in ('arrange','write')}, 'test'
        return generate(chain, prompt, schema, **kwargs)
    monkeypatch.setattr(practice_ai, 'generate', repeated)
    assert action(client, english, fresh, 'prepare').status_code == 503
    assert client.get(f"/languages/{english}/learning-path/lessons/{fresh['id']}").json() == fresh


def test_late_preparation_cannot_overwrite_a_newer_attempt(client, english, provider, monkeypatch, caplog):
    from app.schemas.learning_path import LessonExercises
    lesson = start(client, english, new_word(client, english))
    fresh = action(client, english, lesson, 'review').json()
    generate = practice_ai.generate
    newer = []
    def concurrent(chain, prompt, schema, **kwargs):
        result = generate(chain, prompt, schema, **kwargs)
        if schema == LessonExercises:
            response = client.post(f"/languages/{english}/learning-path/lessons/{fresh['id']}/open", json={'new_attempt':True})
            assert response.status_code == 200
            newer.append(response.json())
        return result
    monkeypatch.setattr(practice_ai, 'generate', concurrent)
    response = action(client, english, fresh, 'prepare')
    assert response.status_code == 409 and 'stale_session' in response.text
    current = client.get(f"/languages/{english}/learning-path/lessons/{fresh['id']}").json()
    assert current['attempt_id'] == newer[0]['attempt_id'] != fresh['attempt_id']
    assert current['practice_pending'] and current['progress'] == [0,0]
    assert 'AI_LESSON_DISCARDED' in caplog.text and 'action=prepare stage=before_save rule=stale_revision' in caplog.text
    assert f"requested_revision={fresh['revision']} current_revision={current['revision']}" in caplog.text


def test_new_attempt_after_completion_keeps_schedule_and_cached_content(client, english, provider, monkeypatch):
    wid = new_word(client, english)
    lesson = complete(client, english, start(client, english, wid))
    before = client.get(f'/languages/{english}/words/{wid}').json()
    def unavailable(*args, **kwargs):
        raise AssertionError('A fresh attempt must reuse the completed content')
    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    response = client.post(f'/languages/{english}/learning-path/lessons', json={'word_id':wid, 'new_attempt':True})
    assert response.status_code == 200, response.text
    fresh = response.json()
    assert fresh['stage'] == 0 and fresh['progress'] == [0, 0]
    assert fresh['next_review'] == lesson['next_review']
    after = client.get(f'/languages/{english}/words/{wid}').json()
    for field in ('learning_status', 'review_stage', 'next_review_date', 'learned_at'):
        assert after[field] == before[field]


def test_restart_legacy_word_does_not_depend_on_content_upgrade(client, english, provider, monkeypatch):
    lesson = action(client, english, start(client, english, new_word(client, english)), 'next').json()
    lesson = action(client, english, lesson, 'answer', token_indexes=ordered_indexes(lesson, ARRANGE[0])).json()
    legacy_content(lesson)
    def unavailable(*args, **kwargs):
        raise practice_ai.AIUnavailable('quota_exceeded')
    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    reset = action(client, english, lesson, 'restart').json()
    assert reset['stage'] == 0 and reset['progress'] == [0, 0]
    assert not reset['practice_pending']
    assert reset['next_review'] == lesson['next_review']


@pytest.mark.parametrize('kind', ['word', 'topic'])
def test_restart_resets_progress_and_reuses_updated_questions(client, english, provider, monkeypatch, kind):
    base = f'/languages/{english}/learning-path/lessons'
    if kind == 'word':
        source = {'word_id': new_word(client, english)}
    else:
        topic = client.post(f'/languages/{english}/topics', json={'title':'Present tense','description':'Present tense usage'}).json()
        source = {'topic_id': topic['id']}
    lesson = client.post(base, json=source).json()
    lesson = action(client, english, lesson, 'next').json()
    lesson = action(client, english, lesson, 'reveal').json()
    lesson = action(client, english, lesson, 'replace').json()
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    before = copy.deepcopy(db.get(ContextLesson, lesson['id']).content['run'])
    dependency.close()

    def unavailable(*args, **kwargs):
        raise AssertionError('Restart must reuse the existing questions')

    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    reset = action(client, english, lesson, 'restart').json()
    assert reset['stage'] == 0 and reset['progress'] == [0, 0]
    assert reset['attempt_id'] != lesson['attempt_id']
    assert not reset['practice_pending'] and reset['answers_revealed'] == 0
    started = action(client, english, reset, 'next').json()
    assert sorted(started['exercise']['tokens']) == sorted(before['queues'][0][0]['sentence'].split())
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    assert db.get(ContextLesson, lesson['id']).content['run']['queues'] == before['queues']
    dependency.close()


def test_legacy_word_opens_without_upgrade_and_explicit_refresh_reports_failure(client, english, provider, monkeypatch):
    lesson = start(client, english, new_word(client, english))
    legacy_content(lesson)
    calls = []
    def unavailable(*args, **kwargs):
        calls.append(True)
        raise practice_ai.AIUnavailable('quota_exceeded')
    monkeypatch.setattr(practice_ai, 'generate', unavailable)
    url = f"/languages/{english}/learning-path/lessons/{lesson['id']}/open"
    for _ in range(2):
        opened = client.post(url).json()
        assert opened['stage'] == 0 and opened['content_upgrade_pending']
    assert calls == []
    response = client.post(url, json={'refresh_content':True})
    assert response.status_code != 200
    assert 'quota_exceeded' in response.text
    assert len(calls) == 1
