import pytest
from app.services import practice_ai
from listening_helpers import provider as listening_provider


def base(language):
    return f"/languages/{language['id']}/practice"


@pytest.mark.parametrize('assigned', [True, False])
def test_writing_feedback_receives_actual_assignment_or_explicit_absence(client, language, monkeypatch, assigned):
    prompts = []
    task = {'title': 'Letter to a museum', 'prompt': 'Ask about wheelchair access and opening hours.',
        'requirements':['Ask about wheelchair access','Ask about opening hours','Write 10–100 words.'],
        'audience':'Museum staff','purpose':'Request information','guiding_questions':['When does it open?','Is it accessible?'],
        'min_words':10,'max_words':100,'length_requirement':'Write 10–100 words.'}
    def generate(chain, prompt, schema, **kwargs):
        prompts.append(prompt)
        if schema.__name__ == 'ContentReview': return {'valid':True,'issues':[],'edits':[]}, 'test'
        if schema.__name__ == 'NewWritingTask':
            return task, 'test'
        return {'valid':True, 'revision_faithful':'preserved', 'summary': 'Review', 'strengths': [], 'improvements': [], 'revision': '', 'requirements': [{'requirement': 'Ask about wheelchair access', 'status': 'missing', 'evidence': '', 'explanation': 'Erişim sorusu yok.'}, {'requirement': 'Ask about opening hours', 'status': 'missing', 'evidence': '', 'explanation': 'Saat sorusu yok.'}, {'requirement':'Write 10–100 words.','status':'missing','evidence':'','explanation':'Too short.'}]}, 'test'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    path = base(language)
    session = client.post(path, json={'mode': 'writing'}).json()
    if assigned:
        session = client.post(f"{path}/{session['id']}/actions", json={'action': 'generate', 'revision': session['revision']}).json()
    response = client.post(f"{path}/{session['id']}/actions", json={'action': 'evaluate', 'revision': session['revision'], 'text': 'Football is my favorite sport.'})
    assert response.status_code == 200
    assert 'Football is my favorite sport.' in prompts[-1]
    if assigned:
        assert task['title'] in prompts[-1] and task['prompt'] in prompts[-1]
    else:
        assert 'No assignment was provided' in prompts[-1]


def test_own_writing_has_no_hidden_genre_in_feedback_context(client, language, monkeypatch):
    prompts = []
    def generate(chain, prompt, schema, **kwargs):
        prompts.append(prompt)
        return {'valid':True,'revision_faithful':'preserved','summary': 'Review', 'strengths': [], 'improvements': [], 'revision': ''}, 'test'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    path = base(language)
    session = client.post(path, json={'mode': 'writing', 'material': 'My grandmother has a garden.', 'writing_format': None}).json()
    assert session['state']['writing_format'] is None
    response = client.post(f"{path}/{session['id']}/actions", json={'action': 'evaluate', 'revision': 0})
    assert response.status_code == 200
    assert '"writing_format"' not in prompts[-1]
    assert 'No assignment was provided' in prompts[-1]


def test_drafts_history_and_course_isolation(client, language):
    path = base(language)
    created = client.post(path, json={'mode': 'writing', 'source': 'free'}).json()
    sid = created['id']
    updated = client.post(f'{path}/{sid}/actions', json={'action': 'draft', 'revision': 0, 'text': 'My first paragraph.'})
    assert updated.status_code == 200
    assert client.get(f'{path}/{sid}').json()['state']['draft'] == 'My first paragraph.'
    assert sid < 0
    assert client.get(path).json() == []
    assert client.get(f'/languages/999/practice/{sid}').status_code == 404
    assert client.post(f'{path}/{sid}/actions', json={'action': 'draft', 'revision': 0, 'text': 'stale'}).status_code == 409
    assert client.post(f'{path}/{sid}/actions', json={'action': 'finish', 'revision': 1}).status_code == 200
    assert client.post(f'{path}/{sid}/actions', json={'action': 'draft', 'revision': 2, 'text': 'too late'}).status_code == 404


def test_history_is_empty_and_discard_is_course_scoped(client, language):
    path = base(language)
    sid = client.post(path, json={'mode': 'chat'}).json()['id']
    assert client.get(f'{path}/history-page').json()['total'] == 0
    assert client.get(f'{path}/history-page?page=0').status_code == 422
    assert client.delete(f'/languages/999/practice/{sid}').status_code == 404
    assert client.get(f'{path}/{sid}').status_code == 200
    assert client.post(f'{path}/{sid}/discard').status_code == 204
    assert client.post(f'{path}/{sid}/discard').status_code == 204
    assert client.get(f'{path}/{sid}').status_code == 404


