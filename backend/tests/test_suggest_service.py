import json
import httpx

import pytest

from app.services import suggest
from app.services.suggest import _normalize_pos, _parse_details_response, _parse_senses_response


def _gemini_payload(payload: dict) -> dict:
    return {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"text": json.dumps(payload)}
                    ]
                }
            }
        ]
    }


@pytest.mark.parametrize(
    ("raw_pos", "expected"),
    [
        ("phrasal verb", "verb"),
        ("modal auxiliary verb", "verb"),
        ("proper noun", "noun"),
        ("adjectival phrase", "adjective"),
        ("adverbial phrase", "adverb"),
        ("prepositional phrase", "preposition"),
        ("subordinating conjunction", "conjunction"),
        ("determiner", "article"),
        ("ordinal number", "numeral"),
    ],
)
def test_normalize_pos_maps_specific_labels_to_supported_categories(raw_pos, expected):
    assert _normalize_pos(raw_pos) == expected


def test_parse_senses_normalizes_specific_pos_to_supported_category():
    parsed = _parse_senses_response(
        _gemini_payload(
            {
                "senses": [
                    {
                        "part_of_speech": "phrasal verb",
                        "meanings": {"tr": "goturmek"},
                    }
                ]
            }
        )
    )

    assert parsed == [{"part_of_speech": "verb", "meanings": {"tr": "goturmek"}}]


def test_sense_request_requires_meanings_in_every_requested_language(monkeypatch):
    monkeypatch.setattr(suggest, "_api_key", lambda: "test-key")
    monkeypatch.setattr(suggest.suggestion_cache, "get", lambda key: None)

    def provider(key, payload, parser):
        schema = payload['generationConfig']['responseSchema']
        assert schema['required'] == ['senses']
        senses = schema['properties']['senses']
        assert senses['minItems'] == 1
        assert set(senses['items']['required']) == {'part_of_speech', 'meanings'}
        meanings = senses['items']['properties']['meanings']
        assert set(meanings['required']) == {'tr', 'it', 'de'}
        return parser(_gemini_payload({'senses': [{'part_of_speech': 'noun',
                      'meanings': {'tr': 'araba', 'it': 'automobile', 'de': 'Auto'}}]})), 'test-model'

    monkeypatch.setattr(suggest, '_call_gemini_api', provider)
    senses, _, _ = suggest.suggest_word('car', ('en', 'English'), ('tr', 'Turkish'),
                                       [('it', 'Italian'), ('de', 'German')])
    assert senses[0]['meanings']['tr'] == 'araba'


def test_sense_response_without_meanings_is_rejected():
    with pytest.raises(suggest.SuggestUnavailable):
        _parse_senses_response(_gemini_payload({'senses': [{'part_of_speech': 'noun'}]}))


def test_details_response_supplies_missing_sense_part_of_speech():
    parsed = _parse_details_response(_gemini_payload({
        "part_of_speech": "common noun",
        "phonetic": "/kɑːr/", "phonetic_native": "kar",
        "pronunciation_note_native": "Uzun a sesiyle okunur.", "level": "A1",
        "definition_target": "A road vehicle.",
        "example_sentence": "She drove her car.",
        "example_translation": "Arabasını sürdü.",
    }))
    assert parsed["part_of_speech"] == "noun"
    assert suggest._complete_details(parsed, None)


def test_details_without_required_fields_are_not_complete():
    assert not suggest._complete_details({
        "part_of_speech": "noun", "level": "A1", "example_sentence": "A car stopped."
    }, None)


def test_suggest_word_does_not_cache_unaccepted_ai_response(monkeypatch):
    cache_writes = []

    monkeypatch.setattr(suggest, "_api_key", lambda: "test-key")
    monkeypatch.setattr(suggest.suggestion_cache, "get", lambda key: None)
    monkeypatch.setattr(suggest.suggestion_cache, "set", lambda **kwargs: cache_writes.append(kwargs))
    monkeypatch.setattr(
        suggest,
        "_call_gemini_api",
        lambda key, payload, parser, timeout=25.0: (
            [{"part_of_speech": "verb", "meanings": {"tr": "goturmek"}}],
            "test-model",
        ),
    )

    senses, model, source = suggest.suggest_word(
        "take away",
        target=("en", "English"),
        native=("tr", "Turkish"),
        helpers=[],
    )

    assert senses == [{"part_of_speech": "verb", "meanings": {"tr": "goturmek"}}]
    assert model == "test-model"
    assert source == "gemini"
    assert cache_writes == []


def test_suggest_word_uses_cache_before_requiring_api_key(monkeypatch):
    monkeypatch.setattr(suggest, "_api_key", lambda: None)
    monkeypatch.setattr(
        suggest.suggestion_cache,
        "get",
        lambda key: suggest.suggestion_cache.CacheEntry(
            payload=[{"part_of_speech": "verb", "meanings": {"tr": "goturmek"}}],
            provider="gemini",
            model="test-model",
        ),
    )

    senses, model, source = suggest.suggest_word(
        "take away",
        target=("en", "English"),
        native=("tr", "Turkish"),
        helpers=[],
    )

    assert senses == [{"part_of_speech": "verb", "meanings": {"tr": "goturmek"}}]
    assert model == "test-model"
    assert source == "cache"


