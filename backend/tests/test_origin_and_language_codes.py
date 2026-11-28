import pytest


@pytest.mark.parametrize('origin', ['http://untrusted.invalid', 'null', 'http://localhost:5173.attacker.invalid'])
def test_untrusted_simple_post_cannot_schedule_deletion(client, language, origin):
    cid = language['id']
    response = client.post(f'/languages/{cid}/deletion', headers={'Origin': origin, 'Content-Type': 'text/plain'})
    assert response.status_code == 403
    assert client.get(f'/languages/{cid}').status_code == 200


@pytest.mark.parametrize('origin', [None, 'http://localhost:5173', 'http://127.0.0.1:5173'])
def test_trusted_and_nonbrowser_clients_can_write(client, language, origin):
    headers = {'Origin': origin} if origin else {}
    response = client.post(f"/languages/{language['id']}/deletion", headers=headers)
    assert response.status_code == 200
    assert client.post(f"/languages/deletions/{response.json()['token']}/undo", headers=headers).status_code == 200


@pytest.mark.parametrize('code', ['pt/BR', '../en', 'en?x', 'en#x', 'a b', 'x' * 64])
def test_new_language_rejects_invalid_code(client, code):
    response = client.post('/languages', json={'target': {'code': code, 'name': 'Custom'}, 'native': {'code': 'tr', 'name': 'Turkish'}})
    assert response.status_code == 400
    assert client.get('/languages').json() == []


def test_language_subtags_remain_supported(client):
    response = client.post('/languages', json={'target': {'code': 'zh-Hant-TW', 'name': 'Chinese'}, 'native': {'code': 'pt-BR', 'name': 'Portuguese'}})
    assert response.status_code == 201
