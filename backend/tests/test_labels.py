from conftest import native_meaning
def _word(client, lid, term="gatto"):
    course = client.get(f"/languages/{lid}").json()
    return client.post(f"/languages/{lid}/words", json={"term": term, "meanings": native_meaning(course)}).json()


def test_create_label_with_color(client, language):
    r = client.post(f"/languages/{language['id']}/labels", json={"name": "Hayvanlar", "color": "#22c55e"})
    assert r.status_code == 201
    assert r.json()["color"] == "#22c55e"


def test_color_optional(client, language):
    r = client.post(f"/languages/{language['id']}/labels", json={"name": "Fiiller"})
    assert r.json()["color"] is None


def test_attach_multiple_and_idempotent(client, language):
    lid = language["id"]
    a = client.post(f"/languages/{lid}/labels", json={"name": "Hayvanlar"}).json()
    b = client.post(f"/languages/{lid}/labels", json={"name": "Fiiller"}).json()
    w = _word(client, lid)

    client.post(f"/languages/{lid}/words/{w['id']}/labels/{a['id']}")
    r = client.post(f"/languages/{lid}/words/{w['id']}/labels/{b['id']}")
    assert len(r.json()["labels"]) == 2

    # tekrar ekleme idempotent
    r = client.post(f"/languages/{lid}/words/{w['id']}/labels/{a['id']}")
    assert len(r.json()["labels"]) == 2


def test_filter_by_label(client, language):
    lid = language["id"]
    a = client.post(f"/languages/{lid}/labels", json={"name": "Hayvanlar"}).json()
    b = client.post(f"/languages/{lid}/labels", json={"name": "Fiiller"}).json()
    w1 = _word(client, lid, "gatto")
    w2 = _word(client, lid, "mangiare")
    client.post(f"/languages/{lid}/words/{w1['id']}/labels/{a['id']}")
    client.post(f"/languages/{lid}/words/{w1['id']}/labels/{b['id']}")
    client.post(f"/languages/{lid}/words/{w2['id']}/labels/{b['id']}")

    assert len(client.get(f"/languages/{lid}/words", params={"label_id": b["id"]}).json()) == 2
    res = client.get(f"/languages/{lid}/words", params={"label_id": a["id"]}).json()
    assert len(res) == 1 and res[0]["term"] == "gatto"


def test_detach(client, language):
    lid = language["id"]
    a = client.post(f"/languages/{lid}/labels", json={"name": "Hayvanlar"}).json()
    w = _word(client, lid)
    client.post(f"/languages/{lid}/words/{w['id']}/labels/{a['id']}")
    r = client.delete(f"/languages/{lid}/words/{w['id']}/labels/{a['id']}")
    assert len(r.json()["labels"]) == 0


def test_cross_language_label_404(client, language):
    lid = language["id"]
    other = client.post(
        "/languages",
        json={
            "target": {"code": "es", "name": "Spanish", "native_name": "Espanol"},
            "native": {"code": "tr", "name": "Turkish", "native_name": "Türkçe"},
        },
    ).json()
    es_label = client.post(f"/languages/{other['id']}/labels", json={"name": "X"}).json()
    w = _word(client, lid)
    assert client.post(f"/languages/{lid}/words/{w['id']}/labels/{es_label['id']}").status_code == 404


def test_delete_label_keeps_word(client, language):
    lid = language["id"]
    a = client.post(f"/languages/{lid}/labels", json={"name": "Hayvanlar"}).json()
    w = _word(client, lid)
    client.post(f"/languages/{lid}/words/{w['id']}/labels/{a['id']}")

    client.delete(f"/languages/{lid}/labels/{a['id']}")
    r = client.get(f"/languages/{lid}/words/{w['id']}")
    assert r.status_code == 200
    assert len(r.json()["labels"]) == 0  # bag koptu, kelime yasiyor


def test_word_and_topic_labels_are_separate(client, language):
    lid = language["id"]
    word_label = client.post(f"/languages/{lid}/labels", json={"name": "Grammar"}).json()
    topic_label = client.post(f"/languages/{lid}/labels?scope=topic", json={"name": "Grammar"}).json()
    assert word_label["id"] != topic_label["id"]
    assert [item["id"] for item in client.get(f"/languages/{lid}/labels").json()] == [word_label["id"]]
    assert [item["id"] for item in client.get(f"/languages/{lid}/labels?scope=topic").json()] == [topic_label["id"]]

    word = _word(client, lid)
    topic = client.post(f"/languages/{lid}/topics", json={"title": "Clauses", "description": "Clause structure", "label_ids": [topic_label["id"]]})
    assert topic.status_code == 201
    assert topic.json()["labels"][0]["id"] == topic_label["id"]
    assert client.post(f"/languages/{lid}/words/{word['id']}/labels/{topic_label['id']}").status_code == 404
    assert client.patch(f"/languages/{lid}/topics/{topic.json()['id']}", json={"label_ids": [word_label["id"]]}).status_code == 400


def test_blank_label_rejected_but_historical_label_read_remains_compatible(client, language):
    from app.schemas.label import LabelRead
    from datetime import datetime
    assert client.post(f"/languages/{language['id']}/labels",json={'name':'   '}).status_code == 422
    legacy = LabelRead(id=1, course_id=language['id'], name=' ', color=None, scope='word', order_index=0, created_at=datetime.now())
    assert legacy.name == ' '
