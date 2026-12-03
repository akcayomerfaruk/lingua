from collections import defaultdict, deque
from datetime import datetime
import io
import json
import logging
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.schemas.learning_path import LessonExercises
from app.services import ai_observability as logs, practice_ai


def test_console_timestamps_keep_existing_formatter_and_are_idempotent(monkeypatch):
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(logging.Formatter('%(levelname)s: %(message)s'))
    monkeypatch.setattr(logging.getLogger('uvicorn.access'), 'handlers', [handler])
    logs.configure_console_timestamps()
    formatter = handler.formatter
    logs.configure_console_timestamps()
    assert handler.formatter is formatter
    record = logging.LogRecord('uvicorn.access', logging.INFO, '', 0, 'POST /test 503', (), None)
    text = formatter.format(record)
    timestamp, message = text.split(' ', 1)
    parsed = datetime.fromisoformat(timestamp)
    assert parsed.utcoffset() is not None
    assert abs(parsed.timestamp() - record.created) < 0.0011
    assert message == 'INFO: POST /test 503'


def test_local_rolling_count_expires_calls_and_separates_models(monkeypatch, caplog):
    now = [0]
    monkeypatch.setattr(logs, '_starts', defaultdict(deque))
    monkeypatch.setattr(logs, 'time', SimpleNamespace(monotonic=lambda: now[0]))
    caplog.set_level(logging.INFO, logger='uvicorn.error')
    logs.begin_call('model-one', 'LessonExercises', 1)
    now[0] = 20
    logs.begin_call('model-one', 'LessonQualityReview', 1)
    logs.begin_call('model-two', 'speech', 1)
    now[0] = 60
    logs.begin_call('model-one', 'LessonExercises', 1)
    assert [record.getMessage().split('local_model_requests_60s=')[1]
            for record in caplog.records] == ['1', '2', '1', '2']


