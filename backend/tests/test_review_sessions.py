from conftest import seed_word_status
from datetime import date, timedelta

import app.crud.review_session as review_crud


class Tomorrow(date):
    @classmethod
    def today(cls):
        return date.today() + timedelta(days=1)


def _learned_word(
    client,
    course,
    term="accuse",
    meaning="suçlamak",
    example=None,
    translation=None,
):
    payload = {
        "term": term,
        "meanings": [{"language_id": course["native_language"]["id"], "value": meaning}],
    }
    if example:
        payload["example_sentence"] = example
    if translation:
        payload["example_translation"] = translation
    word = client.post(f"/languages/{course['id']}/words", json=payload).json()
    seed_word_status(client, course["id"], word["id"])
    return word


def _answer(client, course, session, submitted):
    task = session["current_task"]
    return client.post(
        f"/languages/{course['id']}/review-sessions/{session['id']}/answer",
        json={
            "attempt_token": task["attempt_token"],
            "question_type": task["question_type"],
            "submitted_answer": submitted,
        },
    )


def _english_course(client):
    return client.post(
        "/languages",
        json={
            "target": {"code": "en", "name": "English", "native_name": "English"},
            "native": {"code": "tr", "name": "Turkish", "native_name": "Türkçe"},
            "helpers": [{"code": "it", "name": "Italian", "native_name": "Italiano"}],
        },
    ).json()


def test_review_uses_two_writing_tests_and_advances_from_work_day(client, language, monkeypatch):
    word = _learned_word(
        client,
        language,
        example="They accuse their neighbour.",
        translation="Komşularını suçluyorlar.",
    )
    monkeypatch.setattr(review_crud, "date", Tomorrow)

    session = client.post(f"/languages/{language['id']}/review-sessions/current").json()
    assert session["current_task"]["question_type"] == "meaning"
    after_meaning = _answer(client, language, session, "accuse").json()["session"]
    assert after_meaning["current_task"]["question_type"] == "context"
    assert "___" in after_meaning["current_task"]["prompt"]
    assert after_meaning["current_task"]["prompt_translation"] == "Komşularını suçluyorlar."

    finished = _answer(client, language, after_meaning, "accuse").json()["session"]
    assert finished["phase"] == "results_remediation"
    assert finished["items"][0]["item_status"] == "awaiting_decision"
    stored = client.get(f"/languages/{language['id']}/words/{word['id']}").json()
    assert stored["review_stage"] == 0
    decided = client.post(f"/languages/{language['id']}/review-sessions/{session['id']}/items/{finished['items'][0]['id']}/decision", json={"action": "success"})
    assert decided.status_code == 200
    stored = client.get(f"/languages/{language['id']}/words/{word['id']}").json()
    assert stored["review_stage"] == 1
    assert stored["next_review_date"] == str(Tomorrow.today() + timedelta(days=3))

    monkeypatch.setattr(review_crud, "date", date)
    overview = client.get(
        f"/languages/{language['id']}/review-sessions/overview"
    )
    assert overview.status_code == 200
    reviewed_today = overview.json()["reviewed_today"]
    assert reviewed_today[0]["word"]["id"] == word["id"]
    assert reviewed_today[0]["result"] == "success"


def test_missing_context_requires_user_decision(client, language, monkeypatch):
    _learned_word(client, language)
    monkeypatch.setattr(review_crud, "date", Tomorrow)
    session = client.post(f"/languages/{language['id']}/review-sessions/current").json()
    finished = _answer(client, language, session, "accuse").json()["session"]
    assert finished["phase"] == "results_remediation"
    assert finished["items"][0]["context_result"] == "skipped_missing_data"


def test_all_meaning_questions_run_before_context_questions(client, language, monkeypatch):
    _learned_word(
        client,
        language,
        term="accuse",
        meaning="suçlamak",
        example="They accuse their neighbour.",
    )
    _learned_word(
        client,
        language,
        term="acquire",
        meaning="edinmek",
        example="They acquire new skills.",
    )
    monkeypatch.setattr(review_crud, "date", Tomorrow)

    session = client.post(
        f"/languages/{language['id']}/review-sessions/current"
    ).json()
    assert session["current_task"]["question_type"] == "meaning"
    assert session["current_task"]["word"]["term"] == "accuse"

    second_meaning = _answer(client, language, session, "accuse").json()["session"]
    assert second_meaning["current_task"]["question_type"] == "meaning"
    assert second_meaning["current_task"]["word"]["term"] == "acquire"

    first_context = _answer(client, language, second_meaning, "acquire").json()["session"]
    assert first_context["current_task"]["question_type"] == "context"
    assert first_context["current_task"]["word"]["term"] == "accuse"


