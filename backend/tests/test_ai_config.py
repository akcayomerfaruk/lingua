import httpx
import pytest

from app.services import ai_config, practice_ai, suggest


@pytest.fixture(autouse=True)
def isolate_ai_environment(monkeypatch):
    # Tests must not inherit the developer's real .env loaded by app.main.
    for kind in ('TEXT', 'LIVE', 'SPEECH'):
        for suffix in ('MODEL', 'MODEL_FALLBACKS', 'MODELS', 'AUTO_FALLBACK'):
            monkeypatch.delenv(f'AI_{kind}_{suffix}', raising=False)
    monkeypatch.delenv('AI_GEMINI_MODELS', raising=False)


def test_explicit_primary_and_backups(monkeypatch):
    monkeypatch.setenv('AI_TEXT_MODELS', 'gemini-legacy')
    monkeypatch.setenv('AI_TEXT_MODEL', 'gemini-primary')
    monkeypatch.setenv('AI_TEXT_MODEL_FALLBACKS', 'gemini-backup,gemini-primary,gemini-last')
    assert ai_config.resolve()['text']['models'] == ['gemini-primary']
    monkeypatch.setenv('AI_TEXT_MODEL_FALLBACKS', '')
    assert ai_config.resolve()['text']['models'] == ['gemini-primary']
    saved = {'text': {'models': ['gemini-saved'], 'auto_fallback': False}}
    assert ai_config.resolve(saved)['text'] == saved['text']
    monkeypatch.setenv('AI_LIVE_MODEL', 'gemini-custom-live')
    assert ai_config.resolve()['live']['models'][0] == 'gemini-custom-live'
    assert ai_config.resolve()['speech']['models'] == ai_config.DEFAULT_MODELS['speech'][:1]


def test_blank_defaults_legacy_and_capability_precedence(monkeypatch):
    monkeypatch.setenv('AI_TEXT_MODELS', '')
    monkeypatch.setenv('AI_GEMINI_MODELS', '')
    assert ai_config.resolve()['text']['models'] == ai_config.DEFAULT_MODELS['text'][:1]
    monkeypatch.setenv('AI_GEMINI_MODELS', 'gemini-legacy')
    assert ai_config.resolve()['text']['models'] == ['gemini-legacy']
    monkeypatch.setenv('AI_TEXT_MODELS', 'gemini-new, gemini-new,gemini-backup')
    monkeypatch.setenv('AI_LIVE_MODELS', 'gemini-live-test')
    monkeypatch.setenv('AI_SPEECH_MODELS', 'gemini-speech-test')
    monkeypatch.setenv('AI_TEXT_AUTO_FALLBACK', 'false')
    config = ai_config.resolve()
    assert config['text'] == {'models': ['gemini-new'], 'auto_fallback': False}
    assert config['live']['models'] == ['gemini-live-test']
    assert config['speech']['models'] == ['gemini-speech-test']
    saved = {'text': {'models': ['gemini-saved'], 'auto_fallback': False}}
    assert ai_config.resolve(saved)['text'] == saved['text']
    monkeypatch.setenv('AI_TEXT_MODELS', '../../bad')
    assert ai_config.resolve()['text']['models'] == ai_config.DEFAULT_MODELS['text'][:1]


def test_suggestion_transport_redacts_provider_errors_and_stops_on_auth(monkeypatch):
    monkeypatch.setattr(suggest, '_model_names', lambda: ['gemini-first', 'gemini-second'])
    calls = []
    def post(url, **kwargs):
        calls.append(url)
        assert 'params' not in kwargs
        assert kwargs['headers']['x-goog-api-key'] == 'private-key'
        return httpx.Response(401, text='private-key and sensitive provider details',
                              request=httpx.Request('POST', url))
    monkeypatch.setattr(practice_ai.httpx, 'post', post)
    with pytest.raises(suggest.SuggestUnavailable) as error:
        suggest._call_gemini_api('private-key', {}, lambda data: data)
    assert str(error.value) == 'authentication_failed'
    assert len(calls) == 1