def test_history_and_summary_never_include_transient_content(client, language):
    path = base(language)
    for mode in ['writing', 'chat', 'speaking', 'shadowing', 'pronunciation']:
        created = client.post(path, json={'mode': mode}).json()
        assert created['id'] < 0
    assert client.get(f'{path}/history-page?search=travel&mode=listening&sort=oldest').json()['items'] == []
    assert client.get(path).json() == []
    assert client.get(f"/languages/{language['id']}/practice-summary").json() == []
    assert client.get(f'{path}/history-page?mode=invalid').status_code == 422
    assert client.get(f'{path}/history-page?sort=invalid').status_code == 422


def test_material_hides_answers_and_checks_choices(client, language, monkeypatch):
    monkeypatch.setattr(practice_ai, 'generate', listening_provider)
    path = base(language)
    sid = client.post(path, json={'mode': 'listening'}).json()['id']
    response = client.post(f'{path}/{sid}/actions', json={'action': 'generate', 'revision': 0})
    assert response.status_code == 200
    assert 'answer' not in response.json()['state']['material']['questions'][0]
    assert client.post(f'{path}/{sid}/actions', json={'action': 'answers', 'revision': 1, 'answers': [8]}).status_code == 400
    checked = client.post(f'{path}/{sid}/actions', json={'action': 'answers', 'revision': 1, 'answers': [0, 0, 0, 0]}).json()
    assert checked['state']['results'][0]['correct'] is True
    assert checked['state']['material']['questions'][0]['answer'] == 0
    assert client.get(f"/languages/{language['id']}/words").json() == []


def test_provider_failure_preserves_draft(client, language, monkeypatch):
    def fail(*args, **kwargs):
        raise practice_ai.AIUnavailable('quota_exceeded')
    monkeypatch.setattr(practice_ai, 'generate', fail)
    path = base(language)
    sid = client.post(path, json={'mode': 'writing'}).json()['id']
    client.post(f'{path}/{sid}/actions', json={'action': 'draft', 'revision': 0, 'text': 'Preserve this draft.'})
    result = client.post(f'{path}/{sid}/actions', json={'action': 'evaluate', 'revision': 1})
    assert result.status_code == 503
    assert result.json()['detail']['code'] == 'quota_exceeded'
    restored = client.get(f'{path}/{sid}').json()
    assert restored['revision'] == 1
    assert restored['state']['draft'] == 'Preserve this draft.'


def test_context_and_carry_are_owned_by_course(client, language):
    path = base(language)
    assert client.post(path, json={'mode': 'chat', 'source': 'selected', 'word_ids': [999]}).status_code == 400
    assert client.post(path, json={'mode': 'chat', 'parent_id': 999}).status_code == 404
    parent = client.post(path, json={'mode': 'listening', 'material': 'A story from my notebook.'}).json()
    child = client.post(path, json={'mode': 'chat', 'parent_id': parent['id']}).json()
    assert child['state']['input_material'] == 'A story from my notebook.'


def test_settings_validation_no_secrets(client, monkeypatch):
    monkeypatch.setenv('GEMINI_API_KEY', 'secret-must-not-appear')
    config = client.get('/settings/ai').json()
    assert config['key_configured'] is True
    assert 'secret-must-not-appear' not in str(config)
    config['text'] = {'models': ['gemini-second', 'gemini-first'], 'auto_fallback': False}
    assert client.patch('/settings/ai', json=config).status_code == 200
    assert client.get('/settings/ai').json()['text']['models'][0] == 'gemini-second'
    config['text']['models'] = ['../../invalid']
    assert client.patch('/settings/ai', json=config).status_code == 422


def test_json_fallback_and_auth_stops(monkeypatch):
    import httpx
    monkeypatch.setenv('GEMINI_API_KEY', 'test')
    calls = []
    def post(url, **kwargs):
        calls.append(url)
        return httpx.Response(200, json={'ok': len(calls) == 2}, request=httpx.Request('POST', url))
    monkeypatch.setattr(practice_ai.httpx, 'post', post)
    def parse(data):
        if not data['ok']:
            raise ValueError('bad answer')
        return data
    chain = {'models': ['gemini-one', 'gemini-two'], 'auto_fallback': True}
    with pytest.raises(practice_ai.AIUnavailable) as failure:
        practice_ai.request(chain, {}, parse)
    assert failure.value.code == 'invalid_response'
    assert len(calls) == 1
    calls.clear()
    def unauthorized(url, **kwargs):
        calls.append(url)
        return httpx.Response(401, request=httpx.Request('POST', url))
    monkeypatch.setattr(practice_ai.httpx, 'post', unauthorized)
    with pytest.raises(practice_ai.AIUnavailable) as exc:
        practice_ai.request(chain, {}, parse)
    assert exc.value.code == 'authentication_failed'
    assert len(calls) == 1