@pytest.mark.parametrize('status', [429, 503])
def test_provider_status_and_wait_metadata_are_logged_without_secrets(monkeypatch, caplog, status):
    caplog.set_level(logging.INFO, logger='uvicorn.error')
    body = {'error': {'message': 'SECRET_PROVIDER_MESSAGE', 'details': [
        {'@type': 'type.googleapis.com/google.rpc.RetryInfo', 'retryDelay': '34.5s'},
        {'@type': 'type.googleapis.com/google.rpc.QuotaFailure', 'violations': [
            {'quotaId': 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier', 'description': 'SECRET_DESCRIPTION'},
            {'quotaId': 'SECRET_BAD\nLOG_INJECTION'},
        ]},
    ]}}
    monkeypatch.setattr(practice_ai.httpx, 'post', lambda url, **kwargs:
                        httpx.Response(status, headers={'Retry-After': '12'}, json=body, request=httpx.Request('POST', url)))
    token = logs.request_id.set('request-123')
    try:
        with pytest.raises(practice_ai.AIUnavailable) as failure:
            practice_ai.request({'models': ['gemini-test']}, {'secret': 'SECRET_PROMPT'}, lambda data: data,
                                credential='SECRET_API_KEY', operation='LessonExercises')
    finally:
        logs.request_id.reset(token)
    assert failure.value.code == ('quota_exceeded' if status == 429 else 'provider_unavailable')
    text = caplog.text
    assert f'http_status={status}' in text
    assert 'operation=LessonExercises' in text and 'model=gemini-test' in text
    assert 'request_id=request-123' in text and 'elapsed_ms=' in text
    assert 'retry_after_s=34.5' in text
    assert 'quota_ids=GenerateRequestsPerMinutePerProjectPerModel-FreeTier' in text
    assert 'SECRET' not in text and 'generativelanguage.googleapis.com' not in text


@pytest.mark.parametrize('error,reason', [(httpx.ReadTimeout('SECRET_TIMEOUT'), 'timeout'),
                                         (httpx.ConnectError('SECRET_NETWORK'), 'network_error')])
def test_network_failures_are_distinguishable_without_exception_text(monkeypatch, caplog, error, reason):
    caplog.set_level(logging.INFO, logger='uvicorn.error')
    def post(*args, **kwargs):
        raise error
    monkeypatch.setattr(practice_ai.httpx, 'post', post)
    with pytest.raises(practice_ai.AIUnavailable):
        practice_ai.request({'models': ['gemini-test']}, {}, lambda data: data, credential='SECRET_API_KEY')
    assert 'AI_FAILURE' in caplog.text and f'reason={reason}' in caplog.text
    assert 'SECRET' not in caplog.text


def test_invalid_success_response_is_logged_separately(monkeypatch, caplog):
    caplog.set_level(logging.INFO, logger='uvicorn.error')
    monkeypatch.setattr(practice_ai.httpx, 'post', lambda url, **kwargs:
                        httpx.Response(200, text='SECRET_INVALID_JSON', request=httpx.Request('POST', url)))
    with pytest.raises(practice_ai.AIUnavailable) as failure:
        practice_ai.request({'models': ['gemini-test']}, {}, lambda data: data, credential='test')
    assert failure.value.code == 'invalid_response'
    assert failure.value.reason == 'invalid_json' and 'reason=invalid_json' in caplog.text
    assert 'http_status=200' in caplog.text and 'AI_INVALID_RESPONSE' in caplog.text
    assert 'SECRET' not in caplog.text


def test_invalid_lesson_schema_logs_structure_and_provider_metadata_without_payload(monkeypatch, caplog):
    caplog.set_level(logging.INFO, logger='uvicorn.error')
    monkeypatch.setenv('GEMINI_API_KEY', 'SECRET_API_KEY')
    generated = {'arrange':[{'sentence':'SECRET_SENTENCE', 'translation':None, 'accepted':['SECRET_ANSWER']}],
                 'write':[]}
    body = {'candidates':[{'finishReason':'MAX_TOKENS',
                           'content':{'parts':[{'text':json.dumps(generated)}]}}],
            'usageMetadata':{'promptTokenCount':123, 'candidatesTokenCount':5, 'thoughtsTokenCount':6000}}
    monkeypatch.setattr(practice_ai.httpx, 'post', lambda url, **kwargs:
                        httpx.Response(200, json=body, request=httpx.Request('POST', url)))
    with pytest.raises(practice_ai.AIUnavailable) as failure:
        practice_ai.generate({'models':['gemini-test']}, 'SECRET_PROMPT', LessonExercises, timeout=25)
    assert failure.value.reason == 'response_schema'
    assert 'arrange.0.translation:string_type' in failure.value.fields
    assert 'write:too_short' in failure.value.fields
    for metadata in ('timeout_s=25', 'reason=response_schema', 'finish_reason=MAX_TOKENS',
                     'input_tokens=123', 'output_tokens=5', 'thinking_tokens=6000'):
        assert metadata in caplog.text
    assert 'SECRET' not in caplog.text


def test_existing_503_retry_logs_both_physical_requests(monkeypatch, caplog):
    caplog.set_level(logging.INFO, logger='uvicorn.error')
    monkeypatch.setattr(logs, '_starts', defaultdict(deque))
    monkeypatch.setattr(practice_ai.time, 'sleep', lambda seconds: None)
    statuses = iter([503, 200])
    monkeypatch.setattr(practice_ai.httpx, 'post', lambda url, **kwargs:
                        httpx.Response(next(statuses), json={'ok': True}, request=httpx.Request('POST', url)))
    value, model = practice_ai.request({'models': ['gemini-test']}, {}, lambda data: data,
                                      credential='test', retry_503=True)
    assert value == {'ok': True} and model == 'gemini-test'
    sends = [record.getMessage() for record in caplog.records if record.getMessage().startswith('AI_SEND')]
    assert len(sends) == 2
    assert 'attempt=1 local_model_requests_60s=1' in sends[0]
    assert 'attempt=2 local_model_requests_60s=2' in sends[1]
    assert sends[0].split('call_id=')[1].split()[0] != sends[1].split('call_id=')[1].split()[0]


@pytest.mark.parametrize('body', [None, [], {'error': 'bad'}, {'error': {'details': 'bad'}},
                                {'error': {'details': [{'@type': 'type.googleapis.com/google.rpc.QuotaFailure', 'violations': 'bad'}]}}])
def test_malformed_error_metadata_does_not_mask_the_provider_status(body):
    assert logs.rate_limit_metadata(httpx.Response(429, json=body)) == {}


def test_api_failure_correlates_with_provider_call_and_resets_context(monkeypatch, caplog):
    caplog.set_level(logging.INFO, logger='uvicorn.error')
    monkeypatch.setattr(practice_ai.httpx, 'post', lambda url, **kwargs:
                        httpx.Response(429, request=httpx.Request('POST', url)))
    app = create_app(initialize_db=False)
    @app.post('/test-ai-observability')
    def fail():
        return practice_ai.request({'models': ['gemini-test']}, {}, lambda data: data, credential='test')
    with TestClient(app) as client:
        for _ in range(2):
            response = client.post('/test-ai-observability')
            assert response.status_code == 503
            assert response.json()['detail']['code'] == 'quota_exceeded'
    messages = [record.getMessage() for record in caplog.records if record.getMessage().startswith('AI_')]
    ids = [text.split('request_id=')[1].split()[0] for text in messages]
    assert len(messages) == 6
    assert len(set(ids[:3])) == len(set(ids[3:])) == 1 and ids[0] != ids[3]
    assert 'AI_ENDPOINT_FAILURE' in messages[2] and 'api_status=503 code=quota_exceeded' in messages[2]
    assert logs.request_id.get() == '-'