def test_active_model_rotates_without_mutating_saved_order():
    chain = {'models': ['gemini-a', 'gemini-b', 'gemini-c'], 'auto_fallback': True}
    assert practice_ai.candidates(chain, 'gemini-b') == ['gemini-a']
    assert chain['models'] == ['gemini-a', 'gemini-b', 'gemini-c']
    chain['auto_fallback'] = False
    assert practice_ai.candidates(chain, 'gemini-b') == ['gemini-a']


def test_full_catalog_available_with_old_saved_chain(client):
    config = client.get('/settings/ai').json()
    assert config['catalog'] == ai_config.DEFAULT_MODELS
    assert len(config['catalog']['text']) == 5
    assert config['catalog']['live'] == ['gemini-3.8-live']
    assert config['catalog']['speech'] == ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']
    config['text']['models'] = ['gemini-3.5-flash-lite']
    saved = client.patch('/settings/ai', json=config).json()
    assert saved['text']['models'] == ['gemini-3.5-flash-lite']
    assert saved['catalog']['text'] == ai_config.DEFAULT_MODELS['text']
    saved['text']['models'] = saved['catalog']['text']
    response = client.patch('/settings/ai', json=saved)
    assert response.status_code == 200
    assert response.json()['text']['models'] == ['gemini-3.8-flash']


def test_retired_live_and_tts_selections_migrate_without_changing_text():
    old = {
        'text': {'models': ['gemini-3.5-flash-lite'], 'auto_fallback': False},
        'live': {'models': ['gemini-3.1-flash-live-preview'], 'auto_fallback': False},
        'speech': {'models': ['gemini-2.5-flash-preview-tts'], 'auto_fallback': False},
    }
    config = ai_config.resolve(old)
    assert config['text']['models'] == old['text']['models']
    assert config['live']['models'] == ['gemini-3.8-live']
    assert config['speech']['models'] == ['gemini-3.8-flash-tts']
    old['speech']['models'] = ['gemini-3.8-flash-lite-tts']
    assert ai_config.resolve(old)['speech']['models'] == ['gemini-3.8-flash-lite-tts']


@pytest.mark.parametrize('status,code', [(429, 'quota_exceeded'), (404, 'model_not_found'), (403, 'model_not_found'), (401, 'authentication_failed'), (500, 'provider_unavailable')])
def test_provider_failure_never_switches_or_retries(monkeypatch, status, code):
    calls = []
    def post(url, **kwargs):
        calls.append(url)
        return httpx.Response(status, request=httpx.Request('POST', url))
    monkeypatch.setattr(practice_ai.httpx, 'post', post)
    with pytest.raises(practice_ai.AIUnavailable) as failure:
        practice_ai.request({'models': ['gemini-chosen', 'gemini-other'], 'auto_fallback': True}, {}, lambda x: x, active='gemini-other', credential='test')
    assert failure.value.code == code
    assert len(calls) == 1 and 'gemini-chosen:' in calls[0]


def test_saved_selection_wins_over_env_and_old_session(client, language, monkeypatch):
    config = client.get('/settings/ai').json()
    config['text'] = {'models': ['gemini-3.5-flash-lite'], 'auto_fallback': False}
    assert client.patch('/settings/ai', json=config).status_code == 200
    monkeypatch.setenv('AI_TEXT_MODEL', 'gemini-other')
    assert client.get('/settings/ai').json()['text']['models'] == ['gemini-3.5-flash-lite']
    path = f"/languages/{language['id']}/practice"
    session = client.post(path, json={'mode': 'chat'}).json()
    def generate(chain, *args):
        assert chain['models'] == ['gemini-3.5-flash-lite']
        return {'reply': 'Hello', 'correction': ''}, chain['models'][0]
    monkeypatch.setattr(practice_ai, 'generate', generate)
    response = client.post(f"{path}/{session['id']}/actions", json={'action': 'message', 'text': 'Hello', 'revision': 0})
    assert response.status_code == 200
    assert response.json()['state']['active_model'] == 'gemini-3.5-flash-lite'
