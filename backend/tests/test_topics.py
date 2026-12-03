def test_create_defaults(client, language):
    r = client.post(f"/languages/{language['id']}/topics", json={"title": "Selamlasma", "description": "Greetings"})
    assert r.status_code == 201
    t = r.json()
    assert t["status"] == "new"
    assert t["level"] is None
    assert t["completed_at"] is None


def test_description_required_on_create_and_when_replacing_it(client, language):
    url = f"/languages/{language['id']}/topics"
    for body in ({"title":"Past tense"}, {"title":"Past tense","description":"   "}):
        response = client.post(url, json=body)
        assert response.status_code == 422 and response.json()["detail"]["code"] == "missing_description"
    topic = client.post(url, json={"title":"Past tense","description":"  Past events  "}).json()
    assert topic["description"] == "Past events" and topic["level"] is None
    response = client.patch(f"{url}/{topic['id']}", json={"description":None})
    assert response.status_code == 422 and response.json()["detail"]["code"] == "missing_description"


def test_ordering(client, language):
    lid = language["id"]
    client.post(f"/languages/{lid}/topics", json={"title": "Selamlasma", "description": "Greetings", "order_index": 1})
    client.post(f"/languages/{lid}/topics", json={"title": "Sayilar", "description": "Numbers", "order_index": 0})
    titles = [x["title"] for x in client.get(f"/languages/{lid}/topics").json()]
    assert titles == ["Sayilar", "Selamlasma"]


def test_topic_level_create_update_and_validation(client, language):
    lid = language["id"]
    topic = client.post(f"/languages/{lid}/topics", json={"title": "Clauses", "description": "Clause structure", "level": "B1"})
    assert topic.status_code == 201
    assert topic.json()["level"] == "B1"
    topic_id = topic.json()["id"]
    changed = client.patch(f"/languages/{lid}/topics/{topic_id}", json={"level": "C2"})
    assert changed.status_code == 200
    assert changed.json()["level"] == "C2"
    assert client.patch(f"/languages/{lid}/topics/{topic_id}", json={"level": "D1"}).status_code == 422
    cleared = client.patch(f"/languages/{lid}/topics/{topic_id}", json={"level": None})
    assert cleared.json()["level"] is None


def test_topic_mastery_requires_learning_program(client, language):
    lid = language["id"]
    topic = client.post(f"/languages/{lid}/topics", json={"title": "X", "description": "Sample topic"}).json()
    for status in ("reviewing", "learned"):
        response = client.patch(f"/languages/{lid}/topics/{topic['id']}", json={"status": status})
        assert response.status_code == 409
    response = client.patch(f"/languages/{lid}/topics/{topic['id']}", json={"status": "learning"})
    assert response.json()["status"] == "learning"
    assert response.json()["completed_at"] is None


def test_isolation(client, language):
    lid = language["id"]
    other = client.post(
        "/languages",
        json={
            "target": {"code": "es", "name": "Spanish", "native_name": "Espanol"},
            "native": {"code": "tr", "name": "Turkish", "native_name": "Türkçe"},
        },
    ).json()
    t = client.post(f"/languages/{lid}/topics", json={"title": "X", "description": "Sample topic"}).json()
    # baska dil uzerinden erisim
    assert client.get(f"/languages/{other['id']}/topics/{t['id']}").status_code == 404


def test_missing_language_404(client):
    assert client.post("/languages/9999/topics", json={"title": "X", "description": "Sample topic"}).status_code == 404


def test_cascade_on_language_delete(client, language):
    lid = language["id"]
    t = client.post(f"/languages/{lid}/topics", json={"title": "X", "description": "Sample topic"}).json()
    client.delete(f"/languages/{lid}")
    assert client.get(f"/languages/{lid}/topics/{t['id']}").status_code == 404
