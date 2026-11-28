import pytest

from app.services import practice_ai
from app.services.answer_evaluation import hint_reveals_answer, sentence_hint, verified_structure_hint


@pytest.mark.parametrize('sentence,expected', [
    ('I have two books.', 'özneyi'),
    ('Could you send me the address?', 'modal yardımcı fiil'),
    ('Although it was raining, we went out.', 'geçmişte devam eden'),
])
def test_observed_wrong_hints_use_verified_structure_without_provider(monkeypatch, sentence, expected):
    def unexpected(*args, **kwargs):
        pytest.fail('Verified structure must not require a provider request')
    monkeypatch.setattr(practice_ai, 'generate', unexpected)
    item = {'sentence': sentence, 'translation': 'Türkçe kaynak'}
    result, _ = sentence_hint({}, {'target': 'English', 'native': 'Turkish'}, item)
    assert expected in result['hint']
    assert not hint_reveals_answer(result['hint'], item)


@pytest.mark.parametrize('sentence', ['I have to go.', 'Although tired, I went out.', 'You could go.', 'The bank is open.'])
def test_verified_hints_do_not_guess_unsupported_structures(sentence):
    assert verified_structure_hint({'target': 'English', 'native': 'Turkish'}, sentence) is None


@pytest.mark.parametrize('hint', [
    'We need to visit the bank.',
    "Özne 'We', ardından 'need to visit' ve nesne 'the bank'.",
])
def test_answer_leaking_model_hint_is_rejected(monkeypatch, hint):
    monkeypatch.setattr(practice_ai, 'generate', lambda *args, **kwargs: ({'hint': hint}, 'test'))
    with pytest.raises(practice_ai.AIUnavailable):
        sentence_hint({}, {'target': 'English', 'native': 'Turkish'}, {'sentence': 'We need to visit the bank.', 'translation': 'Bankaya gitmemiz gerekiyor.'})


def test_role_only_model_hint_is_retained(monkeypatch):
    hint = 'Önce özneyi, ardından gereklilik bildiren fiil grubunu ve nesneyi yerleştir.'
    monkeypatch.setattr(practice_ai, 'generate', lambda *args, **kwargs: ({'hint': hint}, 'test'))
    assert sentence_hint({}, {'target': 'English', 'native': 'Turkish'}, {'sentence': 'We need to visit the bank.', 'translation': 'Bankaya gitmemiz gerekiyor.'})[0]['hint'] == hint
