import copy

import pytest

from app.services import practice_ai
from chat_helpers import provider


@pytest.fixture
def chat(client, language, monkeypatch):
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append((schema.__name__, prompt, kwargs))
        return provider(chain, prompt, schema, **kwargs)
    monkeypatch.setattr(practice_ai, 'generate', generate)
    path = f"/languages/{language['id']}/practice"
    session = client.post(path, json={'mode': 'chat', 'material': 'A conversation reference.'}).json()
    def act(action, **extra):
        nonlocal session
        result = client.post(f"{path}/{session['id']}/actions", json={'action': action, 'revision': session['revision'], **extra})
        if result.is_success: session = result.json()
        return result
    return path, session, act, calls


def test_chat_reply_has_own_role_and_source_bound_notes(client, chat, monkeypatch):
    path, session, act, calls = chat
    original = practice_ai.generate
    def fabricated(*args, **kwargs):
        value, model = original(*args, **kwargs)
        value['notes'].append({'kind': 'major', 'quote': 'absent source', 'explanation': 'Unfounded correction', 'suggestion': ''})
        return value, model
    monkeypatch.setattr(practice_ai, 'generate', fabricated)
    value = act('message', text='i like reading books.', request_id='first-send').json()
    user, assistant = value['state']['messages']
    assert user['client_id'] == 'first-send'
    assert len(user['notes']) == 1 and user['notes'][0]['quote'] == 'i like'
    assert 'notes' not in assistant and user['id'] != assistant['id']
    assert 'writing_format' not in calls[-1][1]
    assert 'AI conversation partner' in calls[-1][2]['system_instruction']
    assert calls[-1][2]['response_schema']['properties']['reply']
    repeated = act('message', text='i like reading books.', request_id='first-send').json()
    assert repeated['state']['messages'] == value['state']['messages']


def test_evaluation_uses_all_sent_messages_excludes_draft_and_invalidates(client, chat):
    path, session, act, calls = chat
    first = act('message', text='FIRST_SENT_MESSAGE I enjoy walking.').json()['state']['messages'][0]
    act('draft', text='UNSENT_DRAFT must never be graded.')
    result = act('evaluate', text='CLIENT_OVERRIDE must be ignored.').json()
    for _, prompt, _ in calls[-2:]:
        assert 'FIRST_SENT_MESSAGE' in prompt
        assert 'UNSENT_DRAFT' not in prompt and 'CLIENT_OVERRIDE' not in prompt
    feedback = result['state']['feedback']
    assert feedback['editorially_reviewed'] and feedback['limited_sample']
    assert feedback['message_count'] == 1 and not result['state']['feedback_stale']
    assert feedback['evidence'][0]['message_id'] == first['id']
    result = act('message', text='Another sent message.').json()
    assert result['state']['feedback_stale']
    assert result['state']['feedback'] == feedback


@pytest.mark.parametrize('invalid', ['assistant', 'invented_quote', 'rejected_audit'])
def test_final_analysis_rejects_unsupported_evidence(chat, monkeypatch, invalid):
    _, _, act, _ = chat
    result = act('message', text='I enjoy going to the park.').json()
    original = practice_ai.generate
    def bad(chain, prompt, schema, **kwargs):
        value, model = original(chain, prompt, schema, **kwargs)
        if schema.__name__ == 'ChatAudit':
            if invalid == 'assistant': value['evidence'][0].update(message_id=result['state']['messages'][1]['id'], quote=result['state']['messages'][1]['text'])
            elif invalid == 'invented_quote': value['evidence'][0]['quote'] = 'I have never said this'
            else: value['valid'] = False
        return value, model
    monkeypatch.setattr(practice_ai, 'generate', bad)
    response = act('evaluate')
    assert response.status_code == 503
    assert response.json()['detail']['code'] == 'invalid_response'


def test_chat_preserves_over_100_messages_and_full_model_context(chat):
    _, _, act, calls = chat
    for i in range(52): result = act('message', text=f'Message {i:03d} about my day.').json()
    assert len(result['state']['messages']) == 104
    assert result['state']['messages'][0]['text'] == 'Message 000 about my day.'
    assert 'Message 000 about my day.' in calls[-1][1]
    assert len({m['id'] for m in result['state']['messages']}) == 104
    act('evaluate')
    assert 'Message 000 about my day.' in calls[-1][1] and 'Message 051 about my day.' in calls[-1][1]


