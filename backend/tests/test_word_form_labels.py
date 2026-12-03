from conftest import native_meaning
def test_word_labels_are_saved_with_form_and_can_be_cleared(client, language):
    base = f"/languages/{language['id']}"
    label = client.post(base + "/labels", json={"name": "Travel", "scope": "word"}).json()
    # Scope is supplied in the query by the labels client; the default is word.
    response = client.post(base + "/words", json={"term": "car", "meanings": native_meaning(language), "label_ids": [label["id"]]})
    assert response.status_code == 201
    word = response.json()
    assert [item["id"] for item in word["labels"]] == [label["id"]]
    url = base + f"/words/{word['id']}"
    assert client.patch(url, json={"term": "cars"}).json()["labels"][0]["id"] == label["id"]
    assert client.patch(url, json={"label_ids": []}).json()["labels"] == []
    assert client.patch(url, json={"label_ids": None}).status_code == 422


def test_word_form_rejects_wrong_scope_and_course_without_partial_edit(client, language):
    base = f"/languages/{language['id']}"
    topic_label = client.post(base + "/labels?scope=topic", json={"name": "Grammar"}).json()
    word = client.post(base + "/words", json={"term": "car", "meanings": native_meaning(language)}).json()
    url = base + f"/words/{word['id']}"
    response = client.patch(url, json={"term": "changed", "label_ids": [topic_label["id"]]})
    assert response.status_code == 422
    assert client.get(url).json()["term"] == "car"
    other = client.post('/languages', json={"target": {"code": "fr", "name": "French"}, "native": {"code": "tr", "name": "Turkish"}}).json()
    foreign = client.post(f"/languages/{other['id']}/labels", json={"name": "Other"}).json()
    assert client.post(base + "/words", json={"term": "invalid", "meanings": native_meaning(language), "label_ids": [foreign["id"]]}).status_code == 422
