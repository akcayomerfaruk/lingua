from app.services import practice_ai


def test_personal_topic_practice_accepts_new_topic_without_changing_status(client, language, monkeypatch):
    cid = language['id']
    topic = client.post(f'/languages/{cid}/topics', json={'title': 'If clauses', 'description': 'Third conditional examples', 'level': 'B2'}).json()
    body = {'mode': 'grammar', 'source': 'selected', 'topic_selection': 'manual',
            'topic_ids': [topic['id']], 'word_selection': 'none', 'topic': topic['title'], 'level': topic['level']}
    result = client.post(f'/languages/{cid}/practice', json=body)
    assert result.status_code == 201, result.text
    session = result.json()
    assert session['state']['topics'] == ['If clauses']
    assert session['state']['topic_context'] == [{'title': 'If clauses', 'description': 'Third conditional examples'}]
    assert 'program' not in session['state']
    def generate(chain, prompt, schema, **kwargs):
        assert 'Third conditional examples' in prompt
        assert 'prerequisite' in prompt
        return {'title': 'If clauses', 'passage': 'A short explanation.', 'questions': [
            {'question': 'Choose the example', 'options': ['A', 'B'], 'answer': 0, 'explanation': 'A is correct.'}]}, 'test-model'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    endpoint = f"/languages/{cid}/practice/{session['id']}/actions"
    material = client.post(endpoint, json={'revision': 0, 'action': 'generate', 'request_id': 'generate'}).json()
    assert material['state']['material']['passage'] == 'A short explanation.'
    assert 'answer' not in material['state']['material']['questions'][0]
    answered = client.post(endpoint, json={'revision': material['revision'], 'action': 'answers', 'answers': [0], 'request_id': 'answer'}).json()
    assert answered['state']['results'][0]['correct']
    assert client.get(f"/languages/{cid}/topics/{topic['id']}").json()['status'] == 'new'
    body['topic_ids'] = [999999]
    assert client.post(f'/languages/{cid}/practice', json=body).status_code == 400
    assert client.post('/languages/999/practice', json=body).status_code == 404
