from unittest.mock import patch

import httpx
from pydantic import ValidationError

from app.services import practice_ai
from app.services.practice_ai import AIUnavailable


def test_topic_suggest_uses_saved_text_chain_and_does_not_create_topic(client, language):
    course_id = language['id']
    with patch('app.routers.topics.crud.practice.settings', return_value={'text': {'models': ['selected-model']}}), \
         patch('app.services.topic_suggest.practice_ai.generate', return_value=({'description': 'Bu yapı bir eyleme izin vermeyi anlatır.', 'level': 'B1'}, 'selected-model')) as generate:
        response = client.post(f'/languages/{course_id}/topics/suggest', json={'title': 'let + object + V1'})

    assert response.status_code == 200
    assert response.json() == {'description': 'Bu yapı bir eyleme izin vermeyi anlatır.', 'level': 'B1', 'model': 'selected-model'}
    assert generate.call_args.args[0] == {'models': ['selected-model']}
    assert generate.call_args.kwargs['response_schema']['required'] == ['description', 'level']
    assert 'Italian' in generate.call_args.args[1]
    assert 'Turkish' in generate.call_args.args[1]
    assert client.get(f'/languages/{course_id}/topics').json() == []


def test_topic_suggest_rejects_missing_course_and_bad_output(client, language):
    missing = client.post('/languages/999999/topics/suggest', json={'title': 'relative clause'})
    assert missing.status_code == 404

    with patch('app.services.topic_suggest.practice_ai.generate', side_effect=ValidationError.from_exception_data('TopicSuggestedFields', [])):
        response = client.post(f"/languages/{language['id']}/topics/suggest", json={'title': 'relative clause'})
    assert response.status_code == 503
    assert response.json()['detail']['code'] == 'invalid_response'


def test_topic_suggest_reports_ai_unavailable(client, language):
    with patch('app.services.topic_suggest.practice_ai.generate', side_effect=AIUnavailable('missing_key')):
        response = client.post(f"/languages/{language['id']}/topics/suggest", json={'title': 'relative clause'})
    assert response.status_code == 503
    assert response.json()['detail']['code'] == 'missing_key'


def test_topic_suggest_sends_schema_and_parses_structured_response(client, language, monkeypatch):
    sent = {}

    def post(url, **kwargs):
        sent['url'] = url
        sent['payload'] = kwargs['json']
        return httpx.Response(200, json={
            'candidates': [{'content': {'parts': [{'text': '{"description":"Geniş zaman alışkanlıkları ve genel doğruları anlatır.","level":"A1"}'}]}}]
        }, request=httpx.Request('POST', url))

    monkeypatch.setenv('GEMINI_API_KEY', 'test-key')
    monkeypatch.setattr(practice_ai.httpx, 'post', post)
    with patch('app.routers.topics.crud.practice.settings', return_value={'text': {'models': ['selected-model']}}):
        response = client.post(f"/languages/{language['id']}/topics/suggest", json={'title': 'present simple tense'})

    assert response.status_code == 200
    assert response.json()['level'] == 'A1'
    assert sent['url'].endswith('/models/selected-model:generateContent')
    assert sent['payload']['generationConfig']['responseSchema']['required'] == ['description', 'level']