def test_chat_limit_is_explicit_and_preserves_analysis(chat):
    _, _, act, _ = chat
    for _ in range(4): assert act('message', text='A' * 20000).is_success
    response = act('message', text='B' * 20000)
    assert response.status_code == 400 and response.json()['detail']['code'] == 'chat_limit'
    assert act('evaluate').is_success


def test_short_messages_have_an_explicit_turn_limit_without_truncation(chat):
    _, _, act, _ = chat
    for _ in range(200): result = act('message', text='Ciao').json()
    assert len(result['state']['messages']) == 400
    response = act('message', text='One more')
    assert response.status_code == 400 and response.json()['detail']['code'] == 'chat_limit'
    assert act('evaluate').is_success


def test_archive_ignores_unsent_title_and_can_be_analyzed(client, chat):
    path, _, act, _ = chat
    act('message', text='Hello')
    act('message', text='Today I went to the park with my friends.')
    receipt = act('archive_finish', text='UNSENT TITLE').json()
    archived = client.get(f"{path}/{receipt['archive_id']}").json()
    assert archived['state']['history_title'] == 'Today I went to the park with my friends.'
    assert 'UNSENT' not in archived['state']['history_excerpt']
    assert client.get(path+'/history-page?mode=chat').json()['items'][0]['message_count'] == 4
    endpoint = f"{path}/{archived['id']}/actions"
    assert client.post(endpoint, json={'revision': archived['revision'], 'action': 'message', 'text': 'No editing archives'}).status_code == 409
    response = client.post(endpoint, json={'revision': archived['revision'], 'action': 'evaluate'})
    assert response.is_success and response.json()['status'] == 'completed'
    assert not response.json()['state']['feedback_stale']


def test_chat_archive_keeps_reference_when_no_message_was_sent(client, chat):
    path, _, act, _ = chat
    receipt = act('archive_finish', text='Unsent draft, not a title.').json()
    saved = client.get(f"{path}/{receipt['archive_id']}").json()['state']
    assert saved['history_title'] == 'A conversation reference.'
    assert saved['input_material'] == 'A conversation reference.'
    assert saved['draft'] == 'Unsent draft, not a title.'


def test_selection_is_bound_to_actual_message_and_course(client, language, chat, monkeypatch):
    from app.crud import reading
    path, session, act, _ = chat
    result = act('message', text='I enjoy reading books.').json()
    message = result['state']['messages'][0]
    received = []
    monkeypatch.setattr(reading, 'explain', lambda db, cid, data, **kwargs: received.append({**data.model_dump(), **kwargs}) or {'meaning': 'ok'})
    url = f"{path}/{session['id']}/explain"
    body = {'message_id': message['id'], 'selection': 'reading', 'start': 8, 'end': 15}
    assert client.post(url, json=body).is_success
    assert received[0]['passage'] == message['text'] and received[0]['selection'] == 'reading'
    assert received[0]['conversation_context'][0]['text'] == message['text']
    assert client.post(url, json={**body, 'message_id': 'fake'}).status_code == 400
    assert client.post(url, json={**body, 'selection': 'invented'}).status_code == 400
    assert client.post(f"/languages/999/practice/{session['id']}/explain", json=body).status_code == 404
    assert len(received) == 1
    assert act('explain', text='unbound').status_code == 400


def test_chat_selection_reuses_reading_explanation_and_notebook_save(client, language, chat, monkeypatch):
    from test_reading import fake_provider, TEXT, DETAILS
    from app.services import suggest
    path, session, act, _ = chat
    message = act('message', text=TEXT).json()['state']['messages'][0]
    fake_provider(monkeypatch)
    monkeypatch.setattr(suggest, 'suggest_word_details', lambda *args: (copy.deepcopy(DETAILS), 'test', 'gemini'))
    index = TEXT.index('gave up')
    response = client.post(f"{path}/{session['id']}/explain", json={'message_id': message['id'], 'selection': 'gave up', 'start': index, 'end': index + 7})
    assert response.is_success and response.json()['reliable']
    reading = f"/languages/{language['id']}/reading"
    prepared = client.post(reading + '/prepare', json={'token': response.json()['token']})
    assert prepared.is_success
    saved = client.post(reading + '/save', json={'tokens': [prepared.json()['token']]})
    assert saved.is_success and saved.json()['saved'][0]['kind'] == 'phrase'
