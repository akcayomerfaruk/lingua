from conftest import native_meaning
from datetime import date, timedelta
from conftest import seed_word_status
from app.services.schedule import advance


def test_word_defaults_and_public_mastery_guard(client, language):
    lid = language['id']
    word = client.post(f'/languages/{lid}/words', json={'term': 'gatto', 'meanings': native_meaning(language, 'kedi')}).json()
    assert word['learning_status'] == 'new'
    assert word['next_review_date'] is None
    for status in ('reviewing', 'learned'):
        assert client.patch(f"/languages/{lid}/words/{word['id']}/status", json={'status': status}).status_code == 409
    result = client.patch(f"/languages/{lid}/words/{word['id']}/status", json={'status': 'learning'}).json()
    assert result['learning_status'] == 'learning'
    assert result['next_review_date'] is None


def test_schedule_has_55_days_and_delayed_success_uses_actual_day():
    today = date(2026, 1, 1)
    day = today + timedelta(days=1)
    stage = 0
    dates = [day]
    while True:
        stage, day = advance(stage, day)
        if day is None:
            break
        dates.append(day)
    assert [(d-today).days for d in dates] == [1,4,11,25,55]
    assert advance(1, today + timedelta(days=5)) == (2, today + timedelta(days=12))


def test_reset_preserves_historical_first_learning(client, language):
    lid = language['id']
    word = client.post(f'/languages/{lid}/words', json={'term': 'gatto', 'meanings': native_meaning(language, 'kedi')}).json()
    reviewing = seed_word_status(client, lid, word['id']).json()
    result = client.patch(f"/languages/{lid}/words/{word['id']}/status", json={'status': 'new'}).json()
    assert result['next_review_date'] is None
    assert result['learned_at'] == reviewing['learned_at']
    assert result['review_completed_at'] is None


def test_future_review_cannot_advance_and_counts_include_reviewing(client, language):
    lid = language['id']
    word = client.post(f'/languages/{lid}/words', json={'term': 'gatto', 'meanings': native_meaning(language, 'kedi')}).json()
    seed_word_status(client, lid, word['id'])
    assert client.get(f'/languages/{lid}/words/due').json() == []
    assert client.post(f"/languages/{lid}/words/{word['id']}/review", json={'result':'known'}).status_code == 409
    assert client.get(f'/languages/{lid}/words/counts').json()['reviewing'] == 1
    assert len(client.get(f'/languages/{lid}/words', params={'status':'reviewing'}).json()) == 1