def test_cache_accepted_word_only_writes_selected_sense_details(monkeypatch):
    cache_writes = []
    monkeypatch.setattr(suggest.suggestion_cache, "set", lambda **kwargs: cache_writes.append(kwargs))

    suggest.cache_accepted_word(
        term="take away",
        part_of_speech="phrasal verb",
        meanings_by_code={"tr": "goturmek", "de": "wegbringen"},
        details={
            "phonetic": "/teik ewei/",
            "phonetic_native": "teyk e-vey",
            "pronunciation_note_native": "Iki kelime akici okunur.",
            "level": "A2",
            "definition_target": "To remove something.",
            "example_sentence": "Take away the plates.",
            "example_translation": "Tabaklari gotur.",
            "synonyms": "remove",
            "antonyms": "bring",
            "word_family": "take: almak",
        },
        target=("en", "English"),
        native=("tr", "Turkish"),
        helpers=[("de", "German")],
    )

    assert [write["kind"] for write in cache_writes] == ["details"]
    assert cache_writes[0]["provider"] == "accepted"
    assert cache_writes[0]["model"] == "saved"
    assert cache_writes[0]["payload"]["level"] == "A2"
    assert cache_writes[0]["sense_hint"] == "verb|goturmek"


def test_previously_saved_fruit_does_not_hide_other_orange_senses(monkeypatch):
    monkeypatch.setattr(suggest, '_api_key', lambda: 'test-key')
    monkeypatch.setattr(suggest.suggestion_cache, 'get', lambda key: suggest.suggestion_cache.CacheEntry(
        payload=[{'part_of_speech': 'noun', 'meanings': {'tr': 'portakal'}}],
        provider='accepted', model='saved'))
    alternatives = [
        {'part_of_speech': 'noun', 'meanings': {'tr': 'portakal (meyve)'}},
        {'part_of_speech': 'noun', 'meanings': {'tr': 'turuncu (renk)'}},
    ]
    monkeypatch.setattr(suggest, '_call_gemini_api', lambda *args: (alternatives, 'test-model'))
    senses, _, source = suggest.suggest_word('orange', ('en', 'English'), ('tr', 'Turkish'), [])
    assert senses == alternatives
    assert source == 'gemini'


def test_pronunciation_review_repairs_conflict_on_same_model(monkeypatch):
    requests = []
    original = {'phonetic': '/ˈɒrɪndʒ/', 'phonetic_native': 'O-rinç',
                'pronunciation_note_native': 'Draft'}

    def provider(url, **kwargs):
        requests.append((url, kwargs['json']))
        fields = {**original, 'reliable': True}
        if len(requests) == 2:
            fields.update(phonetic_native='O-rinc', pronunciation_note_native='Son ses cam kelimesindeki c gibidir.')
        return httpx.Response(200, json=_gemini_payload(fields), request=httpx.Request('POST', url))

    monkeypatch.setattr(suggest.practice_ai.httpx, 'post', provider)
    result = suggest._review_pronunciation('test-key', 'selected-model', 'orange', 'turuncu',
                                           ('en', 'English'), ('tr', 'Turkish'), original)
    assert result['phonetic_native'] == 'O-rinc'
    assert original['phonetic_native'] == 'O-rinç'
    assert len(requests) == 2
    assert all('models/selected-model:generateContent' in url for url, _ in requests)


@pytest.mark.parametrize('reliable', [True, False])
def test_pronunciation_review_never_accepts_uncertain_or_conflicting_result(monkeypatch, reliable):
    calls = []
    fields = {'phonetic': '/ˈɒrɪndʒ/', 'phonetic_native': 'O-riç',
              'pronunciation_note_native': 'Incorrect draft'}

    def provider(url, **kwargs):
        calls.append(url)
        return httpx.Response(200, json=_gemini_payload({**fields, 'reliable': reliable}),
                              request=httpx.Request('POST', url))

    monkeypatch.setattr(suggest.practice_ai.httpx, 'post', provider)
    with pytest.raises(suggest.SuggestUnavailable, match='invalid_response'):
        suggest._review_pronunciation('test-key', 'selected-model', 'orange', 'turuncu',
                                      ('en', 'English'), ('tr', 'Turkish'), fields)
    assert len(calls) == (2 if reliable else 1)


def test_pronunciation_checks_do_not_drop_stem_sound_in_inflected_word():
    assert suggest._pronunciation_conflicts('grudges', ('en', 'English'), ('tr', 'Turkish'),
        {'phonetic': '/ˈɡrʌd.ɪz/', 'phonetic_native': 'GRUH-diz'})
    assert not suggest._pronunciation_conflicts('grudges', ('en', 'English'), ('tr', 'Turkish'),
        {'phonetic': '/ˈɡrʌdʒɪz/', 'phonetic_native': 'GRAC-iz'})