def test_speech_falls_back_when_provider_returns_only_text(monkeypatch):
    import base64
    import httpx
    monkeypatch.setenv('GEMINI_API_KEY', 'test')
    calls = []
    def post(url, **kwargs):
        calls.append(url)
        part = {'text': 'No audio available'} if len(calls) == 1 else {
            'inlineData': {'mimeType': 'audio/L16;rate=24000', 'data': base64.b64encode(b'\x00\x00' * 24).decode()}}
        return httpx.Response(200, json={'candidates': [{'content': {'parts': [part]}}]}, request=httpx.Request('POST', url))
    monkeypatch.setattr(practice_ai.httpx, 'post', post)
    with pytest.raises(practice_ai.AIUnavailable) as exc:
        practice_ai.speech({'models': ['gemini-one', 'gemini-two'], 'auto_fallback': True}, 'Hello')
    assert exc.value.code == 'invalid_response'
    assert len(calls) == 1


def test_new_tts_uses_verbatim_text_and_keeps_valid_wav(monkeypatch):
    import base64
    import io
    import wave
    import httpx
    monkeypatch.setenv('GEMINI_API_KEY', 'test')
    buffer = io.BytesIO()
    with wave.open(buffer, 'wb') as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(24000)
        wav.writeframes(b'\x00\x00' * 24)
    expected = buffer.getvalue()

    def post(url, **kwargs):
        assert 'gemini-3.8-flash-tts:generateContent' in url
        assert kwargs['json']['contents'][0]['parts'][0]['text'] == 'Hello, world.'
        assert kwargs['json']['generationConfig']['speechConfig']['voiceConfig'] == {'voice': 'Kore'}
        body = {'candidates': [{'content': {'parts': [{'inlineData': {
            'mimeType': 'audio/wav', 'data': base64.b64encode(expected).decode(),
        }}]}}]}
        return httpx.Response(200, json=body, request=httpx.Request('POST', url))

    monkeypatch.setattr(practice_ai.httpx, 'post', post)
    audio, model = practice_ai.speech({'models': ['gemini-3.8-flash-tts'], 'auto_fallback': False}, 'Hello, world.')
    assert audio == expected
    assert model == 'gemini-3.8-flash-tts'


def test_audio_reuses_recording(client, language, monkeypatch):
    monkeypatch.setattr(practice_ai, 'generate', listening_provider)
    calls = []
    def speech(*args):
        calls.append(True)
        return b'RIFF-fake-audio', 'gemini-test-tts'
    monkeypatch.setattr(practice_ai, 'speech', speech)
    path = base(language)
    sid = client.post(path, json={'mode': 'listening'}).json()['id']
    client.post(f'{path}/{sid}/actions', json={'action': 'generate', 'revision': 0})
    assert client.post(f'{path}/{sid}/audio').content == b'RIFF-fake-audio'
    assert client.post(f'{path}/{sid}/audio').content == b'RIFF-fake-audio'
    assert len(calls) == 1


def test_transcript_retry_is_idempotent(client, language):
    path = base(language)
    sid = client.post(path, json={'mode': 'speaking'}).json()['id']
    body = {'action': 'transcript', 'revision': 0, 'text': 'Hello', 'role': 'user', 'request_id': 'retry-1'}
    first = client.post(f'{path}/{sid}/actions', json=body).json()
    again = client.post(f'{path}/{sid}/actions', json=body).json()
    assert again['revision'] == first['revision'] == 1
    assert len(again['state']['messages']) == 1
    assert 'request_ids' not in again['state']


def test_live_model_is_not_replaced_by_feedback(client, language, monkeypatch):
    from chat_helpers import provider
    monkeypatch.setattr(practice_ai, 'generate', lambda *a, **kw: (provider(*a, **kw)[0], 'gemini-text'))
    path = base(language)
    sid = client.post(path, json={'mode': 'speaking'}).json()['id']
    selected = client.get('/settings/ai').json()['live']['models'][0]
    client.post(f'{path}/{sid}/actions', json={'action': 'select_model', 'revision': 0, 'text': selected})
    client.post(f'{path}/{sid}/actions', json={'action': 'transcript', 'revision': 1, 'text': 'Hello, my name is Alex.'})
    result = client.post(f'{path}/{sid}/actions', json={'action': 'evaluate', 'revision': 2}).json()
    assert result['state']['live_model'] == selected
    assert result['state']['active_model'] == 'gemini-text'


def test_live_token_is_constrained_and_never_exposes_api_key(monkeypatch):
    import httpx
    monkeypatch.setenv('GEMINI_API_KEY', 'private-api-key')
    sent = {}
    def post(url, **kwargs):
        sent.update(kwargs['json'])
        return httpx.Response(200, json={'name': 'auth_tokens/short-lived'}, request=httpx.Request('POST', url))
    monkeypatch.setattr(practice_ai.httpx, 'post', post)
    result = practice_ai.live_token('gemini-live-test', 'Speak English')
    assert sent['uses'] == 1
    assert sent['bidiGenerateContentSetup']['model'] == 'models/gemini-live-test'
    assert sent['bidiGenerateContentSetup']['generationConfig']['responseModalities'] == ['AUDIO']
    assert 'private-api-key' not in str(result)