def test_failure_is_remediated_then_preserves_stage_and_anchor(client, language, monkeypatch):
    word = _learned_word(
        client,
        language,
        example="They accuse their neighbour.",
        translation="Komşularını suçluyorlar.",
    )
    distractor = client.post(
        f"/languages/{language['id']}/words",
        json={
            "term": "advertise",
            "meanings": [
                {
                    "language_id": language["native_language"]["id"],
                    "value": "reklamını yapmak",
                }
            ],
        },
    ).json()
    client.patch(
        f"/languages/{language['id']}/words/{distractor['id']}/status",
        json={"status": "learning"},
    )
    monkeypatch.setattr(review_crud, "date", Tomorrow)
    session = client.post(f"/languages/{language['id']}/review-sessions/current").json()
    after_wrong_meaning = _answer(client, language, session, "wrong").json()["session"]
    assert after_wrong_meaning["current_task"]["question_type"] == "context"
    failed = _answer(client, language, after_wrong_meaning, "accuse").json()["session"]
    item = failed["items"][0]
    assert item["item_status"] == "awaiting_decision"

    remediation = client.post(
        f"/languages/{language['id']}/review-sessions/{session['id']}/items/{item['id']}/open-remediation"
    ).json()
    choice = remediation["current_task"]
    assert choice["question_type"] == "remediation_choice"
    assert choice["prompt"] == "suçlamak"
    assert {option["term"] for option in choice["options"]} == {"accuse", "advertise"}
    after_choice = client.post(
        f"/languages/{language['id']}/review-sessions/{session['id']}/answer",
        json={
            "attempt_token": choice["attempt_token"],
            "question_type": "remediation_choice",
            "selected_word_id": word["id"],
        },
    ).json()["session"]
    assert after_choice["current_task"]["question_type"] == "remediation_typing"
    assert after_choice["current_task"]["prompt"] == "They ___ their neighbour."
    assert after_choice["current_task"]["prompt_translation"] == "Komşularını suçluyorlar."
    assert word["term"] not in after_choice["current_task"]["prompt"]
    corrected = _answer(client, language, after_choice, "accuse").json()["session"]
    assert corrected["items"][0]["item_status"] == "awaiting_decision"
    decided = client.post(
        f"/languages/{language['id']}/review-sessions/{session['id']}/items/{item['id']}/decision",
        json={"action": "retry_tomorrow"},
    ).json()
    assert decided["phase"] == "terminal_ready"
    stored = client.get(f"/languages/{language['id']}/words/{word['id']}").json()
    assert stored["review_stage"] == 0
    assert stored["review_retry_anchor_date"] is None
    assert stored["next_review_date"] == str(Tomorrow.today() + timedelta(days=1))


def test_review_context_form_mismatch_requires_correction_and_still_fails(client, monkeypatch):
    course = _english_course(client)
    _learned_word(
        client,
        course,
        term="allow",
        meaning="izin vermek",
        example="This feature allows imports.",
        translation="Bu özellik içe aktarmaya izin verir.",
    )
    monkeypatch.setattr(review_crud, "date", Tomorrow)
    session = client.post(f"/languages/{course['id']}/review-sessions/current").json()
    context = _answer(client, course, session, "allow").json()["session"]

    mismatch = _answer(client, course, context, "allow").json()
    assert mismatch["result"] == "form_mismatch"
    assert mismatch["expected_answer"] == "allows"
    assert mismatch["session"]["current_task"]["question_type"] == "context"

    corrected = _answer(client, course, mismatch["session"], "allows").json()
    assert corrected["result"] == "correct"
    assert corrected["session"]["phase"] == "results_remediation"
    assert corrected["session"]["items"][0]["context_result"] == "form_mismatch"


def test_review_context_spelling_typo_succeeds_after_correct_retype(client, monkeypatch):
    course = _english_course(client)
    _learned_word(
        client,
        course,
        term="allow",
        meaning="izin vermek",
        example="This feature allows imports.",
    )
    monkeypatch.setattr(review_crud, "date", Tomorrow)
    session = client.post(f"/languages/{course['id']}/review-sessions/current").json()
    context = _answer(client, course, session, "allow").json()["session"]

    typo = _answer(client, course, context, "alows").json()
    assert typo["result"] == "spelling_typo"
    assert typo["expected_answer"] == "allows"
    assert typo["session"]["current_task"]["question_type"] == "context"

    corrected = _answer(client, course, typo["session"], "allows").json()
    assert corrected["session"]["phase"] == "results_remediation"
    assert corrected["session"]["items"][0]["context_result"] == "correct"
